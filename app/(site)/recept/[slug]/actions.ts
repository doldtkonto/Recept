"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { scaleQuantity } from "@/lib/quantity";
import { planShoppingAdditions, type ShoppingItem } from "@/lib/shopping";

function refresh(slug: string) {
  revalidatePath(`/recept/${slug}`);
  revalidatePath("/");
  revalidatePath("/favoriter");
}

export async function toggleFavorite(slug: string): Promise<void> {
  await env.DB.prepare(`UPDATE recipes SET is_favorite = 1 - is_favorite WHERE slug = ?`).bind(slug).run();
  refresh(slug);
}

export async function saveNotes(slug: string, notes: string): Promise<{ error?: string }> {
  const text = String(notes ?? "").trim();
  if (text.length > 5000) return { error: "Anteckningarna är för långa (max 5000 tecken)." };
  const res = await env.DB.prepare(`UPDATE recipes SET notes = ?, updated_at = datetime('now') WHERE slug = ?`).bind(text, slug).run();
  if (!res.meta.changes) return { error: "Receptet hittades inte." };
  refresh(slug);
  return {};
}

export async function deleteRecipe(slug: string): Promise<void> {
  const row = await env.DB.prepare(`SELECT image_key FROM recipes WHERE slug = ?`).bind(slug).first<{ image_key: string | null }>();
  if (row) {
    // Ingredienser, steg och kategorikopplingar tas bort automatiskt (ON DELETE CASCADE).
    await env.DB.prepare(`DELETE FROM recipes WHERE slug = ?`).bind(slug).run();
    if (row.image_key) await env.IMAGES.delete(row.image_key);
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

  const { results: existingRows } = await env.DB.prepare(
    `SELECT id, name_key, quantity, unit, checked FROM shopping_items WHERE checked = 0`,
  ).all<{ id: number; name_key: string; quantity: number | null; unit: string | null; checked: number }>();
  const existing: ShoppingItem[] = existingRows.map((r) => ({ id: r.id, nameKey: r.name_key, quantity: r.quantity, unit: r.unit, checked: false }));

  const plan = planShoppingAdditions(
    existing,
    chosen.map((i) => ({ name: i.name, unit: i.unit, quantity: scaleQuantity(i.quantity, recipe.servings, servings) })),
  );

  const statements = [
    ...plan.updates.map((u) => env.DB.prepare(`UPDATE shopping_items SET quantity = ? WHERE id = ?`).bind(u.quantity, u.id)),
    ...plan.inserts.map((i) =>
      env.DB.prepare(`INSERT INTO shopping_items (name, name_key, quantity, unit) VALUES (?, ?, ?, ?)`).bind(i.name, i.nameKey, i.quantity, i.unit),
    ),
  ];
  if (statements.length) await env.DB.batch(statements);

  revalidatePath("/inkopslista");
  return { added: chosen.length };
}
