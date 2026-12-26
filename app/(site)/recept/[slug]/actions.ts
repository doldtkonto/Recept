"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { deleteImage } from "@/lib/image-store";
import { scaleQuantity } from "@/lib/quantity";
import { parseRequestKey } from "@/lib/idempotency";
import { requireSession } from "@/lib/require-session";
import { addShoppingItemsOnce } from "@/lib/shopping-db";

function refresh(slug: string) {
  revalidatePath(`/recept/${slug}`);
  revalidatePath("/");
}

const DELETE_CONFLICT_MESSAGE =
  "Receptet har ändrats på en annan enhet sedan sidan öppnades, så det togs inte bort. Ladda om sidan och kontrollera innan du tar bort det.";

/**
 * Tar bort receptet. version: receptets updated_at när sidan visades – har receptet ändrats
 * sedan dess (t.ex. på en annan enhet) tas det inte bort, så att nyare ändringar inte går förlorade.
 */
export async function deleteRecipe(slug: string, version: string): Promise<{ error?: string }> {
  await requireSession();
  if (typeof slug !== "string" || slug.length > 300 || typeof version !== "string" || !version || version.length > 40) {
    return { error: "Ogiltig förfrågan. Ladda om sidan." };
  }
  // Ingredienser, steg och kategorikopplingar tas bort automatiskt (ON DELETE CASCADE).
  const row = await env.DB.prepare(`DELETE FROM recipes WHERE slug = ? AND updated_at = ? RETURNING image_key`)
    .bind(slug, version)
    .first<{ image_key: string | null }>();
  if (!row) {
    const exists = await env.DB.prepare(`SELECT 1 FROM recipes WHERE slug = ?`).bind(slug).first();
    if (exists) {
      refresh(slug);
      return { error: DELETE_CONFLICT_MESSAGE };
    }
  } else if (row.image_key) {
    // Receptet är redan borttaget: ett fel vid bildstädningen får inte visas som "inget ändrades".
    try {
      const used = await env.DB.prepare(`SELECT 1 FROM recipes WHERE image_key = ? LIMIT 1`).bind(row.image_key).first();
      if (!used) await deleteImage(row.image_key);
    } catch (e) {
      console.error("Bilden kunde inte tas bort ur bildlagringen", row.image_key, e);
    }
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
  requestKey: unknown,
): Promise<{ added: number; error?: string }> {
  await requireSession();
  const key = parseRequestKey(requestKey);
  if (
    !key ||
    typeof slug !== "string" ||
    (ingredientIds !== null && !(Array.isArray(ingredientIds) && ingredientIds.length <= 1000 && ingredientIds.every(Number.isSafeInteger)))
  )
    return { added: 0, error: "Ogiltig förfrågan. Ladda om sidan." };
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

  // Ett omskickat anrop med samma nyckel lägger inte till något igen, utan får samma svar som första gången.
  const outcome = await addShoppingItemsOnce(
    key,
    { action: "addToShoppingList", slug, servings, ingredientIds },
    chosen.map((i) => ({ name: i.name, unit: i.unit, quantity: scaleQuantity(i.quantity, recipe.servings, servings) })),
    { added: chosen.length },
  );
  if (outcome.status === "conflict") return { added: 0, error: "Tillägget kunde inte kontrolleras. Ladda om sidan och försök igen." };

  revalidatePath("/inkopslista");
  return outcome.result;
}
