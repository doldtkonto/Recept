// Skyddar hela sajten: utan giltig sessionscookie skickas man till /logga-in.
import { env } from "cloudflare:workers";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";

export async function proxy(request: NextRequest) {
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (env.SESSION_SECRET && (await verifySessionToken(token, env.SESSION_SECRET))) {
    return NextResponse.next();
  }

  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return Response.json({ error: "Inte inloggad" }, { status: 401 });
  }
  const login = new URL("/logga-in", request.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  return NextResponse.redirect(login);
}

export const config = {
  // Allt utom inloggningssidan, in-/utloggning och statiska filer.
  matcher: ["/((?!logga-in|api/auth/|_next/static/|favicon\\.ico).*)"],
};
