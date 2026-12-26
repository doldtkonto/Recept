import { env } from "cloudflare:workers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, isSameOriginPost, loginNextPath, sessionCookieOptions, verifyPassword } from "@/lib/auth";
import { hashIp, releaseLoginAttempt, reserveLoginAttempt } from "@/lib/login-limit";
import { rateLimited } from "@/lib/rate-limit";
import { startSession } from "@/lib/session";

/** Inloggningsformuläret är litet (lösenord ≤ 1024 tecken + adress); större kroppar läses aldrig in. */
const MAX_LOGIN_BODY_BYTES = 8 * 1024;

/** Läser högst max byte av kroppen; null om den är större (eller inte kan läsas). */
async function readLimitedBody(request: Request, max: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) return null;
  if (!request.body) return new Uint8Array();
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const out = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.byteLength;
  }
  return out;
}

export async function POST(request: Request) {
  // Inloggningsformuläret får bara skickas från kokboken själv (skydd mot CSRF).
  if (!isSameOriginPost(request)) return new Response("Förbjuden", { status: 403 });

  // Målsidan läses ur adressen redan här (ingen kropp behövs), så att även omdirigeringar
  // från spärren och vid trasig kropp behåller den.
  let next = loginNextPath(request.url);
  const back = (error: string) => {
    const url = new URL("/logga-in", request.url);
    url.searchParams.set("fel", error);
    if (next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url, 303);
  };

  if (!env.PASSWORD_HASH || !env.SESSION_SECRET) return back("ej-installt");

  // Cloudflare sätter alltid cf-connecting-ip i produktion. Lokalt saknas den.
  const ip = request.headers.get("cf-connecting-ip") ?? "lokal";
  // Snabb spärr i minnet hos Cloudflare (utan databasskrivning) mot flöden av inloggningsförsök –
  // kontrolleras INNAN kroppen läses, så att ett flöde av stora förfrågningar stoppas billigt.
  if (await rateLimited(env.LOGIN_RATE_LIMITER, `login:${ip}`)) return back("for-manga-forsok");

  const body = await readLimitedBody(request, MAX_LOGIN_BODY_BYTES);
  if (!body) return back("fel-losenord");
  let form: FormData;
  try {
    form = await new Response(body, { headers: { "content-type": request.headers.get("content-type") ?? "" } }).formData();
  } catch {
    return back("fel-losenord"); // trasig eller fel sorts kropp
  }
  const password = String(form.get("password") ?? "");
  next = loginNextPath(request.url, String(form.get("next") ?? ""));

  const attemptId = await reserveLoginAttempt(env.DB, await hashIp(ip, env.SESSION_SECRET));
  // Gränsen nådd: avvisa innan den kostsamma lösenordskontrollen.
  if (attemptId === null) return back("for-manga-forsok");

  if (!password || password.length > 1024 || !(await verifyPassword(password, env.PASSWORD_HASH))) return back("fel-losenord");

  // Lyckad inloggning ska inte räknas: ta bort reservationen.
  await releaseLoginAttempt(env.DB, attemptId);
  const response = NextResponse.redirect(new URL(next, request.url), 303);
  response.cookies.set(SESSION_COOKIE, await startSession(env), sessionCookieOptions());
  return response;
}
