import { env } from "cloudflare:workers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, isSameOriginPost, safeNextPath, sessionCookieOptions, verifyPassword } from "@/lib/auth";
import { hashIp, releaseLoginAttempt, reserveLoginAttempt } from "@/lib/login-limit";
import { rateLimited } from "@/lib/rate-limit";
import { startSession } from "@/lib/session";

export async function POST(request: Request) {
  // Inloggningsformuläret får bara skickas från kokboken själv (skydd mot CSRF).
  if (!isSameOriginPost(request)) return new Response("Förbjuden", { status: 403 });

  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  const next = safeNextPath(String(form.get("next") ?? ""));

  const back = (error: string) => {
    const url = new URL("/logga-in", request.url);
    url.searchParams.set("fel", error);
    if (next !== "/") url.searchParams.set("next", next);
    return NextResponse.redirect(url, 303);
  };

  if (!env.PASSWORD_HASH || !env.SESSION_SECRET) return back("ej-installt");

  // Cloudflare sätter alltid cf-connecting-ip i produktion. Lokalt saknas den.
  const ip = request.headers.get("cf-connecting-ip") ?? "lokal";
  // Snabb spärr i minnet hos Cloudflare (utan databasskrivning) mot flöden av inloggningsförsök.
  if (await rateLimited(env.LOGIN_RATE_LIMITER, `login:${ip}`)) return back("for-manga-forsok");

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
