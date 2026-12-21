// Sessioner på servern (migration 0006). Används av proxy.ts, route handlers och serverfunktioner.
//
// En session gäller bara om ALLA dessa stämmer:
//   1. Cookien har giltig HMAC-signatur med SESSION_SECRET och har inte gått ut.
//   2. Signaturen är bunden till nuvarande PASSWORD_HASH (byte av lösenord loggar ut alla).
//   3. Sessions-id:t finns i tabellen sessions och har inte gått ut (utloggning tar bort det).
// Saknas SESSION_SECRET eller PASSWORD_HASH godkänns ingen session alls (säkert läge).

import { createSessionToken, passwordBinding, sessionIdHash, verifySessionToken } from "./auth";

export type SessionEnv = { DB: D1Database; SESSION_SECRET?: string; PASSWORD_HASH?: string };

/** SQL för att spara en ny session och rensa utgångna (testas mot SQLite i tests/session.test.ts). */
export function startSessionStatements(idHash: string, expires: number, now: number) {
  return [
    { sql: `DELETE FROM sessions WHERE expires_at <= ?1`, params: [Math.floor(now / 1000)] },
    { sql: `INSERT INTO sessions (id_hash, created_at, expires_at) VALUES (?1, ?2, ?3)`, params: [idHash, Math.floor(now / 1000), expires] },
  ];
}
export const SESSION_LOOKUP_SQL = `SELECT 1 AS ok FROM sessions WHERE id_hash = ?1 AND expires_at > ?2`;
export const SESSION_DELETE_SQL = `DELETE FROM sessions WHERE id_hash = ?1`;

/** Skapar en ny session. Returnerar cookiens värde. */
export async function startSession(env: SessionEnv, now = Date.now()): Promise<string> {
  if (!env.SESSION_SECRET || !env.PASSWORD_HASH) throw new Error("SESSION_SECRET eller PASSWORD_HASH saknas");
  const { token, sessionId, expires } = await createSessionToken(env.SESSION_SECRET, await passwordBinding(env.PASSWORD_HASH), now);
  const statements = startSessionStatements(await sessionIdHash(sessionId), expires, now);
  await env.DB.batch(statements.map((s) => env.DB.prepare(s.sql).bind(...s.params)));
  return token;
}

/** Kontrollerar en cookie. Returnerar sessions-id:t om sessionen gäller, annars null. */
export async function validSession(env: SessionEnv, token: string | undefined, now = Date.now()): Promise<string | null> {
  if (!env.SESSION_SECRET || !env.PASSWORD_HASH || !token) return null;
  const sessionId = await verifySessionToken(token, env.SESSION_SECRET, await passwordBinding(env.PASSWORD_HASH), now);
  if (!sessionId) return null; // förfalskad, manipulerad, utgången eller från före lösenordsbyte – ingen databasfråga
  const row = await env.DB.prepare(SESSION_LOOKUP_SQL).bind(await sessionIdHash(sessionId), Math.floor(now / 1000)).first();
  return row ? sessionId : null;
}

/** Avslutar sessionen på servern (utloggning). Ofarligt om cookien är ogiltig. */
export async function endSession(env: SessionEnv, token: string | undefined): Promise<void> {
  if (!env.SESSION_SECRET || !env.PASSWORD_HASH || !token) return;
  const sessionId = await verifySessionToken(token, env.SESSION_SECRET, await passwordBinding(env.PASSWORD_HASH));
  if (sessionId) await env.DB.prepare(SESSION_DELETE_SQL).bind(await sessionIdHash(sessionId)).run();
}
