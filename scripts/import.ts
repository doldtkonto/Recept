// Importerar recept från en JSON-fil till D1 (och bilder till bildlagringen i Workers KV).
//
//   npm run import -- import/recept.json --local
//   npm run import -- import/recept.json --remote --yes
//
// JSON-filen är en lista med recept i samma format som lib/recipe.ts.
// Bilder anges med "image": "bilder/lasagne.jpg" (relativt JSON-filen).
// Samma recept (samma slug) importerat igen uppdateras i stället för att dupliceras.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildImportSql, sqlValue, type ImportRecipe } from "../lib/import-sql.ts";
import { checkImage } from "../lib/image.ts";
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
const images: { slug: string; path: string; key: string; type: string }[] = [];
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
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
  images.push({ slug: r.slug, path, type: checked.type, key: `recipes/${r.slug}-${hash}.${checked.ext}` });
}

if (errors.length) fail(["Importen avbröts, inget har sparats:", ...errors.map((e) => `  ${e}`)]);
if (!recipes.length) fail("Inga recept att importera.");

// ---- vilka finns redan? ----
const slugList = recipes.map((r) => sqlValue(r.slug)).join(", ");
const existingJson = wrangler(["d1", "execute", DB, ...target, "--json", "--command", `SELECT slug, image_key FROM recipes WHERE slug IN (${slugList})`]);
const existing = new Map<string, string | null>(
  (JSON.parse(existingJson)[0]?.results ?? []).map((row: { slug: string; image_key: string | null }) => [row.slug, row.image_key]),
);

// ---- ladda upp nya bilder ----
const imageKeyBySlug = new Map<string, string>();
/** Bilder som laddats upp i denna körning – tas bort igen om databasskrivningen misslyckas. */
const uploaded: string[] = [];
const removeUploaded = () => {
  for (const key of uploaded) {
    try {
      wrangler(["kv", "key", "delete", key, "--binding", IMAGE_BINDING, ...target], true);
    } catch {
      console.error(`  ! kunde inte ta bort uppladdad bild: ${key}`);
    }
  }
};
for (const img of images) {
  imageKeyBySlug.set(img.slug, img.key);
  if (existing.get(img.slug) === img.key) continue; // samma bild som redan finns
  try {
    wrangler(["kv", "key", "put", img.key, "--binding", IMAGE_BINDING, ...target, "--path", img.path, "--metadata", JSON.stringify({ contentType: img.type })], true);
  } catch (e) {
    removeUploaded();
    fail([(e as Error).message, "Importen avbröts; bilder som hann laddas upp har tagits bort."]);
  }
  uploaded.push(img.key);
  console.log(`  ↑ bild: ${img.key}`);
}

// ---- skriv till D1 ----
const toImport: ImportRecipe[] = recipes.map((r) => ({ ...r, imageKey: imageKeyBySlug.get(r.slug) }));
const tmp = mkdtempSync(join(tmpdir(), "kokbok-import-"));
try {
  const sqlFile = join(tmp, "import.sql");
  writeFileSync(sqlFile, buildImportSql(toImport));
  wrangler(["d1", "execute", DB, ...target, "--file", sqlFile], true);
} catch (e) {
  // Databasen skrevs inte (importen körs som en transaktion): ta bort de nya bilderna,
  // så att de inte blir kvar i bildlagringen utan något recept som pekar på dem.
  rmSync(tmp, { recursive: true, force: true });
  removeUploaded();
  fail([(e as Error).message, "Inget sparades i databasen; nyss uppladdade bilder har tagits bort."]);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

// ---- städa bort ersatta bilder ----
for (const [slug, newKey] of imageKeyBySlug) {
  const oldKey = existing.get(slug);
  if (oldKey && oldKey !== newKey) {
    wrangler(["kv", "key", "delete", oldKey, "--binding", IMAGE_BINDING, ...target]);
    console.log(`  ✕ gammal bild borttagen: ${oldKey}`);
  }
}

const updated = recipes.filter((r) => existing.has(r.slug));
const created = recipes.filter((r) => !existing.has(r.slug));
console.log(`✓ Klart (${remote ? "produktion" : "lokalt"}): ${created.length} nya, ${updated.length} uppdaterade.`);
for (const r of created) console.log(`  + ${r.title}`);
for (const r of updated) console.log(`  ~ ${r.title}`);
