// Integrationstestet mot en lokal databas ligger i tests/import-cli.test.ts, så att det inte körs
// parallellt med importtesterna (två samtidiga lokala wrangler-miljöer ger tidsgränsfel).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AUDIT_SQL, auditImages, isReadOnlyWranglerCommand } from "../lib/image-audit.ts";

describe("auditImages", () => {
  it("hittar oanvända bilder och recept vars bild saknas", () => {
    const report = auditImages(
      [
        { slug: "gryta", image_key: "recipes/gryta-aaaaaaaaaaaa.webp" },
        { slug: "soppa", image_key: "recipes/soppa-bbbbbbbbbbbb.webp" },
      ],
      ["recipes/gryta-aaaaaaaaaaaa.webp", "recipes/gryta-cccccccccccc.webp"],
    );
    expect(report).toEqual({
      unused: ["recipes/gryta-cccccccccccc.webp"],
      missing: [{ slug: "soppa", image_key: "recipes/soppa-bbbbbbbbbbbb.webp" }],
    });
  });
  it("inga avvikelser när allt stämmer", () => {
    expect(auditImages([{ slug: "a", image_key: "k" }], ["k"])).toEqual({ unused: [], missing: [] });
  });
});

describe("spärren: bara läsande wrangler-kommandon", () => {
  it("godkänner listning och den enda SELECT-frågan", () => {
    expect(isReadOnlyWranglerCommand(["kv", "key", "list", "--binding", "IMAGES", "--local"])).toBe(true);
    expect(isReadOnlyWranglerCommand(["d1", "execute", "kokbok-db", "--local", "--json", "--command", AUDIT_SQL])).toBe(true);
  });
  it("avvisar allt som kan skriva", () => {
    expect(isReadOnlyWranglerCommand(["kv", "key", "delete", "recipes/x"])).toBe(false);
    expect(isReadOnlyWranglerCommand(["kv", "key", "put", "recipes/x"])).toBe(false);
    expect(isReadOnlyWranglerCommand(["kv", "bulk", "delete", "x.json"])).toBe(false);
    expect(isReadOnlyWranglerCommand(["d1", "execute", "kokbok-db", "--command", "DELETE FROM recipes"])).toBe(false);
    expect(isReadOnlyWranglerCommand(["d1", "execute", "kokbok-db", "--command", `${AUDIT_SQL}; DELETE FROM recipes`])).toBe(false);
    expect(isReadOnlyWranglerCommand(["d1", "execute", "kokbok-db", "--file", "x.sql", "--command", AUDIT_SQL])).toBe(false);
    expect(isReadOnlyWranglerCommand(["d1", "migrations", "apply"])).toBe(false);
  });
  it("skriptet innehåller inga skrivande kommandon och går alltid via spärren", () => {
    const src = readFileSync("scripts/image-audit.ts", "utf8");
    const code = src.replace(/^\s*\/\/.*$/gm, "");
    expect(code).not.toMatch(/"(delete|put|bulk)"/);
    expect(code).not.toMatch(/\b(DELETE|UPDATE|INSERT|DROP|ALTER|REPLACE)\b/);
    expect(code.match(/execFileSync\(/g)).toHaveLength(1);
    expect(code).toMatch(/if \(!isReadOnlyWranglerCommand\(cmd\)\) fail/);
  });
});
