"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteImage } from "@/lib/image-store";
import { scaleQuantity } from "@/lib/quantity";
import { addShoppingItems } from "@/lib/shopping-db";

function refresh(slug: string) {
  revalidatePath(`/recept/${slug}`);
  revalidatePath("/");
}

export async function deleteRecipe(slug: string): Promise<void> {
  const row = await env.DB.prepare(`SELECT image_key FROM recipes WHERE slug = ?`).bind(slug).first<{ image_key: string | null }>();
  if (row) {
    // Ingredienser, steg och kategorikopplingar tas bort automatiskt (ON DELETE CASCADE).
    await env.DB.prepare(`DELETE FROM recipes WHERE slug = ?`).bind(slug).run();
    if (row.image_key) await deleteImage(row.image_key);
  }
  refresh(slug);
  redirect("/");
}

/**
 * Lägger receptets ingredienser (alla, eller de valda) i inköpslistan, skalade till valt antal portioner.
 * Mängderna räknas om på servern från databasen – klienten skickar bara portioner och vilka rader.
 */
export async function addToShoppingList(
  slug: string,
  servings: number,
  ingredientIds: number[] | null,
): Promise<{ added: number; error?: string }> {
  if (!Number.isInteger(servings) || servings < 1 || servings > 100) return { added: 0, error: "Ogiltigt antal portioner." };

  const recipe = await env.DB.prepare(`SELECT id, servings FROM recipes WHERE slug = ?`).bind(slug).first<{ id: number; servings: number }>();
  if (!recipe) return { added: 0, error: "Receptet hittades inte." };

  const { results: ingredients } = await env.DB.prepare(
    `SELECT id, quantity, unit, name FROM ingredients WHERE recipe_id = ? ORDER BY position`,
  )
    .bind(recipe.id)
    .all<{ id: number; quantity: number | null; unit: string | null; name: string }>();

  const wanted = ingredientIds ? new Set(ingredientIds) : null;
  const chosen = ingredients.filter((i) => !wanted || wanted.has(i.id));
  if (!chosen.length) return { added: 0, error: "Inga ingredienser valda." };

  await addShoppingItems(
    chosen.map((i) => ({ name: i.name, unit: i.unit, quantity: scaleQuantity(i.quantity, recipe.servings, servings) })),
  );

  revalidatePath("/inkopslista");
  return { added: chosen.length };
}
