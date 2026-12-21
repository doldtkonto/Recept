// Delat receptformat: används av både admin-formuläret och importskriptet,
// så att recept blir likadana oavsett hur de kommer in.
import { z } from "zod";

/** Gör en URL-vänlig slug av en titel: "Kladdkaka med grädde" → "kladdkaka-med-gradde". */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[åä]/g, "a")
    .replace(/ö/g, "o")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // övriga accenter: é → e
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const trimmedText = (field: string, max: number) =>
  z
    .string({ error: `${field} måste vara text` })
    .trim()
    .min(1, `${field} saknas`)
    .max(max, `${field} är för lång (max ${max} tecken)`);

export const ingredientSchema = z.object({
  quantity: z.number({ error: "Mängd måste vara ett tal" }).positive("Mängd måste vara större än 0").nullable().default(null),
  unit: z
    .string()
    .trim()
    .max(20, "Enheten är för lång")
    .nullable()
    .default(null)
    .transform((u) => (u ? u : null)),
  name: trimmedText("Ingrediensens namn", 120),
});

export const DIFFICULTIES = ["Enkel", "Medel", "Avancerad"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const recipeSchema = z
  .object({
    title: trimmedText("Titel", 120),
    slug: z.string().trim().optional(),
    description: z.string().trim().max(2000, "Beskrivningen är för lång").default(""),
    servings: z.number({ error: "Portioner måste vara ett heltal" }).int("Portioner måste vara ett heltal").min(1).max(100).default(4),
    difficulty: z.enum(DIFFICULTIES, { error: "Svårighetsgrad måste vara Enkel, Medel eller Avancerad" }).nullable().default(null),
    notes: z.string().trim().max(5000, "Anteckningarna är för långa (max 5000 tecken)").default(""),
    minutes: z.number({ error: "Tid måste vara ett heltal" }).int("Tid måste vara ett heltal").min(0).max(10000).nullable().default(null),
    categories: z.array(trimmedText("Kategori", 40)).max(10).default([]),
    favorite: z.boolean().default(false),
    /** Endast import: sökväg till en bildfil, relativt JSON-filen. */
    image: z.string().trim().min(1).optional(),
    ingredients: z.array(ingredientSchema).min(1, "Receptet behöver minst en ingrediens"),
    steps: z.array(trimmedText("Steg", 2000)).min(1, "Receptet behöver minst ett steg"),
  })
  .transform((r) => {
    const slug = slugify(r.slug || r.title);
    return { ...r, slug, categories: [...new Set(r.categories)] };
  })
  .refine((r) => r.slug.length > 0, { message: "Titeln måste innehålla bokstäver eller siffror", path: ["title"] });

export type RecipeInput = z.input<typeof recipeSchema>;
export type Recipe = z.output<typeof recipeSchema>;

/** Läsbara felmeddelanden, t.ex. "recept 2 (Lasagne) › ingredienser 3 › namn: Ingrediensens namn saknas". */
export function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((i) => (i.path.length ? `${i.path.join(" › ")}: ${i.message}` : i.message));
}
