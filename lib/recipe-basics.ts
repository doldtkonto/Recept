// Små delar av receptformatet utan beroenden, så att de kan användas i webbläsaren
// utan att valideringsbiblioteket (zod) följer med.

export const DIFFICULTIES = ["Enkel", "Medel", "Avancerad"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/** Vanliga enheter (förslag i formuläret och igenkänning i inköpslistan). */
export const UNITS = ["g", "hg", "kg", "ml", "cl", "dl", "l", "krm", "tsk", "msk", "st", "klyftor", "klyfta", "knippe", "burk", "burkar", "paket", "förp", "flaska", "flaskor", "påse", "nypa", "skivor", "skiva"];

/** Gör en URL-vänlig slug av en titel: "Kladdkaka med grädde" → "kladdkaka-med-gradde". */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[åä]/g, "a")
    .replace(/ö/g, "o")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // övriga accenter: é → e
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}
