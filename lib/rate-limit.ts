// Anropsbegränsning med Cloudflares Rate Limiting-bindning (wrangler.jsonc → "ratelimits").
// Räknas i minnet hos Cloudflare – ingen databasskrivning – så ett flöde av anrop kan inte
// tömma D1-kvoten. Gränserna är per nyckel (t.ex. IP-adress) och ungefärliga per Cloudflare-plats.
//
// Detta är ett KOMPLEMENT: den exakta gränsen för misslyckade inloggningar finns i D1
// (lib/login-limit.ts) och gäller alltid. Saknas bindningen, eller svarar den inte, släpps
// anropet därför igenom hit – den exakta kontrollen görs ändå efteråt.

export type Limiter = { limit(options: { key: string }): Promise<{ success: boolean }> };

export async function rateLimited(limiter: Limiter | undefined, key: string): Promise<boolean> {
  if (!limiter) return false;
  try {
    const { success } = await limiter.limit({ key });
    return !success;
  } catch {
    return false;
  }
}
