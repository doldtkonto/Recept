// Körs före varje förfrågan (utom statiska filer):
//  1. Sätter en strikt Content-Security-Policy med ny nonce (endast i produktionsbygget).
//  2. Kräver inloggning för allt utom inloggningssidan och in-/utloggning.
import { env } from "cloudflare:workers";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/auth";
import { contentSecurityPolicy, createNonce } from "@/lib/security-headers";

const PUBLIC_PATHS = ["/logga-in", "/api/auth/login", "/api/auth/logout"];

export async function proxy(request: NextRequest) {
  // Vites utvecklingsserver behöver inbäddade skript utan nonce – strikt CSP bara i produktion.
  // Bilder (/bilder/…) har en egen, ännu striktare policy (next.config.ts).
  const isImage = request.nextUrl.pathname.startsWith("/bilder/");
  const csp = import.meta.env.DEV || isImage ? null : contentSecurityPolicy(createNonce(), request.nextUrl.protocol === "https:");
  const withCsp = <T extends Response>(response: T): T => {
    if (csp) response.headers.set("Content-Security-Policy", csp);
    return response;
  };
  const next = () => {
    if (!csp) return NextResponse.next();
    // CSP:n skickas även med i förfrågan så att vinext lägger noncen på sina inbäddade skript.
    const headers = new Headers(request.headers);
    headers.set("content-security-policy", csp);
    return withCsp(NextResponse.next({ request: { headers } }));
  };

  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PATHS.includes(pathname)) return next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (env.SESSION_SECRET && (await verifySessionToken(token, env.SESSION_SECRET))) return next();

  if (pathname.startsWith("/api/")) {
    return withCsp(Response.json({ error: "Inte inloggad" }, { status: 401, headers: { "Cache-Control": "no-store" } }));
  }
  const login = new URL("/logga-in", request.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  const redirect = NextResponse.redirect(login);
  redirect.headers.set("Cache-Control", "no-store");
  return withCsp(redirect);
}

export const config = {
  // Allt utom statiska filer (som levereras direkt av Cloudflare).
  matcher: ["/((?!_next/static/).*)"],
};
