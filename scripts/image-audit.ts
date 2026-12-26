// Granskar receptbilderna: jämför bildlagringen (Workers KV) med databasen (D1) och rapporterar
//   - bilder i bildlagringen som inget recept använder (oanvända)
//   - recept vars registrerade bild saknas i bildlagringen
//
//   npm run image-audit -- --local
//   npm run image-audit -- --remote
//
// Verktyget LÄSER bara: det kör en enda SELECT mot databasen och listar nycklar i bildlagringen.
// Det raderar, flyttar eller skriver aldrig något, och kan köras hur många gånger som helst.
// Bara wrangler-kommandon som godkänns av isReadOnlyWranglerCommand (lib/image-audit.ts) körs.
//
// Obs: en bild kan visas som oanvänd medan en sparning eller import pågår (bilden laddas upp
// före databasskrivningen). Radera aldrig utifrån en enda körning – se README, "Bildstädning".
//
// Slutkod: 0 = inga avvikelser, 2 = avvikelser hittades, 1 = fel.
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AUDIT_SQL, auditImages, isReadOnlyWranglerCommand, type RecipeImageRow } from "../lib/image-audit.ts";

const DB = "kokbok-db";
const IMAGE_BINDING = "IMAGES";
const PREFIX = "recipes/";
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wranglerBin = join(root, "node_modules", ".bin", "wrangler");

function fail(lines: string | string[]): never {
  for (const l of [lines].flat()) console.error(`✗ ${l}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const remote = args.includes("--remote");
const local = args.includes("--local");
const persistIdx = args.indexOf("--persist-to");
const persistTo = persistIdx >= 0 ? args[persistIdx + 1] : undefined;
if (remote === local || (persistIdx >= 0 && !persistTo)) {
  fail("Användning: npm run image-audit -- (--local | --remote) [--persist-to <mapp>]");
}
const target = remote ? ["--remote"] : ["--local", ...(persistTo ? ["--persist-to", persistTo] : [])];

function wrangler(cmd: string[]): string {
  if (!isReadOnlyWranglerCommand(cmd)) fail(`Vägrar köra ett kommando som inte bara läser: wrangler ${cmd.slice(0, 3).join(" ")}`);
  try {
    return execFileSync(wranglerBin, cmd, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, WRANGLER_HIDE_BANNER: "true", CI: "true" },
    });
  } catch (e) {
    const err = e as { stderr?: string; stdout?: string };
    fail([`wrangler ${cmd.slice(0, 3).join(" ")} misslyckades:`, (err.stderr || err.stdout || String(e)).trim()]);
  }
}

function parseJson<T>(text: string, what: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    fail(`Kunde inte tolka svaret från ${what}.`);
  }
}

// Bildlagringen läses först och databasen sedan: en bild som laddas upp och kopplas till ett recept
// mellan läsningarna syns då i databasen men kanske inte i listan – den kan alltså visas som saknad
// bara i det smala fallet, aldrig tyst försvinna. Kör igen om något ser misstänkt ut.
const listed = parseJson<{ name: string }[]>(wrangler(["kv", "key", "list", "--binding", IMAGE_BINDING, ...target, "--prefix", PREFIX]), "bildlagringen");
const storedKeys = listed.map((k) => k.name);
const result = parseJson<{ results?: RecipeImageRow[] }[]>(wrangler(["d1", "execute", DB, ...target, "--json", "--command", AUDIT_SQL]), "databasen");
const rows = result[0]?.results;
if (!Array.isArray(rows)) fail("Oväntat svar från databasen.");

const report = auditImages(rows, storedKeys);
const where = remote ? "produktion" : "lokalt";
console.log(`Bildgranskning (${where}): ${storedKeys.length} bilder i bildlagringen, ${rows.length} recept med bild.`);

if (!report.unused.length && !report.missing.length) {
  console.log("✓ Inga avvikelser.");
  process.exit(0);
}
if (report.unused.length) {
  console.log(`\n! ${report.unused.length} oanvända bilder (inget recept pekar på dem):`);
  for (const k of report.unused) console.log(`  ${k}`);
}
if (report.missing.length) {
  console.log(`\n! ${report.missing.length} recept vars bild saknas i bildlagringen:`);
  for (const r of report.missing) console.log(`  ${r.slug}: ${r.image_key}`);
}
console.log("\nInget har ändrats. Se README (\"Bildstädning\") innan du tar bort något manuellt.");
process.exit(2);
