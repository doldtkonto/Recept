// Inköpslistan i D1. Alla skrivningar är atomiska och skyddade mot samtidiga ändringar
// från flera enheter (se lib/shopping.ts).
import { env } from "cloudflare:workers";
import { keyedAdditionStatements, keyedOutcome, requestFingerprint, type KeyedOutcome, type KeyRow } from "./idempotency";
import { guardedDeleteStatement, remainingStatement, type NewItem, type SeenItem, type Statement } from "./shopping";

const run = (statements: Statement[]) => env.DB.batch(statements.map((s) => env.DB.prepare(s.sql).bind(...s.params)));

/**
 * Lägger till varor med engångsnyckel: samma nyckel ger aldrig mer än ett tillägg, och ett nytt
 * försök får samma resultat som det första (se lib/idempotency.ts).
 * payload: det klienten skickade, så att samma nyckel med annat innehåll kan nekas.
 */
export async function addShoppingItemsOnce<T>(
  key: string,
  payload: unknown,
  items: NewItem[],
  result: T,
): Promise<KeyedOutcome<T>> {
  const addition = { key, fingerprint: await requestFingerprint(payload), claim: crypto.randomUUID(), items, result, now: Date.now() };
  const results = await run(keyedAdditionStatements(addition));
  return keyedOutcome<T>(addition, results.at(-1)?.results[0] as KeyRow | undefined);
}

/** Bockar av/på en vara om den fortfarande ser ut som när den visades. */
export async function setCheckedIfUnchanged(item: SeenItem, checked: boolean): Promise<"ok" | "changed" | "gone"> {
  const res = await env.DB.prepare(`UPDATE shopping_items SET checked = ?1 WHERE id = ?2 AND quantity IS ?3`)
    .bind(checked ? 1 : 0, item.id, item.quantity)
    .run();
  if (res.meta.changes) return "ok";
  const exists = await env.DB.prepare(`SELECT 1 FROM shopping_items WHERE id = ?`).bind(item.id).first();
  return exists ? "changed" : "gone";
}

/**
 * Tar bort de visade varorna som inte ändrats sedan de visades. onlyChecked: bara avbockade.
 * Returnerar hur många som lämnades kvar för att de ändrats (eller bockats av/på) på en annan enhet.
 * Varor som en annan enhet lagt till och som aldrig visades rörs aldrig.
 */
export async function deleteIfUnchanged(items: SeenItem[], onlyChecked = false): Promise<{ kept: number }> {
  if (!items.length) return { kept: 0 };
  const del = guardedDeleteStatement(items, onlyChecked);
  const rem = remainingStatement(items);
  const [, remaining] = await env.DB.batch<{ n: number }>([
    env.DB.prepare(del.sql).bind(...del.params),
    env.DB.prepare(rem.sql).bind(...rem.params),
  ]);
  return { kept: remaining.results[0]?.n ?? 0 };
}
