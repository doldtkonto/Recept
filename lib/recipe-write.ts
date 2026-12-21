// SQL för att skapa eller uppdatera ett recept från admin-formuläret.
// Returnerar parametriserade satser som körs i en D1-batch (en transaktion):
// antingen sparas allt eller ingenting.
import type { Recipe } from "./recipe.ts";
import { slugify } from "./recipe.ts";

export type Statement = { sql: string; params: (string | number | null)[] };
export type WriteTarget = { mode: "create"; slug: string } | { mode: "update"; id: number };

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
    out.push({
      sql: `UPDATE recipes SET title = ?, description = ?, servings = ?, minutes = ?, difficulty = ?, image_key = ?, updated_at = datetime('now') WHERE id = ?`,
      params: [recipe.title, recipe.description, recipe.servings, recipe.minutes, recipe.difficulty, imageKey, target.id],
    });
    idSql = `?`;
    idParam = target.id;
    out.push({ sql: `DELETE FROM ingredients WHERE recipe_id = ?`, params: [target.id] });
    out.push({ sql: `DELETE FROM steps WHERE recipe_id = ?`, params: [target.id] });
    out.push({ sql: `DELETE FROM recipe_categories WHERE recipe_id = ?`, params: [target.id] });
  }

  recipe.ingredients.forEach((ing, position) => {
    out.push({
      sql: `INSERT INTO ingredients (recipe_id, position, quantity, unit, name) VALUES (${idSql}, ?, ?, ?, ?)`,
      params: [idParam, position, ing.quantity, ing.unit, ing.name],
    });
  });
  recipe.steps.forEach((text, position) => {
    out.push({ sql: `INSERT INTO steps (recipe_id, position, text) VALUES (${idSql}, ?, ?)`, params: [idParam, position, text] });
  });

  const slugs = [...new Set(recipe.categories.map(slugify))];
  if (slugs.length) {
    out.push({
      sql: `INSERT INTO recipe_categories (recipe_id, category_id) SELECT ${idSql}, id FROM categories WHERE slug IN (${slugs.map(() => "?").join(", ")})`,
      params: [idParam, ...slugs],
    });
  }
  return out;
}

/** Första lediga slug: "lasagne", "lasagne-2", "lasagne-3" … */
export function uniqueSlug(base: string, taken: Set<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}
