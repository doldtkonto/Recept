import { describe, expect, it } from "vitest";
import { formatIssues, recipeSchema, slugify } from "../lib/recipe.ts";

const minimal = {
  title: "Pannkakor",
  ingredients: [{ quantity: 3, unit: "dl", name: "mjölk" }],
  steps: ["Vispa ihop."],
};

describe("slugify", () => {
  it("hanterar svenska tecken", () => {
    expect(slugify("Kladdkaka med grädde & bär")).toBe("kladdkaka-med-gradde-bar");
    expect(slugify("Ört-smör på ÅÄÖ")).toBe("ort-smor-pa-aao");
  });
  it("tar bort accenter och extra tecken", () => {
    expect(slugify("  Crème brûlée!! ")).toBe("creme-brulee");
  });
});

describe("recipeSchema", () => {
  it("fyller i standardvärden", () => {
    const r = recipeSchema.parse(minimal);
    expect(r).toMatchObject({ slug: "pannkakor", servings: 4, minutes: null, description: "", categories: [], difficulty: null });
  });

  it("trimmar text och gör tom enhet till null", () => {
    const r = recipeSchema.parse({ ...minimal, title: "  Pannkakor ", ingredients: [{ quantity: null, unit: " ", name: " salt " }] });
    expect(r.title).toBe("Pannkakor");
    expect(r.ingredients[0]).toEqual({ quantity: null, unit: null, name: "salt" });
  });

  it("tar bort dubbletter bland kategorier", () => {
    expect(recipeSchema.parse({ ...minimal, categories: ["Middag", "Middag", "Fisk"] }).categories).toEqual(["Middag", "Fisk"]);
  });

  it("använder egen slug om den anges", () => {
    expect(recipeSchema.parse({ ...minimal, slug: "Mormors Pannkakor" }).slug).toBe("mormors-pannkakor");
  });

  it("nekar för lång slug (bildnyckeln skulle annars bli ogiltig)", () => {
    const r = recipeSchema.safeParse({ ...minimal, slug: "a".repeat(121) });
    expect(r.success).toBe(false);
    expect(recipeSchema.safeParse({ ...minimal, slug: "a".repeat(120) }).success).toBe(true);
  });

  it("ger begripliga fel på svenska", () => {
    const res = recipeSchema.safeParse({ title: "", servings: 0, ingredients: [{ quantity: -1, name: "" }], steps: [] });
    expect(res.success).toBe(false);
    const msgs = formatIssues(res.error!);
    expect(msgs).toContain("title: Titel saknas");
    expect(msgs).toContain("ingredients › 0 › quantity: Mängd måste vara större än 0");
    expect(msgs).toContain("ingredients › 0 › name: Ingrediensens namn saknas");
    expect(msgs).toContain("steps: Receptet behöver minst ett steg");
    expect(msgs.some((m) => m.startsWith("servings:"))).toBe(true);
  });

  it("godtar bara Enkel, Medel eller Avancerad som svårighetsgrad", () => {
    expect(recipeSchema.parse({ ...minimal, difficulty: "Avancerad" }).difficulty).toBe("Avancerad");
    expect(recipeSchema.safeParse({ ...minimal, difficulty: "Svår" }).success).toBe(false);
  });

  it("kräver minst en ingrediens", () => {
    const res = recipeSchema.safeParse({ ...minimal, ingredients: [] });
    expect(res.success).toBe(false);
  });
});
