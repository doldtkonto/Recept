"use server";

import { revalidatePath } from "next/cache";
import { parseRequestKey } from "@/lib/idempotency";
import { parseShoppingInput } from "@/lib/parse-item";
import { parseSeen } from "@/lib/shopping";
import { requireSession } from "@/lib/require-session";
import { addShoppingItemsOnce, deleteIfUnchanged, setCheckedIfUnchanged } from "@/lib/shopping-db";

// Alla ändringar skickar med varorna så som de visades på skärmen (id + mängd).
// Servern ändrar eller raderar bara varor som fortfarande ser likadana ut, så att en
// inaktuell skärm aldrig kan radera eller bocka av något som en annan enhet har lagt till.

export type ListResult = { error?: string; kept?: number };

const done = () => revalidatePath("/inkopslista");
const INVALID: ListResult = { error: "Ogiltig förfrågan. Ladda om sidan." };
const KEY_REUSED = { error: "Tillägget kunde inte kontrolleras. Ladda om sidan och försök igen." };
const CHANGED ="Varan har ändrats på en annan enhet. Listan är uppdaterad – kontrollera och försök igen.";

/**
 * Egen vara, t.ex. "2 dl grädde". Slås ihop med samma vara och enhet som redan finns.
 * requestKey: klientens engångsnyckel – ett omskickat anrop lägger aldrig till varan igen.
 */
export async function addOwnItem(text: string, requestKey: unknown): Promise<{ error?: string }> {
  await requireSession();
  const key = parseRequestKey(requestKey);
  if (!key || typeof text !== "string") return INVALID;
  const parsed = parseShoppingInput(text);
  if ("error" in parsed) return { error: parsed.error };
  const outcome = await addShoppingItemsOnce(key, { action: "addOwnItem", text }, [parsed], {});
  if (outcome.status === "conflict") return KEY_REUSED;
  done();
  return {};
}

export async function setItemChecked(seen: unknown, checked: boolean): Promise<ListResult> {
  await requireSession();
  const items = parseSeen([seen]);
  if (!items || typeof checked !== "boolean") return INVALID;
  const result = await setCheckedIfUnchanged(items[0], checked);
  done();
  // "gone": varan togs bort på en annan enhet – inget att göra.
  return result === "changed" ? { error: CHANGED } : {};
}

export async function deleteItem(seen: unknown): Promise<ListResult> {
  await requireSession();
  const items = parseSeen([seen]);
  if (!items) return INVALID;
  const { kept } = await deleteIfUnchanged(items);
  done();
  return kept ? { error: CHANGED, kept } : {};
}

/** Rensar de avbockade varor som visades. */
export async function clearChecked(seen: unknown): Promise<ListResult> {
  await requireSession();
  const items = parseSeen(seen);
  if (!items) return INVALID;
  const { kept } = await deleteIfUnchanged(items, true);
  done();
  return { kept };
}

/** Tömmer listan på de varor som visades. Varor som lagts till från en annan enhet under tiden behålls. */
export async function clearAll(seen: unknown): Promise<ListResult> {
  await requireSession();
  const items = parseSeen(seen);
  if (!items) return INVALID;
  const { kept } = await deleteIfUnchanged(items);
  done();
  return { kept };
}
