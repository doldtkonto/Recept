import { env } from "cloudflare:workers";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, isSameOriginPost, sessionCookieOptions } from "@/lib/auth";
import { endSession } from "@/lib/session";

export async function POST(request: NextRequest) {
  // Andra sajter får inte kunna logga ut dig (CSRF).
  if (!isSameOriginPost(request)) return new Response("Förbjuden", { status: 403 });

  // Avsluta sessionen på servern: cookien slutar gälla direkt, även om den har kopierats.
  await endSession(env, request.cookies.get(SESSION_COOKIE)?.value);

  const response = NextResponse.redirect(new URL("/logga-in", request.url), 303);
  response.cookies.set(SESSION_COOKIE, "", { ...sessionCookieOptions(), maxAge: 0 });
  // Töm webbläsarens cache och lagring för kokboken (t.ex. cachade receptbilder).
  // Inte "cookies": det skulle logga ut från alla sajter på skyddas.se.
  response.headers.set("Clear-Site-Data", '"cache", "storage"');
  return response;
}
