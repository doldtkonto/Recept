"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { checkImage, imageKeyFor } from "@/lib/image";
import { deleteImage, putImage } from "@/lib/image-store";
import { recipeSchema, slugify } from "@/lib/recipe";
import { buildRecipeWrites, uniqueSlug } from "@/lib/recipe-write";
import { requireSession } from "@/lib/require-session";

// Alla funktioner här kan anropas direkt av vem som helst som känner till deras id.
// Därför: inloggningskontroll först, och all indata valideras på servern (typen i
// TypeScript-signaturen är ingen garanti – klienten kan skicka vad som helst).

export type SaveResult = { message: string; fieldErrors: Record<string, string> };

const CONFLICT_MESSAGE =
  "Receptet har ändrats på en annan enhet sedan du öppnade formuläret, så inget sparades. Dina ändringar finns kvar här – kopiera det du vill behålla och ladda sedan om sidan.";

const isId = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) > 0;

function revalidateAll(slug?: string) {
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/kategorier");
  if (slug) revalidatePath(`/recept/${slug}`);
}

/**
 * Sparar ett recept från admin-formuläret. formData innehåller:
 *   data         JSON med receptet (valideras med samma schema som importen)
 *   id           finns vid redigering
 *   image        ny bild (valfri, kontrolleras på servern)
 *   removeImage  "1" om befintlig bild ska tas bort
 *   version      receptets updated_at när formuläret öppnades (krävs vid redigering)
 */
export async function saveRecipe(formData: FormData): Promise<SaveResult> {
  await requireSession();
  if (!(formData instanceof FormData)) return { message: "Ogiltig förfrågan. Ladda om sidan.", fieldErrors: {} };
  const idValue = formData.get("id");
  const id = idValue ? Number(idValue) : null;
  if (id !== null && !isId(id)) return { message: "Ogiltigt recept.", fieldErrors: {} };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("data") ?? ""));
  } catch {
    return { message: "Formuläret kunde inte läsas. Ladda om sidan och försök igen.", fieldErrors: {} };
  }
  // Slug och bildsökväg styrs av servern, aldrig av formuläret.
  if (raw && typeof raw === "object") {
    delete (raw as Record<string, unknown>).slug;
    delete (raw as Record<string, unknown>).image;
  }

  const parsed = recipeSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form";
      fieldErrors[key] ??= issue.message;
    }
    return { message: "Kontrollera de markerade fälten.", fieldErrors };
  }
  const recipe = parsed.data;

  // Befintligt recept vid redigering
  let existing: { slug: string; image_key: string | null; updated_at: string } | null = null;
  const version = String(formData.get("version") ?? "");
  if (id !== null) {
    existing = await env.DB.prepare(`SELECT slug, image_key, updated_at FROM recipes WHERE id = ?`).bind(id).first();
    if (!existing) return { message: "Receptet finns inte längre. Det kan ha tagits bort från en annan enhet.", fieldErrors: {} };
    // Snabb kontroll innan bilden laddas upp; den slutgiltiga kontrollen sker i samma transaktion som sparningen.
    if (!version || existing.updated_at !== version) return { message: CONFLICT_MESSAGE, fieldErrors: {} };
  }

  // Slug: oförändrad vid redigering (adressen ska inte ändras), unik vid nytt recept.
  let slug: string;
  if (existing) {
    slug = existing.slug;
  } else {
    const { results } = await env.DB.prepare(`SELECT slug FROM recipes WHERE slug = ? OR slug LIKE ?`)
      .bind(recipe.slug, `${recipe.slug}-%`)
      .all<{ slug: string }>();
    slug = uniqueSlug(recipe.slug, new Set(results.map((r) => r.slug)));
  }

  // Bild
  let newImageKey: string | null = null;
  const file = formData.get("image");
  if (file instanceof File && file.size > 0) {
    const checked = checkImage(new Uint8Array(await file.arrayBuffer()));
    if ("error" in checked) return { message: checked.error, fieldErrors: { image: checked.error } };
    newImageKey = await imageKeyFor(slug, checked);
    await putImage(newImageKey, checked.bytes, checked.type);
  }
  const removeImage = formData.get("removeImage") === "1";
  const finalImageKey = newImageKey ?? (removeImage ? null : (existing?.image_key ?? null));

  const writes = buildRecipeWrites(
    recipe,
    existing ? { mode: "update", id: id!, expectedVersion: version } : { mode: "create", slug },
    finalImageKey,
  );
  try {
    await env.DB.batch(writes.map((w) => env.DB.prepare(w.sql).bind(...w.params)));
  } catch (e) {
    // Inget sparades – ta bort den nyss uppladdade bilden så att den inte blir kvar.
    if (newImageKey && newImageKey !== existing?.image_key) await deleteImage(newImageKey);
    // Versionskontrollen avbröt sparningen: receptet ändrades (eller togs bort) på en annan enhet.
    if (existing) {
      const now = await env.DB.prepare(`SELECT updated_at FROM recipes WHERE id = ?`).bind(id).first<{ updated_at: string }>();
      if (now?.updated_at !== version) return { message: CONFLICT_MESSAGE, fieldErrors: {} };
    }
    console.error("saveRecipe misslyckades", e);
    return { message: "Receptet kunde inte sparas. Försök igen.", fieldErrors: {} };
  }

  // Ersatt eller borttagen bild tas bort ur bildlagringen.
  if (existing?.image_key && existing.image_key !== finalImageKey) {
    await deleteImage(existing.image_key);
  }

  revalidateAll(slug);
  redirect(`/recept/${slug}`);
}

export async function deleteRecipeFromAdmin(id: number): Promise<void> {
  await requireSession();
  if (!isId(id)) return;
  const row = await env.DB.prepare(`SELECT slug, image_key FROM recipes WHERE id = ?`).bind(id).first<{ slug: string; image_key: string | null }>();
  if (row) {
    await env.DB.prepare(`DELETE FROM recipes WHERE id = ?`).bind(id).run();
    if (row.image_key) await deleteImage(row.image_key);
  }
  revalidateAll(row?.slug);
}

// ---- Kategorier ----

export type CategoryResult = { error?: string };

const INVALID: CategoryResult = { error: "Ogiltig förfrågan. Ladda om sidan." };

function categoryName(input: unknown): { name: string; slug: string } | { error: string } {
  const name = String(input ?? "").trim().replace(/\s+/g, " ");
  if (!name) return { error: "Skriv ett namn." };
  if (name.length > 40) return { error: "Namnet är för långt (max 40 tecken)." };
  const slug = slugify(name);
  if (!slug) return { error: "Namnet måste innehålla bokstäver eller siffror." };
  return { name, slug };
}

export async function createCategory(input: string): Promise<CategoryResult> {
  await requireSession();
  if (typeof input !== "string") return INVALID;
  const c = categoryName(input);
  if ("error" in c) return c;
  const exists = await env.DB.prepare(`SELECT 1 FROM categories WHERE slug = ?`).bind(c.slug).first();
  if (exists) return { error: "Kategorin finns redan." };
  await env.DB.prepare(`INSERT INTO categories (name, slug) VALUES (?, ?)`).bind(c.name, c.slug).run();
  revalidateAll();
  return {};
}

export async function renameCategory(id: number, input: string): Promise<CategoryResult> {
  await requireSession();
  if (!isId(id) || typeof input !== "string") return INVALID;
  const c = categoryName(input);
  if ("error" in c) return c;
  const clash = await env.DB.prepare(`SELECT id FROM categories WHERE slug = ? AND id != ?`).bind(c.slug, id).first();
  if (clash) return { error: "Det finns redan en kategori med det namnet." };
  const res = await env.DB.prepare(`UPDATE categories SET name = ?, slug = ? WHERE id = ?`).bind(c.name, c.slug, id).run();
  if (!res.meta.changes) return { error: "Kategorin finns inte längre." };
  revalidateAll();
  return {};
}

/** Tar bort kategorin. Recepten finns kvar men tappar kategorin (ON DELETE CASCADE på kopplingen). */
export async function deleteCategory(id: number): Promise<CategoryResult> {
  await requireSession();
  if (!isId(id)) return INVALID;
  await env.DB.prepare(`DELETE FROM categories WHERE id = ?`).bind(id).run();
  revalidateAll();
  return {};
}
