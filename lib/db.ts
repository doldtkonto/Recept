// Läsning från D1 (endast server).
import { env } from "cloudflare:workers";
import type { RecipeSummary } from "./search";

type SummaryRow = {
  slug: string;
  title: string;
  description: string;
  minutes: number | null;
  image_key: string | null;
  categories: string;
  ingredients: string;
};

export async function getRecipeSummaries(): Promise<RecipeSummary[]> {
  const { results } = await env.DB.prepare(
    `SELECT r.slug, r.title, r.description, r.minutes, r.image_key,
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

export type RecipeDetail = {
  id: number;
  slug: string;
  title: string;
  description: string;
  servings: number;
  minutes: number | null;
  difficulty: string | null;
  imageKey: string | null;
  categories: { name: string; slug: string }[];
  ingredients: { id: number; quantity: number | null; unit: string | null; name: string }[];
  steps: string[];
  /** updated_at – används som version för att upptäcka ändringar från andra enheter. */
  version: string;
};

export async function getRecipe(slug: string): Promise<RecipeDetail | null> {
  return loadRecipe("slug = ?", slug);
}

export async function getRecipeById(id: number): Promise<RecipeDetail | null> {
  return loadRecipe("id = ?", id);
}

async function loadRecipe(where: "slug = ?" | "id = ?", value: string | number): Promise<RecipeDetail | null> {
  const recipe = await env.DB.prepare(
    `SELECT id, slug, title, description, servings, minutes, difficulty, image_key, updated_at FROM recipes WHERE ${where}`,
  )
    .bind(value)
    .first<{
      id: number;
      slug: string;
      title: string;
      description: string;
      servings: number;
      minutes: number | null;
      difficulty: string | null;
      image_key: string | null;
      updated_at: string;
    }>();
  if (!recipe) return null;

  const [categories, ingredients, steps] = await env.DB.batch([
    env.DB.prepare(
      `SELECT c.name, c.slug FROM recipe_categories rc JOIN categories c ON c.id = rc.category_id WHERE rc.recipe_id = ?`,
    ).bind(recipe.id),
    env.DB.prepare(`SELECT id, quantity, unit, name FROM ingredients WHERE recipe_id = ? ORDER BY position`).bind(recipe.id),
    env.DB.prepare(`SELECT text FROM steps WHERE recipe_id = ? ORDER BY position`).bind(recipe.id),
  ]);

  return {
    id: recipe.id,
    slug: recipe.slug,
    title: recipe.title,
    description: recipe.description,
    servings: recipe.servings,
    minutes: recipe.minutes,
    difficulty: recipe.difficulty,
    imageKey: recipe.image_key,
    categories: (categories.results as { name: string; slug: string }[]).sort((a, b) => a.name.localeCompare(b.name, "sv")),
    ingredients: ingredients.results as RecipeDetail["ingredients"],
    steps: (steps.results as { text: string }[]).map((s) => s.text),
    version: recipe.updated_at,
  };
}

export type AdminRecipeRow = { id: number; slug: string; title: string; imageKey: string | null; categories: string[]; updatedAt: string };

export async function getAdminRecipes(): Promise<AdminRecipeRow[]> {
  const { results } = await env.DB.prepare(
    `SELECT r.id, r.slug, r.title, r.image_key, r.updated_at,
       (SELECT json_group_array(c.name) FROM recipe_categories rc JOIN categories c ON c.id = rc.category_id WHERE rc.recipe_id = r.id) AS categories
     FROM recipes r`,
  ).all<{ id: number; slug: string; title: string; image_key: string | null; updated_at: string; categories: string }>();
  return results
    .map((r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      imageKey: r.image_key,
      updatedAt: r.updated_at,
      categories: (JSON.parse(r.categories) as string[]).sort((a, b) => a.localeCompare(b, "sv")),
    }))
    .sort((a, b) => a.title.localeCompare(b.title, "sv"));
}

export type CategoryRow = { id: number; name: string; slug: string; recipeCount: number };

export async function getAllCategories(): Promise<CategoryRow[]> {
  const { results } = await env.DB.prepare(
    `SELECT c.id, c.name, c.slug, (SELECT COUNT(*) FROM recipe_categories rc WHERE rc.category_id = c.id) AS recipe_count FROM categories c`,
  ).all<{ id: number; name: string; slug: string; recipe_count: number }>();
  return results
    .map((c) => ({ id: c.id, name: c.name, slug: c.slug, recipeCount: c.recipe_count }))
    .sort((a, b) => a.name.localeCompare(b.name, "sv"));
}

export type ShoppingRow = { id: number; name: string; quantity: number | null; unit: string | null; checked: boolean };

export async function getShoppingList(): Promise<ShoppingRow[]> {
  const { results } = await env.DB.prepare(
    `SELECT id, name, quantity, unit, checked FROM shopping_items ORDER BY checked, created_at, id`,
  ).all<{ id: number; name: string; quantity: number | null; unit: string | null; checked: number }>();
  return results.map((r) => ({ ...r, checked: r.checked === 1 }));
}
