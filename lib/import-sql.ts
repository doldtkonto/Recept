// Bygger SQL för att importera (eller uppdatera) recept i D1.
// Recept identifieras med sin slug: finns den redan uppdateras receptet
// i stället för att det dupliceras.
import type { Recipe } from "./recipe.ts";
import { slugify } from "./recipe.ts";
import { nextVersionSql } from "./recipe-write.ts";

export type ImportRecipe = Recipe & {
  /** Ny bildnyckel i bildlagringen. undefined = behåll befintlig bild. */
  imageKey?: string;
  /**
   * Receptets version (updated_at) när importen läste databasen; null = receptet fanns inte.
   * Har receptet ändrats (eller skapats) sedan dess, t.ex. i admin, avbryts HELA importen i
   * stället för att skriva över ändringen. undefined = ingen kontroll.
   */
  expectedVersion?: string | null;
};

/** Markör i felet när versionskontrollen slår till (json() på ogiltig text ger "malformed JSON"). */
export const IMPORT_CONFLICT = "versionskonflikt";

export function sqlValue(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "1" : "0";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error(`Ogiltigt tal: ${v}`);
    return String(v);
  }
  return `'${v.replace(/'/g, "''")}'`;
}

export function buildImportSql(recipes: ImportRecipe[]): string {
  const out: string[] = [];

  for (const r of recipes) {
    const slug = sqlValue(r.slug);
    const recipeId = `(SELECT id FROM recipes WHERE slug = ${slug})`;

    if (r.expectedVersion !== undefined) {
      // Stämmer inte versionen kastar json() ett fel och hela filen rullas tillbaka – inget skrivs.
      out.push(
        `SELECT CASE WHEN (SELECT updated_at FROM recipes WHERE slug = ${slug}) IS ${sqlValue(r.expectedVersion)} THEN 1 ELSE json('${IMPORT_CONFLICT}') END;`,
      );
    }

    for (const name of r.categories) {
      out.push(
        `INSERT INTO categories (name, slug) VALUES (${sqlValue(name)}, ${sqlValue(slugify(name))}) ON CONFLICT(slug) DO NOTHING;`,
      );
    }

    out.push(
      `INSERT INTO recipes (slug, title, description, servings, minutes, difficulty, image_key) VALUES (` +
        [
          slug,
          sqlValue(r.title),
          sqlValue(r.description),
          sqlValue(r.servings),
          sqlValue(r.minutes),
          sqlValue(r.difficulty),
          sqlValue(r.imageKey ?? null),
        ].join(", ") +
        `) ON CONFLICT(slug) DO UPDATE SET title = excluded.title, description = excluded.description, servings = excluded.servings, minutes = excluded.minutes, difficulty = excluded.difficulty, ` +
        `image_key = COALESCE(excluded.image_key, recipes.image_key), updated_at = ${nextVersionSql("recipes.updated_at")};`,
    );

    out.push(`DELETE FROM ingredients WHERE recipe_id = ${recipeId};`);
    out.push(`DELETE FROM steps WHERE recipe_id = ${recipeId};`);
    out.push(`DELETE FROM recipe_categories WHERE recipe_id = ${recipeId};`);

    out.push(
      `INSERT INTO ingredients (recipe_id, position, quantity, unit, name) VALUES ` +
        r.ingredients.map((i, pos) => `(${recipeId}, ${pos}, ${sqlValue(i.quantity)}, ${sqlValue(i.unit)}, ${sqlValue(i.name)})`).join(", ") +
        ";",
    );
    out.push(
      `INSERT INTO steps (recipe_id, position, text) VALUES ` +
        r.steps.map((text, pos) => `(${recipeId}, ${pos}, ${sqlValue(text)})`).join(", ") +
        ";",
    );

    if (r.categories.length) {
      const slugs = [...new Set(r.categories.map(slugify))].map(sqlValue).join(", ");
      out.push(
        `INSERT INTO recipe_categories (recipe_id, category_id) SELECT r.id, c.id FROM recipes r, categories c WHERE r.slug = ${slug} AND c.slug IN (${slugs});`,
      );
    }
  }

  return out.join("\n") + "\n";
}
