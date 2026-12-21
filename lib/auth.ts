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

/** Skapar en signerad sessionstoken som går ut efter SESSION_SECONDS. */
export async function createSessionToken(secret: string, now = Date.now()): Promise<string> {
  const expires = Math.floor(now / 1000) + SESSION_SECONDS;
  const payload = `v1.${expires}`;
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(payload)));
  return `${expires}.${toBase64Url(sig)}`;
}

export async function verifySessionToken(token: string | undefined, secret: string, now = Date.now()): Promise<boolean> {
  if (!token) return false;
  const [exp, sig] = token.split(".");
  const expires = Number(exp);
  if (!Number.isInteger(expires) || !sig || expires <= Math.floor(now / 1000)) return false;
  try {
    return await crypto.subtle.verify("HMAC", await hmacKey(secret), fromBase64Url(sig), encoder.encode(`v1.${expires}`));
  } catch {
    return false;
  }
}

/** Tillåt bara interna sökvägar efter inloggning (skyddar mot "öppen omdirigering"). */
export function safeNextPath(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next;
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
