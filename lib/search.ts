// Sökning och filtrering av receptlistan. Görs i koden i stället för med SQL LIKE,
// eftersom SQLite bara hanterar versaler/gemener för a–z (inte å, ä, ö).

export type RecipeSummary = {
  slug: string;
  title: string;
  description: string;
  minutes: number | null;
  imageKey: string | null;
  isFavorite: boolean;
  categories: { name: string; slug: string }[];
  /** Ingrediensnamn, för sökning. */
  ingredientNames: string[];
};

const normalize = (s: string) => s.toLocaleLowerCase("sv").normalize("NFC").trim();

/** Alla ord i sökningen måste finnas i titel, beskrivning, kategori eller ingredienser. */
export function filterRecipes(recipes: RecipeSummary[], query: string | undefined, categorySlug: string | undefined): RecipeSummary[] {
  const words = normalize(query ?? "").split(/\s+/).filter(Boolean);
  return recipes.filter((r) => {
    if (categorySlug && !r.categories.some((c) => c.slug === categorySlug)) return false;
    if (!words.length) return true;
    const haystack = normalize([r.title, r.description, ...r.categories.map((c) => c.name), ...r.ingredientNames].join(" "));
    return words.every((w) => haystack.includes(w));
  });
}

export function sortByTitle(recipes: RecipeSummary[]): RecipeSummary[] {
  return [...recipes].sort((a, b) => a.title.localeCompare(b.title, "sv"));
}
