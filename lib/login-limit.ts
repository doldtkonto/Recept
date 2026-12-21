// Skydd mot lösenordsgissning: högst LOGIN_MAX_FAILURES misslyckade försök per IP-adress
// under ett rullande fönster på LOGIN_WINDOW_MS, och högst LOGIN_GLOBAL_MAX_FAILURES från alla
// adresser tillsammans. Bara misslyckade försök räknas.
//
// Säkert vid samtidiga förfrågningar ("reservera först, frisläpp vid lyckad inloggning"):
//   1. Innan lösenordet kontrolleras reserveras en plats med EN atomisk SQL-sats
//      (INSERT … SELECT … WHERE antal < gräns). D1 kör skrivningar en i taget mot
//      primärdatabasen, så två parallella förfrågningar kan aldrig båda se "2 av 3".
//   2. Fel lösenord: reservationen ligger kvar och räknas som ett misslyckat försök.
//   3. Rätt lösenord: reservationen tas bort, så lyckade inloggningar räknas inte.
// Om förfrågan avbryts mitt i blir reservationen kvar och räknas som misslyckad (säkert läge).

export const LOGIN_WINDOW_MS = 10 * 60 * 1000;
export const LOGIN_MAX_FAILURES = 3;
/**
 * Övergripande tak för misslyckade försök från ALLA adresser tillsammans under samma fönster.
 * Skyddar mot gissning från många IP-adresser (botnät): högst 100 per 10 minuter, dvs. högst
 * 14 400 gissningar per dygn i stället för obegränsat. Avvägning: ett angrepp från minst 34
 * adresser kan tillfälligt spärra inloggningen även för dig – men aldrig ge åtkomst.
 * Redan inloggade enheter påverkas inte.
 */
export const LOGIN_GLOBAL_MAX_FAILURES = 100;

const encoder = new TextEncoder();

/**
 * Normaliserar adressen som räknas. IPv6 räknas per /64-nät: en vanlig internetanslutning
 * får ett helt /64-nät (miljarder adresser), så per enskild IPv6-adress vore gränsen lätt att kringgå.
 */
export function ipKey(ip: string): string {
  const value = ip.trim().toLowerCase();
  if (!value.includes(":")) return value;
  const [head, tail = ""] = value.split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const groups = value.includes("::")
    ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right]
    : left;
  return groups.slice(0, 4).map((g) => (parseInt(g, 16) || 0).toString(16)).join(":") + "::/64";
}

/** HMAC-SHA256 av adressen med SESSION_SECRET, så att IP-adresser aldrig lagras i klartext. */
export async function hashIp(ip: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`login-ip:v1:${ipKey(ip)}`)));
  return Array.from(sig, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Reserverar en försöksplats. Returnerar platsens id, eller null om gränsen redan är nådd.
 * Rensar samtidigt bort försök som är äldre än fönstret.
 */
export async function reserveLoginAttempt(db: D1Database, ipHash: string, now = Date.now()): Promise<number | null> {
  const since = now - LOGIN_WINDOW_MS;
  const [, reserved] = await db.batch<{ id: number }>([
    db.prepare("DELETE FROM login_attempts WHERE attempted_at <= ?1").bind(since),
    db
      .prepare(
        `INSERT INTO login_attempts (ip_hash, attempted_at)
         SELECT ?1, ?2
         WHERE (SELECT COUNT(*) FROM login_attempts WHERE ip_hash = ?1 AND attempted_at > ?3) < ?4
           AND (SELECT COUNT(*) FROM login_attempts WHERE attempted_at > ?3) < ?5
         RETURNING id`,
      )
      .bind(ipHash, now, since, LOGIN_MAX_FAILURES, LOGIN_GLOBAL_MAX_FAILURES),
  ]);
  return reserved.results[0]?.id ?? null;
}

/** Tar bort en reservation efter lyckad inloggning, så att den inte räknas som misslyckad. */
export async function releaseLoginAttempt(db: D1Database, id: number): Promise<void> {
  await db.prepare("DELETE FROM login_attempts WHERE id = ?1").bind(id).run();
}
