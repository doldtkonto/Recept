"use server";

import { env } from "cloudflare:workers";
import { revalidatePath } from "next/cache";
import { parseShoppingInput } from "@/lib/parse-item";
import { addShoppingItems } from "@/lib/shopping-db";

const done = () => revalidatePath("/inkopslista");

/** Egen vara, t.ex. "2 dl grädde". Slås ihop med samma vara och enhet som redan finns. */
export async function addOwnItem(text: string): Promise<{ error?: string }> {
  const parsed = parseShoppingInput(String(text ?? ""));
  if ("error" in parsed) return { error: parsed.error };
  await addShoppingItems([parsed]);
  done();
  return {};
}

export async function setItemChecked(id: number, checked: boolean): Promise<void> {
  await env.DB.prepare(`UPDATE shopping_items SET checked = ? WHERE id = ?`).bind(checked ? 1 : 0, id).run();
  done();
}

export async function deleteItem(id: number): Promise<void> {
  await env.DB.prepare(`DELETE FROM shopping_items WHERE id = ?`).bind(id).run();
  done();
}

export async function clearChecked(): Promise<void> {
  await env.DB.prepare(`DELETE FROM shopping_items WHERE checked = 1`).run();
  done();
}

export async function clearAll(): Promise<void> {
  await env.DB.prepare(`DELETE FROM shopping_items`).run();
  done();
}
