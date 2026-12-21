// Engångsnycklar för tillägg i inköpslistan (migration 0005).
//
// Problemet: klienten skickar ett tillägg, servern sparar det, men svaret försvinner
// (nätverksavbrott). Klienten vet inte om det gick igenom och skickar igen – utan skydd
// läggs varorna då till två gånger.
//
// Lösningen: klienten skapar en nyckel (UUID) per tillägg och skickar samma nyckel vid
// varje nytt försök. Allt nedan körs i EN D1-batch, dvs. en transaktion:
//   1. Rensa nycklar äldre än REQUEST_KEY_TTL_MS (så att tabellen inte växer obegränsat).
//   2. Registrera nyckeln: INSERT … ON CONFLICT DO NOTHING, med ett slumpvärde (claim)
//      som bara detta anrop känner till.
//   3. Tilläggssatserna, som bara gör något om nyckeln har just detta anrops claim.
//   4. Läs tillbaka nyckelns rad.
// Har nyckeln redan använts (tidigare försök, eller ett samtidigt anrop som hann före)
// blir steg 3 helt utan verkan och det sparade resultatet skickas tillbaka. D1 kör
// skrivningar en i taget mot primärdatabasen, så två samtidiga anrop med samma nyckel
// kan aldrig båda få registrera den. Misslyckas batchen rullas allt tillbaka, även
// nyckeln, så ett nytt försök gör då tillägget på nytt – precis en gång.

import { shoppingAdditionStatements, type NewItem, type Statement } from "./shopping";

/** Hur länge en nyckel sparas. Klienter försöker igen inom sekunder–minuter, aldrig efter ett dygn. */
export const REQUEST_KEY_TTL_MS = 24 * 60 * 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Ny nyckel (UUID v4) i webbläsaren. crypto.randomUUID finns bara över https/localhost,
 * så utan den byggs nyckeln av getRandomValues (t.ex. när mobilen testar mot datorns IP via http).
 */
export function newRequestKey(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Validerar klientens nyckel (serverfunktioner tar emot godtycklig indata). */
export function parseRequestKey(input: unknown): string | null {
  return typeof input === "string" && UUID.test(input) ? input.toLowerCase() : null;
}

/** SHA-256 av anropets innehåll, så att samma nyckel med annat innehåll kan nekas. */
export async function requestFingerprint(payload: unknown): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify(payload))));
  return Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join("");
}

export type KeyedAddition = {
  key: string;
  fingerprint: string;
  /** Slumpvärde från servern, unikt per anrop. */
  claim: string;
  items: NewItem[];
  /** Resultatet som sparas och skickas tillbaka vid nya försök. */
  result: unknown;
  now: number;
};

/** Alla satser för ett tillägg med engångsnyckel. Den sista satsen läser nyckelns rad. */
export function keyedAdditionStatements(a: KeyedAddition): Statement[] {
  return [
    { sql: `DELETE FROM shopping_requests WHERE created_at < ?1`, params: [a.now - REQUEST_KEY_TTL_MS] },
    {
      sql: `INSERT INTO shopping_requests (request_key, fingerprint, claim, result, created_at)
            VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (request_key) DO NOTHING`,
      params: [a.key, a.fingerprint, a.claim, JSON.stringify(a.result), a.now],
    },
    ...shoppingAdditionStatements(a.items, { key: a.key, claim: a.claim }),
    { sql: `SELECT fingerprint, claim, result FROM shopping_requests WHERE request_key = ?1`, params: [a.key] },
  ];
}

export type KeyRow = { fingerprint: string; claim: string; result: string };

export type KeyedOutcome<T> =
  | { status: "applied"; result: T } // första gången: tillägget gjordes nu
  | { status: "replayed"; result: T } // nyckeln fanns redan: inget ändrades, samma resultat som första gången
  | { status: "conflict" }; // nyckeln användes redan för ett annat innehåll: inget ändrades

/** Tolkar raden som batchens sista sats läste. */
export function keyedOutcome<T>(a: Pick<KeyedAddition, "claim" | "fingerprint">, row: KeyRow | undefined): KeyedOutcome<T> {
  // Raden finns alltid: den registrerades i samma transaktion eller fanns redan.
  if (!row) throw new Error("Engångsnyckeln saknas efter tillägget.");
  if (row.claim === a.claim) return { status: "applied", result: JSON.parse(row.result) as T };
  if (row.fingerprint !== a.fingerprint) return { status: "conflict" };
  return { status: "replayed", result: JSON.parse(row.result) as T };
}
