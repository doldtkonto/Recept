// Körs före varje förfrågan (utom statiska filer):
//  1. Sätter en strikt Content-Security-Policy med ny nonce (endast i produktionsbygget).
//  2. Kräver inloggning för allt utom inloggningssidan och in-/utloggning.
// Obs: detta är det YTTRE skyddet. Serverfunktioner och route handlers kontrollerar dessutom
// sessionen själva (lib/require-session.ts), så att de aldrig kan anropas utan inloggning även
// om de nås via en öppen sökväg (t.ex. POST /logga-in med ett serverfunktions-id).
import { env } from "cloudflare:workers";
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE } from "@/lib/auth";
import { rateLimited } from "@/lib/rate-limit";
import { contentSecurityPolicy, createNonce } from "@/lib/security-headers";
import { validSession } from "@/lib/session";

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

  // Flöden från en enskild källa stoppas innan någon databasfråga görs.
  const ip = request.headers.get("cf-connecting-ip");
  if (ip && (await rateLimited(env.REQUEST_RATE_LIMITER, `req:${ip}`))) {
    return withCsp(new Response("För många förfrågningar. Vänta en minut.", { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } }));
  }

  const { pathname, search } = request.nextUrl;
  if (PUBLIC_PATHS.includes(pathname)) return next();

  // Signatur, utgångstid, bindning till lösenordet och att sessionen inte avslutats (lib/session.ts).
  if (await validSession(env, request.cookies.get(SESSION_COOKIE)?.value)) return next();

  // Serverfunktion utan giltig session (t.ex. utgången efter 2 timmar, eller utloggad på en annan
  // flik): funktionen körs inte. Svaret använder ramverkets egen omdirigeringsrubrik, så att
  // webbläsaren går till inloggningen i stället för att visa ett missvisande nätverksfel.
  if (request.method === "POST" && (request.headers.has("x-rsc-action") || request.headers.has("next-action"))) {
    return withCsp(
      new Response(null, { status: 200, headers: { "x-action-redirect": "/logga-in", "x-action-redirect-type": "replace", "Cache-Control": "no-store" } }),
    );
  }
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
