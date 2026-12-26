// SQL för att skapa eller uppdatera ett recept från admin-formuläret.
// Returnerar parametriserade satser som körs i en D1-batch (en transaktion):
// antingen sparas allt eller ingenting.
import type { Recipe } from "./recipe.ts";
import { slugify } from "./recipe.ts";

export type Statement = { sql: string; params: (string | number | null)[] };
// Vid uppdatering: expectedVersion är receptets updated_at när formuläret öppnades.
// Har receptet ändrats sedan dess (t.ex. från en annan enhet) avbryts hela batchen,
// så att en äldre version aldrig skriver över en nyare.
export type WriteTarget = { mode: "create"; slug: string } | { mode: "update"; id: number; expectedVersion?: string };

// Tidsstämpel med millisekunder, så att två sparningar i samma sekund får olika versioner.
const NOW_MS = `strftime('%Y-%m-%d %H:%M:%f', 'now')`;

/**
 * Ny version vid uppdatering: nu, men alltid minst 1 ms senare än den förra. Två sparningar
 * inom samma millisekund (eller en klocka som går bakåt) får därmed ändå olika versioner, så
 * att en inaktuell version aldrig råkar stämma. column: kolumnen med den förra versionen.
 */
export const nextVersionSql = (column: string) =>
  `CASE WHEN ${NOW_MS} > ${column} THEN ${NOW_MS} ELSE strftime('%Y-%m-%d %H:%M:%f', ${column}, '+0.001 seconds') END`;

export function buildRecipeWrites(recipe: Recipe, target: WriteTarget, imageKey: string | null): Statement[] {
  const out: Statement[] = [];

  for (const name of recipe.categories) {
    out.push({ sql: `INSERT INTO categories (name, slug) VALUES (?, ?) ON CONFLICT(slug) DO NOTHING`, params: [name, slugify(name)] });
  }

  // Uttryck för receptets id i följande satser.
  let idSql: string;
  let idParam: string | number;
  if (target.mode === "create") {
    out.push({
      sql: `INSERT INTO recipes (slug, title, description, servings, minutes, difficulty, image_key) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      params: [target.slug, recipe.title, recipe.description, recipe.servings, recipe.minutes, recipe.difficulty, imageKey],
    });
    idSql = `(SELECT id FROM recipes WHERE slug = ?)`;
    idParam = target.slug;
  } else {
    if (target.expectedVersion !== undefined) {
      // Första satsen i transaktionen: stämmer inte versionen kastar json() ett fel
      // (ogiltig JSON) och D1 rullar tillbaka HELA batchen – inget skrivs.
      out.unshift({
        sql: `SELECT CASE WHEN (SELECT updated_at FROM recipes WHERE id = ?) IS ? THEN 1 ELSE json('versionskonflikt') END`,
        params: [target.id, target.expectedVersion],
      });
    }
    out.push({
      sql: `UPDATE recipes SET title = ?, description = ?, servings = ?, minutes = ?, difficulty = ?, image_key = ?, updated_at = ${nextVersionSql("updated_at")} WHERE id = ?`,
      params: [recipe.title, recipe.description, recipe.servings, recipe.minutes, recipe.difficulty, imageKey, target.id],
    });
    idSql = `?`;
    idParam = target.id;
    out.push({ sql: `DELETE FROM ingredients WHERE recipe_id = ?`, params: [target.id] });
    out.push({ sql: `DELETE FROM steps WHERE recipe_id = ?`, params: [target.id] });
    out.push({ sql: `DELETE FROM recipe_categories WHERE recipe_id = ?`, params: [target.id] });
  }

  // Alla ingredienser i EN sats och alla steg i EN sats (som JSON-parameter), så att antalet
  // satser är fast oavsett receptets storlek. Gratisplanen tillåter högst 50 D1-frågor per
  // anrop; med en sats per rad gick stora recept inte att spara. Ordningen (position) är
  // indexet i listan (json_each.key).
  if (recipe.ingredients.length) {
    out.push({
      sql: `INSERT INTO ingredients (recipe_id, position, quantity, unit, name)
            SELECT ${idSql}, j.key, json_extract(j.value, '$.q'), json_extract(j.value, '$.u'), json_extract(j.value, '$.n')
            FROM json_each(?) j ORDER BY j.key`,
      params: [idParam, JSON.stringify(recipe.ingredients.map((i) => ({ q: i.quantity, u: i.unit, n: i.name })))],
    });
  }
  if (recipe.steps.length) {
    out.push({
      sql: `INSERT INTO steps (recipe_id, position, text) SELECT ${idSql}, j.key, j.value FROM json_each(?) j ORDER BY j.key`,
      params: [idParam, JSON.stringify(recipe.steps)],
    });
  }

  const slugs = [...new Set(recipe.categories.map(slugify))];
  if (slugs.length) {
    out.push({
      sql: `INSERT INTO recipe_categories (recipe_id, category_id) SELECT ${idSql}, id FROM categories WHERE slug IN (${slugs.map(() => "?").join(", ")})`,
      params: [idParam, ...slugs],
    });
  }
  return out;
}

/** Ny kategori (name, slug); ingen ändring (changes = 0) om sluggen redan finns. */
export const CREATE_CATEGORY_SQL = `INSERT INTO categories (name, slug) VALUES (?, ?) ON CONFLICT(slug) DO NOTHING`;

/** Första lediga slug: "lasagne", "lasagne-2", "lasagne-3" … */
export function uniqueSlug(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}
