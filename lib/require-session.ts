// Inloggningskontroll INUTI serverfunktioner och route handlers (försvar på djupet).
//
// proxy.ts kräver inloggning för alla sidor, men en serverfunktion kan i Next.js/vinext anropas
// via vilken sökväg som helst – även öppna sökvägar som /logga-in. Skyddet får därför aldrig
// hänga på proxy.ts eller på hur ramverket vidarebefordrar anrop. Varje exporterad funktion i
// en "use server"-fil MÅSTE börja med `await requireSession()` (kontrolleras av
// tests/server-actions-auth.test.ts, som misslyckas om någon funktion saknar kontrollen).
import { env } from "cloudflare:workers";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE } from "./auth";
import { validSession } from "./session";

/** Avbryter serverfunktionen och skickar webbläsaren till inloggningen om sessionen inte gäller. */
export async function requireSession(): Promise<void> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!(await validSession(env, token))) redirect("/logga-in");
}

/** För route handlers: gäller sessionen i denna förfrågan? */
export async function hasSession(request: Request): Promise<boolean> {
  const cookie = request.headers.get("cookie") ?? "";
  const token = cookie
    .split(";")
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`))
    ?.slice(SESSION_COOKIE.length + 1);
  return (await validSession(env, token)) !== null;
}
