// Importens flöde för bilder och databas, skilt från wrangler så att det kan testas.
//
// Regler (N1):
// - Varje uppladdning får en ny, slumpad nyckel. Två importer, eller en import och admin, delar
//   därför aldrig nyckel – en import kan aldrig radera en bild som någon annan använder.
// - Bilden laddas alltid upp på nytt (ingen jämförelse med befintlig nyckel). Den nya nyckeln kopplas
//   till receptet först i den versionskontrollerade databassparningen.
// - Den gamla bilden raderas först när sparningen bekräftats lyckad.
// - Misslyckas databassparningen raderas INGA uppladdade bilder: resultatet kan vara okänt (t.ex.
//   ett nätverksfel efter att skrivningen genomförts), och en kontrollfråga kan inte avgöra det
//   säkert medan skrivningen kan pågå. Bilderna behålls och nycklarna rapporteras.
// - Bara om databasen aldrig anropades (uppladdningen misslyckades) tas de uppladdade bilderna bort:
//   nycklarna är nya och unika för körningen, så inget recept kan peka på dem.
import { removeReplacedImages } from "./import-cleanup.ts";
import { IMPORT_CONFLICT, buildImportSql } from "./import-sql.ts";
import type { Recipe } from "./recipe.ts";

export type ExistingRecipe = { slug: string; image_key: string | null; updated_at: string };
export type ImportImage = { slug: string; path: string; type: string; ext: string };

/** Alla anrop kastar vid fel. */
export type ImportDeps = {
  readExisting(slugs: string[]): ExistingRecipe[];
  newImageKey(slug: string, ext: string): string;
  putImage(key: string, image: ImportImage): void;
  deleteImage(key: string): void;
  executeSql(sql: string): void;
};

export type ImportResult =
  | { status: "ok"; created: Recipe[]; updated: Recipe[]; uploaded: string[]; removedOld: string[]; strandedOld: string[] }
  /** Databasen anropades aldrig. uncertain: uppladdningen som misslyckades kan ändå ha sparats. */
  | { status: "upload-failed"; error: unknown; removed: string[]; leftBehind: string[]; uncertain: string }
  /** Databassparningen misslyckades eller gav okänt resultat. Inga bilder har raderats. */
  | { status: "db-failed"; error: unknown; conflict: boolean; keptImages: string[] };

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Versionskontrollen slog till (json() på ogiltig text ger "malformed JSON"). */
export const isImportConflict = (e: unknown) => message(e).includes("malformed JSON") || message(e).includes(IMPORT_CONFLICT);

export function runImport(recipes: Recipe[], images: ImportImage[], deps: ImportDeps): ImportResult {
  const existing = deps.readExisting(recipes.map((r) => r.slug));
  const oldKeys = new Map(existing.map((row) => [row.slug, row.image_key] as const));
  const versions = new Map(existing.map((row) => [row.slug, row.updated_at] as const));

  const newKeys = new Map<string, string>();
  const uploaded: string[] = [];
  for (const image of images) {
    const key = deps.newImageKey(image.slug, image.ext);
    try {
      deps.putImage(key, image);
    } catch (error) {
      const removed: string[] = [];
      const leftBehind: string[] = [];
      for (const k of uploaded) {
        try {
          deps.deleteImage(k);
          removed.push(k);
        } catch {
          leftBehind.push(k);
        }
      }
      return { status: "upload-failed", error, removed, leftBehind, uncertain: key };
    }
    uploaded.push(key);
    newKeys.set(image.slug, key);
  }

  const sql = buildImportSql(
    // expectedVersion: receptet får inte ha ändrats (eller skapats) sedan det lästes ovan.
    recipes.map((r) => ({ ...r, imageKey: newKeys.get(r.slug), expectedVersion: versions.get(r.slug) ?? null })),
  );
  try {
    deps.executeSql(sql);
  } catch (error) {
    return { status: "db-failed", error, conflict: isImportConflict(error), keptImages: uploaded };
  }

  // Bekräftat sparat: först nu tas de ersatta bilderna bort.
  const { removed, stranded } = removeReplacedImages(oldKeys, newKeys, deps.deleteImage);
  return {
    status: "ok",
    created: recipes.filter((r) => !oldKeys.has(r.slug)),
    updated: recipes.filter((r) => oldKeys.has(r.slug)),
    uploaded,
    removedOld: removed,
    strandedOld: stranded,
  };
}
