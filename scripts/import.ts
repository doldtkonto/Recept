// Importerar recept från en JSON-fil till D1 (och bilder till bildlagringen i Workers KV).
//
//   npm run import -- import/recept.json --local
//   npm run import -- import/recept.json --remote --yes
//
// JSON-filen är en lista med recept i samma format som lib/recipe.ts.
// Bilder anges med "image": "bilder/lasagne.jpg" (relativt JSON-filen).
// Samma recept (samma slug) importerat igen uppdateras i stället för att dupliceras.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sqlValue } from "../lib/import-sql.ts";
import { checkImage, randomImageKey } from "../lib/image.ts";
import { runImport, type ImportImage } from "../lib/import-run.ts";
import { formatIssues, recipeSchema, type Recipe } from "../lib/recipe.ts";

const DB = "kokbok-db";
const IMAGE_BINDING = "IMAGES"; // Workers KV-namnrymden för bilder (se wrangler.jsonc)

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const wranglerBin = join(root, "node_modules", ".bin", "wrangler");

function fail(lines: string | string[]): never {
  for (const l of [lines].flat()) console.error(`✗ ${l}`);
  process.exit(1);
}

// ---- argument ----
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--persist-to");
const remote = args.includes("--remote");
const local = args.includes("--local");
const persistIdx = args.indexOf("--persist-to");
const persistTo = persistIdx >= 0 ? args[persistIdx + 1] : undefined;

if (!file || remote === local) {
  fail("Användning: npm run import -- <fil.json> (--local | --remote --yes) [--persist-to <mapp>]");
}
if (remote && !args.includes("--yes")) {
  fail("Import till produktion kräver --yes (för att undvika misstag).");
}

const target = remote ? ["--remote"] : ["--local", ...(persistTo ? ["--persist-to", persistTo] : [])];

class WranglerError extends Error {}
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Kör wrangler. Avbryter importen vid fel, om inte throwOnError anges (för städning först). */
function wrangler(cmd: string[], throwOnError = false): string {
  try {
    return execFileSync(wranglerBin, cmd, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, WRANGLER_HIDE_BANNER: "true", CI: "true" },
    });
  } catch (e) {
    const err = e as { stderr?: string; stdout?: string };
    const lines = [`wrangler ${cmd.slice(0, 3).join(" ")} misslyckades:`, (err.stderr || err.stdout || String(e)).trim()];
    if (throwOnError) throw new WranglerError(lines.join("\n"));
    fail(lines);
  }
}

// ---- läs och validera ----
const jsonPath = resolve(file);
if (!existsSync(jsonPath)) fail(`Filen finns inte: ${file}`);
let raw: unknown;
try {
  raw = JSON.parse(readFileSync(jsonPath, "utf8"));
} catch (e) {
  fail(`Ogiltig JSON i ${file}: ${(e as Error).message}`);
}
if (!Array.isArray(raw)) fail("JSON-filen ska innehålla en lista med recept: [ {...}, {...} ]");

const errors: string[] = [];
const recipes: Recipe[] = [];
raw.forEach((item, i) => {
  const label = `recept ${i + 1}${item && typeof item.title === "string" ? ` (${item.title})` : ""}`;
  const parsed = recipeSchema.safeParse(item);
  if (!parsed.success) {
    for (const msg of formatIssues(parsed.error)) errors.push(`${label} › ${msg}`);
  } else {
    recipes.push(parsed.data);
  }
});
const seen = new Map<string, string>();
for (const r of recipes) {
  if (seen.has(r.slug)) errors.push(`"${r.title}" och "${seen.get(r.slug)}" får samma slug (${r.slug}). Ändra titeln eller ange "slug".`);
  seen.set(r.slug, r.title);
}

// ---- bilder ----
const jsonDir = dirname(jsonPath);
const images: ImportImage[] = [];
for (const r of recipes) {
  if (!r.image) continue;
  const path = resolve(jsonDir, r.image);
  if (!existsSync(path)) {
    errors.push(`"${r.title}" › bilden finns inte: ${r.image}`);
    continue;
  }
  // Samma kontroll som bilder från admin-formuläret: typen avgörs av filens innehåll
  // (magiska bytes), inte filändelsen, och samma storleksgräns gäller.
  const bytes = readFileSync(path);
  const checked = checkImage(new Uint8Array(bytes));
  if ("error" in checked) {
    errors.push(`"${r.title}" › ${checked.error} (${r.image})`);
    continue;
  }
  // Nyckeln skapas först vid uppladdningen: en ny, slumpad nyckel varje gång (se lib/import-run.ts).
  images.push({ slug: r.slug, path, type: checked.type, ext: checked.ext });
}

if (errors.length) fail(["Importen avbröts, inget har sparats:", ...errors.map((e) => `  ${e}`)]);
if (!recipes.length) fail("Inga recept att importera.");

// ---- ladda upp bilder och skriv till D1 (se lib/import-run.ts för reglerna) ----
const kvArgs = ["--binding", IMAGE_BINDING, ...target];
const result = runImport(recipes, images, {
  readExisting(slugs) {
    // Misslyckas läsningen avbryts importen här (fail), innan något laddats upp.
    const json = wrangler(["d1", "execute", DB, ...target, "--json", "--command", `SELECT slug, image_key, updated_at FROM recipes WHERE slug IN (${slugs.map(sqlValue).join(", ")})`]);
    return JSON.parse(json)[0]?.results ?? [];
  },
  newImageKey: randomImageKey,
  putImage(key, image) {
    wrangler(["kv", "key", "put", key, ...kvArgs, "--path", image.path, "--metadata", JSON.stringify({ contentType: image.type })], true);
    console.log(`  ↑ bild: ${key}`);
  },
  deleteImage(key) {
    wrangler(["kv", "key", "delete", key, ...kvArgs], true);
  },
  usedImageKeys(keys) {
    const json = wrangler(["d1", "execute", DB, ...target, "--json", "--command", `SELECT DISTINCT image_key FROM recipes WHERE image_key IN (${keys.map(sqlValue).join(", ")})`], true);
    const rows = JSON.parse(json)[0]?.results;
    if (!Array.isArray(rows)) throw new Error("Oväntat svar från databasen.");
    return rows.map((r: { image_key: string }) => r.image_key);
  },
  executeSql(sql) {
    const tmp = mkdtempSync(join(tmpdir(), "kokbok-import-"));
    try {
      const sqlFile = join(tmp, "import.sql");
      writeFileSync(sqlFile, sql);
      wrangler(["d1", "execute", DB, ...target, "--file", sqlFile], true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  },
});

const where = target.join(" ");
const keyList = (keys: string[]) => keys.map((k) => `  ${k}`);

if (result.status === "upload-failed") {
  fail([
    message(result.error),
    "Importen avbröts innan databasen anropades; inget har sparats.",
    ...(result.removed.length ? ["Bilder som hann laddas upp har tagits bort."] : []),
    ...(result.leftBehind.length ? ["Dessa uppladdade bilder kunde inte tas bort (inget recept använder dem):", ...keyList(result.leftBehind)] : []),
    `Bilden som misslyckades kan ändå ha sparats (inget recept använder den): ${result.uncertain}`,
    `  Ta bort oanvända bilder med: npx wrangler kv key delete <nyckel> --binding ${IMAGE_BINDING} ${where}`,
  ]);
}

if (result.status === "db-failed") {
  const kept = result.keptImages;
  const inList = kept.map(sqlValue).join(", ");
  fail([
    ...(result.conflict
      ? ["Databasen avbröt importen: ett eller flera recept ändrades (t.ex. i admin) medan importen pågick.", "Kör importen igen om du vill skriva över ändringarna."]
      : [message(result.error), "Resultatet av databasskrivningen är okänt – den kan ha genomförts."]),
    ...(kept.length
      ? [
          "Uppladdade bilder har INTE tagits bort, eftersom det inte säkert går att veta att inget recept använder dem:",
          ...keyList(kept),
          "När du har kontrollerat att ingen import längre pågår kan du se vilka som används med:",
          `  npx wrangler d1 execute ${DB} ${where} --command "SELECT slug, image_key FROM recipes WHERE image_key IN (${inList})"`,
          `  och ta bort de oanvända med: npx wrangler kv key delete <nyckel> --binding ${IMAGE_BINDING} ${where}`,
        ]
      : []),
  ]);
}

// ---- klart: sparningen är bekräftad ----
for (const key of result.removedOld) console.log(`  ✕ gammal bild borttagen: ${key}`);
const { created, updated, strandedOld: strandedImages } = result;
console.log(`✓ Klart (${remote ? "produktion" : "lokalt"}): ${created.length} nya, ${updated.length} uppdaterade.`);
for (const r of created) console.log(`  + ${r.title}`);
for (const r of updated) console.log(`  ~ ${r.title}`);
if (strandedImages.length) {
  console.warn(`! ${strandedImages.length === 1 ? "En ersatt bild" : `${strandedImages.length} ersatta bilder`} kunde inte tas bort ur bildlagringen (recepten är sparade):`);
  for (const key of strandedImages) console.warn(`  ${key}`);
  console.warn(`  Ta bort ${strandedImages.length === 1 ? "den" : "dem"} senare med: npx wrangler kv key delete <nyckel> --binding ${IMAGE_BINDING} ${where}`);
}
if (result.inUseOld.length) {
  console.warn("! Dessa ersatta bilder används fortfarande av ett annat recept och har behållits:");
  for (const key of result.inUseOld) console.warn(`  ${key}`);
}
if (result.uncheckedOld.length) {
  console.warn("! Det gick inte att kontrollera om dessa ersatta bilder används, så de har behållits (recepten är sparade):");
  for (const key of result.uncheckedOld) console.warn(`  ${key}`);
  console.warn("  Kör npm run image-audit för att se vilka som är oanvända.");
}
