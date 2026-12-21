import { env } from "cloudflare:workers";
import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  createSessionToken,
  safeNextPath,
  sessionCookieOptions,
  verifyPassword,
} from "@/lib/auth";

export async function POST(request: Request) {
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
  if (!password || !(await verifyPassword(password, env.PASSWORD_HASH))) return back("fel-losenord");

  const response = NextResponse.redirect(new URL(next, request.url), 303);
  response.cookies.set(SESSION_COOKIE, await createSessionToken(env.SESSION_SECRET), sessionCookieOptions(request.url));
  return response;
}
