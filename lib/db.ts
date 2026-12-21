// Läsning från D1 (endast server).
import { env } from "cloudflare:workers";
import type { RecipeSummary } from "./search";

type SummaryRow = {
  slug: string;
  title: string;
  description: string;
  minutes: number | null;
  image_key: string | null;
  is_favorite: number;
  categories: string;
  ingredients: string;
};

export async function getRecipeSummaries(): Promise<RecipeSummary[]> {
  const { results } = await env.DB.prepare(
    `SELECT r.slug, r.title, r.description, r.minutes, r.image_key, r.is_favorite,
       (SELECT json_group_array(json_object('name', c.name, 'slug', c.slug))
          FROM recipe_categories rc JOIN categories c ON c.id = rc.category_id
          WHERE rc.recipe_id = r.id) AS categories,
       (SELECT json_group_array(i.name) FROM ingredients i WHERE i.recipe_id = r.id) AS ingredients
     FROM recipes r`,
  ).all<SummaryRow>();

  return results.map((row) => ({
    slug: row.slug,
    title: row.title,
    description: row.description,
    minutes: row.minutes,
    imageKey: row.image_key,
    isFavorite: row.is_favorite === 1,
    categories: (JSON.parse(row.categories) as { name: string; slug: string }[]).sort((a, b) => a.name.localeCompare(b.name, "sv")),
    ingredientNames: JSON.parse(row.ingredients) as string[],
  }));
}

/** Kategorier som används av minst ett recept. */
export async function getUsedCategories(): Promise<{ name: string; slug: string }[]> {
  const { results } = await env.DB.prepare(
    `SELECT c.name, c.slug FROM categories c
     WHERE EXISTS (SELECT 1 FROM recipe_categories rc WHERE rc.category_id = c.id)`,
  ).all<{ name: string; slug: string }>();
  return results.sort((a, b) => a.name.localeCompare(b.name, "sv"));
}

export function imageUrl(key: string): string {
  return `/bilder/${key}`;
}
