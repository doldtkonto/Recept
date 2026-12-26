// Lösenordshash och sessionscookie med Web Crypto (fungerar i både Workers och Node).
//
// Lösenord:  lagras endast som PBKDF2-SHA256-hash: "pbkdf2_sha256$<iterationer>$<salt>$<hash>"
// Session:   cookie "<utgångstid>.<HMAC-signatur>", giltig i SESSION_SECONDS.

// __Host-: cookien kan bara sättas av just denna adress (inte av andra sajter på skyddas.se),
// kräver Secure och Path=/ och får inte ha Domain.
export const SESSION_COOKIE = "__Host-kokbok_session";
export const SESSION_SECONDS = 2 * 60 * 60; // 2 timmar
// 100 000 är högsta antalet iterationer som Workers tillåter för PBKDF2.
const PBKDF2_ITERATIONS = 100_000;

const encoder = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Jämför i konstant tid, så att svarstiden inte avslöjar hur mycket som stämde. */
function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function pbkdf2(password: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, 256);
  return new Uint8Array(bits);
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${toBase64Url(salt)}$${toBase64Url(hash)}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, iter, salt, hash] = stored.split("$");
  const iterations = Number(iter);
  if (scheme !== "pbkdf2_sha256" || !Number.isInteger(iterations) || iterations < 1 || !salt || !hash) return false;
  try {
    const actual = await pbkdf2(password, fromBase64Url(salt), iterations);
    return timingSafeEqual(actual, fromBase64Url(hash));
  } catch {
    return false;
  }
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

// ---- Sessionstoken ----
// Format: "<utgångstid>.<sessions-id>.<HMAC-signatur>".
//  - Signaturen (SESSION_SECRET) gör att förfalskade eller förlängda tokens avvisas utan databasfråga.
//  - Sessions-id:t (128 bitar slump) måste dessutom finnas i tabellen sessions (lib/session.ts),
//    så att en session kan avslutas på servern (utloggning) – en stulen cookie slutar då gälla.
//  - Signaturen täcker även ett fingeravtryck av PASSWORD_HASH ("binding"): byts lösenordet
//    blir alla befintliga sessioner ogiltiga, på alla enheter.

export type SessionToken = { token: string; sessionId: string; expires: number };

const SESSION_ID = /^[A-Za-z0-9_-]{22}$/; // 16 byte i base64url

function sessionPayload(expires: number, sessionId: string, binding: string): Uint8Array<ArrayBuffer> {
  return encoder.encode(`v2.${expires}.${sessionId}.${binding}`);
}

/** Skapar en ny, signerad sessionstoken som går ut efter SESSION_SECONDS. */
export async function createSessionToken(secret: string, binding: string, now = Date.now()): Promise<SessionToken> {
  const expires = Math.floor(now / 1000) + SESSION_SECONDS;
  const sessionId = toBase64Url(crypto.getRandomValues(new Uint8Array(16)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), sessionPayload(expires, sessionId, binding)));
  return { token: `${expires}.${sessionId}.${toBase64Url(sig)}`, sessionId, expires };
}

/**
 * Kontrollerar signatur och utgångstid. Returnerar sessions-id:t, eller null.
 * Obs: avgör inte ensam om sessionen gäller – den måste också finnas i databasen (lib/session.ts).
 */
export async function verifySessionToken(
  token: string | undefined,
  secret: string,
  binding: string,
  now = Date.now(),
): Promise<string | null> {
  if (!token || token.length > 200) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [exp, sessionId, sig] = parts;
  const expires = Number(exp);
  if (!/^\d{1,12}$/.test(exp) || !SESSION_ID.test(sessionId) || !sig || expires <= Math.floor(now / 1000)) return null;
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromBase64Url(sig), sessionPayload(expires, sessionId, binding));
    return ok ? sessionId : null;
  } catch {
    return null;
  }
}

/** Fingeravtryck av lösenordshashen, för att binda sessioner till nuvarande lösenord. */
export async function passwordBinding(passwordHash: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(`session-binding:v1:${passwordHash}`))));
}

/** Sessions-id lagras bara som SHA-256 i databasen, så att en läckt databas inte ger giltiga sessioner. */
export async function sessionIdHash(sessionId: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(`session-id:v1:${sessionId}`)));
  return Array.from(digest, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Tillåt bara interna sökvägar efter inloggning (skyddar mot "öppen omdirigering").
 * URL-tolken stryker tabbar och radbrytningar ("/\t/evil.example" blir "//evil.example"),
 * så kontrolltecken och omvända snedstreck nekas helt, och resultatet tolkas som en riktig
 * URL som måste ha samma ursprung.
 */
export function safeNextPath(next: string | null | undefined): string {
  if (typeof next !== "string" || next.length > 2000) return "/";
  // eslint-disable-next-line no-control-regex
  if (!next.startsWith("/") || /[\u0000-\u001f\u007f\\]/.test(next)) return "/";
  const origin = "https://kokbok.invalid";
  let url: URL;
  try {
    url = new URL(next, origin);
  } catch {
    return "/";
  }
  if (url.origin !== origin) return "/";
  const path = url.pathname + url.search + url.hash;
  return path.startsWith("//") ? "/" : path;
}

/**
 * Målsidan efter inloggning (0307726e). Inloggningsformuläret skickar den i adressen, så att den
 * finns även när förfrågan avvisas innan kroppen läses (spärren för inloggningsförsök, för stor
 * eller trasig kropp). Annars används formulärets fält. Båda kontrolleras med safeNextPath.
 */
export function loginNextPath(requestUrl: string, formNext?: string | null): string {
  let fromUrl: string | null = null;
  try {
    fromUrl = new URL(requestUrl).searchParams.get("next");
  } catch {
    fromUrl = null;
  }
  const next = safeNextPath(fromUrl);
  return next !== "/" ? next : safeNextPath(formNext);
}

/**
 * Skydd mot CSRF för formulär som postas direkt till route handlers (inloggning, utloggning).
 * Webbläsare skickar alltid Origin vid POST; finns den måste den vara samma värd som förfrågan.
 */
export function isSameOriginPost(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (origin === null) return true; // t.ex. curl – ingen webbläsare att lura
  if (origin === "null") return false;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

/** Cookie-attribut. Alltid Secure (krävs av __Host-; webbläsare godtar det även på http://localhost). */
export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_SECONDS,
  };
}
