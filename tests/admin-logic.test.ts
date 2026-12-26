import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { parseQuantity, quantityToInput } from "../lib/parse-quantity.ts";
import { formatQuantity, scaleQuantity } from "../lib/quantity.ts";
import { recipeSchema } from "../lib/recipe.ts";
import { CREATE_CATEGORY_SQL, buildRecipeWrites, uniqueSlug, type Statement } from "../lib/recipe-write.ts";

describe("parseQuantity", () => {
  const ok = (s: string) => (parseQuantity(s) as { value: number | null }).value;
  it("heltal och decimaler med komma eller punkt", () => {
    expect(ok("2")).toBe(2);
    expect(ok("1,5")).toBe(1.5);
    expect(ok("1.5")).toBe(1.5);
    expect(ok(",5")).toBe(0.5);
    expect(ok(" 0,75 ")).toBe(0.75);
  });
  it("bråk och blandade tal", () => {
    expect(ok("1/2")).toBe(0.5);
    expect(ok("1 1/2")).toBe(1.5);
    expect(ok("1/3")).toBe(0.3333333333);
    expect(ok("½")).toBe(0.5);
    expect(ok("1½")).toBe(1.5);
    expect(ok("2 ¾")).toBe(2.75);
  });
  it("tomt betyder ingen mängd", () => {
    expect(ok("")).toBeNull();
    expect(ok("   ")).toBeNull();
  });
  it("ger begripliga fel", () => {
    expect(parseQuantity("två")).toEqual({ error: "Skriv mängden som t.ex. 2, 1,5 eller 1/2" });
    expect(parseQuantity("0")).toEqual({ error: "Mängden måste vara större än 0" });
    expect(parseQuantity("1/0")).toEqual({ error: "Mängden måste vara större än 0" });
    expect(parseQuantity("-2")).toHaveProperty("error");
  });
  it("sparad mängd visas i formuläret utan precisionsförlust", () => {
    for (const v of [2, 0.75, 1.5, 0.3333333333, 1.6666666667, 0.004, 333.3333333]) {
      expect(ok(quantityToInput(v))).toBeCloseTo(v, 9);
    }
    expect(quantityToInput(0.75)).toBe("0,75");
    expect(quantityToInput(0.3333333333)).toBe("⅓");
    expect(quantityToInput(null)).toBe("");
  });
  it("inmatat bråk skalas och visas korrekt", () => {
    const third = ok("1/3")!;
    expect(formatQuantity(third, "dl")).toBe("⅓");
    expect(formatQuantity(scaleQuantity(third, 2, 4), "dl")).toBe("⅔");
    expect(formatQuantity(scaleQuantity(third, 2, 6), "dl")).toBe("1");
  });
});

describe("uniqueSlug", () => {
  it("lägger till löpnummer vid krock", () => {
    expect(uniqueSlug("lasagne", new Set())).toBe("lasagne");
    expect(uniqueSlug("lasagne", new Set(["lasagne"]))).toBe("lasagne-2");
    expect(uniqueSlug("lasagne", new Set(["lasagne", "lasagne-2"]))).toBe("lasagne-3");
  });
});

describe("buildRecipeWrites", () => {
  let db: DatabaseSync;
  const run = (stmts: Statement[]) => {
    db.exec("BEGIN");
    try {
      for (const s of stmts) db.prepare(s.sql).run(...s.params);
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };
  const count = (t: string) => (db.prepare(`SELECT COUNT(*) n FROM ${t}`).get() as { n: number }).n;

  beforeEach(() => {
    db = new DatabaseSync(":memory:");
    db.exec("PRAGMA foreign_keys = ON");
    for (const f of readdirSync("migrations").sort()) db.exec(readFileSync(`migrations/${f}`, "utf8"));
  });

  const recipe = recipeSchema.parse({
    title: "Kanelbullar",
    servings: 30,
    minutes: 120,
    difficulty: "Medel",
    categories: ["Bakning", "Fika"],
    ingredients: [
      { quantity: 0.3333333333, unit: "dl", name: "socker" },
      { quantity: 50, unit: "g", name: "jäst" },
      { quantity: null, unit: null, name: "pärlsocker" },
    ],
    steps: ["Gör degen.", "Baka ut."],
  });

  it("skapar recept med exakta mängder, steg och kategorier", () => {
    run(buildRecipeWrites(recipe, { mode: "create", slug: "kanelbullar" }, "recipes/kanelbullar-abc.webp"));
    expect(db.prepare("SELECT slug, title, servings, minutes, difficulty, image_key FROM recipes").get()).toEqual({
      slug: "kanelbullar",
      title: "Kanelbullar",
      servings: 30,
      minutes: 120,
      difficulty: "Medel",
      image_key: "recipes/kanelbullar-abc.webp",
    });
    expect(db.prepare("SELECT quantity, unit, name FROM ingredients ORDER BY position").all()).toEqual([
      { quantity: 0.3333333333, unit: "dl", name: "socker" },
      { quantity: 50, unit: "g", name: "jäst" },
      { quantity: null, unit: null, name: "pärlsocker" },
    ]);
    expect(count("steps")).toBe(2);
    expect(count("recipe_categories")).toBe(2);
  });

  it("två sparningar inom samma millisekund får olika versioner (f0d76bd4)", () => {
    run(buildRecipeWrites(recipe, { mode: "create", slug: "kanelbullar" }, null));
    const id = (db.prepare("SELECT id FROM recipes").get() as { id: number }).id;
    // En version i framtiden motsvarar att föregående sparning skedde "nu" (samma ms) eller att klockan gått bakåt.
    const future = "2999-01-01 00:00:00.999";
    db.prepare("UPDATE recipes SET updated_at = ? WHERE id = ?").run(future, id);
    run(buildRecipeWrites(recipe, { mode: "update", id, expectedVersion: future }, null));
    const v2 = (db.prepare("SELECT updated_at FROM recipes").get() as { updated_at: string }).updated_at;
    expect(v2).toBe("2999-01-01 00:00:01.000");
    // Den gamla versionen stämmer inte längre: en inaktuell sparning avvisas.
    expect(() => run(buildRecipeWrites(recipe, { mode: "update", id, expectedVersion: future }, null))).toThrow();
    // Med en vanlig, äldre version blir den nya versionen "nu".
    db.prepare("UPDATE recipes SET updated_at = '2000-01-01 00:00:00.000' WHERE id = ?").run(id);
    run(buildRecipeWrites(recipe, { mode: "update", id, expectedVersion: "2000-01-01 00:00:00.000" }, null));
    const v3 = (db.prepare("SELECT updated_at FROM recipes").get() as { updated_at: string }).updated_at;
    expect(v3 > "2026-01-01").toBe(true);
    expect(v3 < "2999-01-01").toBe(true);
  });

  it("samtidiga tillägg av samma kategori krockar inte (425d4c5c)", () => {
    const add = (name: string, slug: string) => Number(db.prepare(CREATE_CATEGORY_SQL).run(name, slug).changes);
    expect(add("Fika", "fika")).toBe(1);
    expect(add("Fika", "fika")).toBe(0); // det andra tillägget: inget fel, bara "finns redan"
    expect(count("categories")).toBe(1);
  });

  it("uppdaterar och ersätter ingredienser, steg och kategorier", () => {
    run(buildRecipeWrites(recipe, { mode: "create", slug: "kanelbullar" }, null));
    const id = (db.prepare("SELECT id FROM recipes").get() as { id: number }).id;
    const changed = recipeSchema.parse({ ...recipe, slug: undefined, title: "Kardemummabullar", difficulty: null, categories: ["Fika"], ingredients: [{ quantity: 2, unit: "tsk", name: "kardemumma" }], steps: ["Allt på en gång."] });
    run(buildRecipeWrites(changed, { mode: "update", id }, "recipes/ny.webp"));
    expect(db.prepare("SELECT slug, title, difficulty, image_key FROM recipes").get()).toEqual({ slug: "kanelbullar", title: "Kardemummabullar", difficulty: null, image_key: "recipes/ny.webp" });
    expect(count("ingredients")).toBe(1);
    expect(count("steps")).toBe(1);
    expect(db.prepare("SELECT c.name FROM recipe_categories rc JOIN categories c ON c.id = rc.category_id").all()).toEqual([{ name: "Fika" }]);
  });

  it("fel mitt i sparandet lämnar databasen orörd", () => {
    run(buildRecipeWrites(recipe, { mode: "create", slug: "kanelbullar" }, null));
    expect(() => run(buildRecipeWrites(recipe, { mode: "create", slug: "kanelbullar" }, null))).toThrow(/UNIQUE/);
    expect(count("recipes")).toBe(1);
    expect(count("ingredients")).toBe(3);
  });

  it("text med citattecken och SQL sparas ordagrant", () => {
    const tricky = recipeSchema.parse({ ...recipe, slug: undefined, title: "Mormors \"bästa\" '); DROP TABLE recipes; --" });
    run(buildRecipeWrites(tricky, { mode: "create", slug: "x" }, null));
    expect((db.prepare("SELECT title FROM recipes").get() as { title: string }).title).toBe("Mormors \"bästa\" '); DROP TABLE recipes; --");
  });
});
