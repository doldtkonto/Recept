// Bockarna i lagningsläget sparas bara i webbläsarens sessionStorage (försvinner när fliken
// stängs) – aldrig i databasen. En signatur av receptet gör att gamla bockar inte hamnar på
// fel rader om receptet har ändrats sedan dess.

export type CookingProgress = { ingredients: number[]; steps: number[] };

export const EMPTY_PROGRESS: CookingProgress = { ingredients: [], steps: [] };

export const progressKey = (slug: string) => `lagningslage:${slug}`;

/** Ändras när ingredienserna eller stegen ändras. */
export function recipeSignature(ingredientIds: number[], steps: string[]): string {
  let hash = 0;
  for (const ch of steps.join("\u0000")) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
  return `${ingredientIds.join(",")}|${steps.length}|${hash}`;
}

export function serializeProgress(progress: CookingProgress, signature: string): string {
  return JSON.stringify({ v: 1, sig: signature, ...progress });
}

/** Läser sparade bockar; allt som inte stämmer (fel format, annat recept) ger tomt resultat. */
export function parseProgress(raw: string | null, signature: string): CookingProgress {
  if (!raw) return EMPTY_PROGRESS;
  try {
    const data = JSON.parse(raw) as { v?: unknown; sig?: unknown; ingredients?: unknown; steps?: unknown };
    if (data?.v !== 1 || data.sig !== signature) return EMPTY_PROGRESS;
    const ints = (v: unknown) => (Array.isArray(v) ? v.filter((n): n is number => Number.isSafeInteger(n)) : []);
    return { ingredients: ints(data.ingredients), steps: ints(data.steps) };
  } catch {
    return EMPTY_PROGRESS;
  }
}
