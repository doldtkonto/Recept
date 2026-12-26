// Startsidans utvalda recept: "dagens recept", som byts vid midnatt svensk tid.
// Väljs bara ur data som redan hämtats – ingen egen databasfråga och inget fält i databasen.

const swedishDate = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm", year: "numeric", month: "2-digit", day: "2-digit" });

/** Kalenderdagen i Sverige (Europe/Stockholm) som ett löpande dagnummer. */
export function swedishDayNumber(now: Date): number {
  const [y, m, d] = swedishDate.format(now).split("-").map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000);
}

/**
 * Dagens recept bland recepten med bild. Samma svenska datum ger alltid samma recept, oavsett
 * i vilken ordning recepten kommer. null om inget recept har bild.
 */
export function pickFeatured<T extends { slug: string; imageKey: string | null }>(recipes: readonly T[], now: Date): T | null {
  const withImage = recipes.filter((r) => r.imageKey).sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  if (!withImage.length) return null;
  const day = swedishDayNumber(now);
  return withImage[((day % withImage.length) + withImage.length) % withImage.length];
}
