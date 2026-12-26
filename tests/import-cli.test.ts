// Kör importskriptet på riktigt (via Wrangler) mot en tillfällig lokal D1 och KV,
// så att utvecklingsdatabasen inte påverkas.
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const wrangler = "node_modules/.bin/wrangler";
const env = { ...process.env, WRANGLER_HIDE_BANNER: "true", CI: "true" };
let dir: string;
let state: string;

function runImport(json: string) {
  return spawnSync("node", ["scripts/import.ts", json, "--local", "--persist-to", state], { encoding: "utf8", env });
}
function query(sql: string) {
  const out = execFileSync(wrangler, ["d1", "execute", "kokbok-db", "--local", "--persist-to", state, "--json", "--command", sql], { encoding: "utf8", env });
  return JSON.parse(out)[0].results;
}
// "kv key get" svarar med status 0 även när nyckeln saknas – lista nycklarna i stället.
function imageExists(key: string) {
  const out = execFileSync(wrangler, ["kv", "key", "list", "--binding", "IMAGES", "--local", "--persist-to", state, "--prefix", key], { encoding: "utf8", env });
  return (JSON.parse(out) as { name: string }[]).some((k) => k.name === key);
}
function imageMetadata(key: string) {
  const out = execFileSync(wrangler, ["kv", "key", "list", "--binding", "IMAGES", "--local", "--persist-to", state, "--prefix", key], { encoding: "utf8", env });
  return (JSON.parse(out) as { name: string; metadata?: unknown }[]).find((k) => k.name === key)?.metadata;
}
function writeRecipes(recipes: unknown) {
  const path = join(dir, "recept.json");
  writeFileSync(path, JSON.stringify(recipes));
  return path;
}

const base = {
  title: "Testgryta",
  categories: ["Middag"],
  ingredients: [{ quantity: 2, unit: "dl", name: "grädde" }],
  steps: ["Koka."],
};

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "kokbok-test-"));
  state = join(dir, "state");
  copyFileSync("tests/fixtures/testbild.png", join(dir, "bild1.png"));
  // En riktig PNG med annat innehåll (annan hash) än bild1.png.
  writeFileSync(join(dir, "bild2.png"), Buffer.concat([readFileSync("tests/fixtures/testbild.png"), Buffer.from("annan")]));
  writeFileSync(join(dir, "inte-en-bild.png"), Buffer.from("detta är text, ingen bild"));
  execFileSync(wrangler, ["d1", "migrations", "apply", "kokbok-db", "--local", "--persist-to", state], { env, stdio: "ignore" });
}, 60_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("npm run import", () => {
  it("importerar recept med bild till D1 och bildlagringen", () => {
    const res = runImport(writeRecipes([{ ...base, image: "bild1.png" }]));
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toContain("1 nya, 0 uppdaterade");
    const [row] = query("SELECT title, image_key FROM recipes");
    expect(row.title).toBe("Testgryta");
    expect(row.image_key).toMatch(/^recipes\/testgryta-[0-9a-f]{12}\.png$/);
    expect(imageExists(row.image_key)).toBe(true);
    expect(imageMetadata(row.image_key)).toEqual({ contentType: "image/png" });
  });

  it("samma import igen uppdaterar i stället för att duplicera", () => {
    const res = runImport(writeRecipes([{ ...base, image: "bild1.png" }]));
    expect(res.status, res.stderr).toBe(0);
    expect(res.stdout).toContain("0 nya, 1 uppdaterade");
    expect(query("SELECT COUNT(*) AS n FROM recipes")[0].n).toBe(1);
    expect(query("SELECT COUNT(*) AS n FROM ingredients")[0].n).toBe(1);
  });

  it("ny bild ersätter och tar bort den gamla ur bildlagringen", () => {
    const oldKey = query("SELECT image_key FROM recipes")[0].image_key;
    const res = runImport(writeRecipes([{ ...base, image: "bild2.png" }]));
    expect(res.status, res.stderr).toBe(0);
    const newKey = query("SELECT image_key FROM recipes")[0].image_key;
    expect(newKey).not.toBe(oldKey);
    expect(imageExists(newKey)).toBe(true);
    expect(imageExists(oldKey)).toBe(false);
  });

  it("ogiltiga recept stoppar hela importen", () => {
    const res = runImport(writeRecipes([{ ...base, title: "Nytt recept" }, { title: "Trasigt", ingredients: [], steps: ["x"] }]));
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("Importen avbröts, inget har sparats");
    expect(res.stderr).toContain("recept 2 (Trasigt) › ingredients: Receptet behöver minst en ingrediens");
    expect(query("SELECT COUNT(*) AS n FROM recipes")[0].n).toBe(1);
  });

  it("fil med bildändelse men utan bildinnehåll nekas", () => {
    const before = query("SELECT image_key FROM recipes");
    const res = runImport(writeRecipes([{ ...base, image: "inte-en-bild.png" }]));
    expect(res.status).not.toBe(0);
    expect(res.stderr).toContain("Filen är ingen bild i formatet JPEG, PNG eller WebP.");
    expect(query("SELECT image_key FROM recipes")).toEqual(before);
  });

  it("saknad bildfil ger tydligt fel", () => {
    const res = runImport(writeRecipes([{ ...base, image: "finns-inte.jpg" }]));
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("bilden finns inte: finns-inte.jpg");
  });

  it("produktion kräver --yes", () => {
    const res = spawnSync("node", ["scripts/import.ts", "x.json", "--remote"], { encoding: "utf8", env });
    expect(res.status).toBe(1);
    expect(res.stderr).toContain("kräver --yes");
  });
});
