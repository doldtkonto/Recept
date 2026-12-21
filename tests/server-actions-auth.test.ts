// Skyddsnät för behörighet: går igenom HELA kodbasen och misslyckas om en serverfunktion eller
// route handler kan köras utan egen inloggningskontroll. Fångar framtida misstag, t.ex. en ny
// serverfunktion som glömmer requireSession(), eller en ny öppen API-väg.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOTS = ["app", "components", "lib"];
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(p) ? [p] : [];
  });
const all = ROOTS.flatMap(files);
const source = (f: string) => readFileSync(f, "utf8");

/** Exporterade funktioner med sin kropp (fram till första raden efter "{"), för enkel statisk kontroll. */
function exportedFunctions(code: string): { name: string; firstStatement: string }[] {
  const out: { name: string; firstStatement: string }[] = [];
  const re = /export\s+(?:default\s+)?async\s+function\s+(\w+)\s*\(/g;
  for (let m; (m = re.exec(code)); ) {
    // Hoppa över parameterlistan (kan innehålla typer med klamrar) fram till funktionskroppens "{".
    let depth = 0;
    let i = m.index + m[0].length - 1;
    for (; i < code.length; i++) {
      if (code[i] === "(") depth++;
      else if (code[i] === ")" && --depth === 0) break;
    }
    // Funktionskroppen är första "{" utanför returtypens <…> (t.ex. Promise<{ added: number }>).
    let angle = 0;
    let j = i + 1;
    for (; j < code.length; j++) {
      if (code[j] === "<") angle++;
      else if (code[j] === ">") angle--;
      else if (code[j] === "{" && angle === 0) break;
    }
    const bodyStart = j + 1;
    const rest = code.slice(bodyStart).replace(/^\s*(\/\/[^\n]*\n\s*)*/, "");
    out.push({ name: m[1], firstStatement: rest.split("\n")[0].trim() });
  }
  return out;
}

const serverActionFiles = all.filter((f) => /^\s*["']use server["'];?/m.test(source(f)));

describe("behörighet i serverfunktioner", () => {
  it("hittar serverfunktionsfilerna (kontrollen är inte tom)", () => {
    expect(serverActionFiles.sort()).toEqual(
      ["app/(site)/admin/actions.ts", "app/(site)/inkopslista/actions.ts", "app/(site)/recept/[slug]/actions.ts"].sort(),
    );
  });

  it.each(serverActionFiles)("%s: varje exporterad funktion börjar med await requireSession()", (file) => {
    const fns = exportedFunctions(source(file));
    expect(fns.length).toBeGreaterThan(0);
    const missing = fns.filter((f) => f.firstStatement !== "await requireSession();").map((f) => `${f.name}: "${f.firstStatement}"`);
    expect(missing).toEqual([]);
  });

  it("'use server' används bara på filnivå (inga inbäddade serverfunktioner som kan glömmas)", () => {
    // Ett direktiv är en egen rad med bara strängen (kommentarer som nämner det räknas inte).
    const inline = all.filter((f) => !serverActionFiles.includes(f) && /^\s*["']use server["'];?\s*$/m.test(source(f)));
    // Och i serverfunktionsfilerna bara som första rad (inte inuti en funktion).
    const nested = serverActionFiles.filter((f) => source(f).match(/^\s*["']use server["'];?\s*$/gm)!.length !== 1);
    expect(inline).toEqual([]);
    expect(nested).toEqual([]);
  });
});

describe("behörighet i route handlers", () => {
  const routes = all.filter((f) => /\/route\.tsx?$/.test(f));
  // De enda vägar som får användas utan inloggning (inloggning och utloggning).
  const PUBLIC = ["app/api/auth/login/route.ts", "app/api/auth/logout/route.ts"];

  it("alla icke-publika route handlers kontrollerar sessionen själva", () => {
    const unprotected = routes.filter((f) => !PUBLIC.includes(f) && !/await hasSession\(request\)/.test(source(f)));
    expect(unprotected).toEqual([]);
  });

  it("de publika vägarna kontrollerar Origin (CSRF)", () => {
    for (const f of PUBLIC) expect(source(f)).toMatch(/isSameOriginPost\(request\)/);
  });

  it("proxy.ts släpper bara igenom de kända publika sökvägarna", () => {
    const m = source("proxy.ts").match(/const PUBLIC_PATHS = \[([^\]]*)\]/);
    expect(m?.[1].split(",").map((s) => s.trim().replace(/"/g, ""))).toEqual(["/logga-in", "/api/auth/login", "/api/auth/logout"]);
  });
});

describe("hemligheter", () => {
  it("klientkod (use client) läser aldrig miljövariabler eller hemligheter", () => {
    const client = all.filter((f) => /^\s*["']use client["']/m.test(source(f)));
    expect(client.length).toBeGreaterThan(0);
    const leaks = client.filter((f) => /process\.env|cloudflare:workers|SESSION_SECRET|PASSWORD_HASH|env\.DB/.test(source(f)));
    expect(leaks).toEqual([]);
  });

  it("ingen rendering av rå HTML", () => {
    const raw = all.filter((f) => /dangerouslySetInnerHTML|\.innerHTML\s*=|\beval\(|new Function\(/.test(source(f)));
    expect(raw).toEqual([]);
  });
});
