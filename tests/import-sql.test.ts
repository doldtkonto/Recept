// Kör den riktiga migreringen + genererad import-SQL i SQLite (samma motor som D1).
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { buildImportSql, sqlValue } from "../lib/import-sql.ts";
import { recipeSchema } from "../lib/recipe.ts";

let db: DatabaseSync;

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;"); // D1 har foreign keys påslaget
  for (const f of readdirSync("migrations").sort()) db.exec(readFileSync(`migrations/${f}`, "utf8"));
});

const lasagne = recipeSchema.parse({
  title: "Lasagne",
  servings: 4,
  categories: ["Middag", "Pasta"],
  ingredients: [
    { quantity: 500, unit: "g", name: "färs" },
    { quantity: null, unit: null, name: "salt" },
  ],
  steps: ["Bryn färsen.", "Gratinera."],
});

const count = (table: string) => (db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

describe("buildImportSql", () => {
  it("importerar recept med ingredienser, steg och kategorier", () => {
    db.exec(buildImportSql([lasagne]));
    expect(count("recipes")).toBe(1);
    expect(count("ingredients")).toBe(2);
    expect(count("steps")).toBe(2);
    expect(count("categories")).toBe(2);
    expect(count("recipe_categories")).toBe(2);
    const ings = db.prepare("SELECT quantity, unit, name FROM ingredients ORDER BY position").all();
    expect(ings).toEqual([
      { quantity: 500, unit: "g", name: "färs" },
      { quantity: null, unit: null, name: "salt" },
    ]);
  });

  it("dubbel import ger ett recept, inte två", () => {
    db.exec(buildImportSql([lasagne]));
    db.exec(buildImportSql([lasagne]));
    expect(count("recipes")).toBe(1);
    expect(count("ingredients")).toBe(2);
    expect(count("steps")).toBe(2);
    expect(count("recipe_categories")).toBe(2);
  });

  it("uppdaterar ändrat recept och ersätter ingredienser", () => {
    db.exec(buildImportSql([lasagne]));
    const changed = recipeSchema.parse({ ...lasagne, servings: 6, categories: ["Middag"], ingredients: [{ quantity: 1, unit: "kg", name: "färs" }] });
    db.exec(buildImportSql([changed]));
    expect(db.prepare("SELECT servings FROM recipes").get()).toEqual({ servings: 6 });
    expect(count("ingredients")).toBe(1);
    expect(count("recipe_categories")).toBe(1);
  });

  it("behåller favoritmarkering och bild vid ny import utan bild", () => {
    db.exec(buildImportSql([{ ...lasagne, imageKey: "recipes/lasagne-abc.png" }]));
    db.exec("UPDATE recipes SET is_favorite = 1");
    db.exec(buildImportSql([lasagne]));
    expect(db.prepare("SELECT is_favorite, image_key FROM recipes").get()).toEqual({ is_favorite: 1, image_key: "recipes/lasagne-abc.png" });
  });

  it("sparar svårighetsgrad och anteckningar", () => {
    db.exec(buildImportSql([recipeSchema.parse({ ...lasagne, difficulty: "Medel", notes: "Mer vitlök!" })]));
    expect(db.prepare("SELECT difficulty, notes FROM recipes").get()).toEqual({ difficulty: "Medel", notes: "Mer vitlök!" });
  });

  it("behåller egna anteckningar om importen saknar anteckningar", () => {
    db.exec(buildImportSql([lasagne]));
    db.exec("UPDATE recipes SET notes = 'Skrivet i appen'");
    db.exec(buildImportSql([lasagne]));
    expect(db.prepare("SELECT notes FROM recipes").get()).toEqual({ notes: "Skrivet i appen" });
    db.exec(buildImportSql([recipeSchema.parse({ ...lasagne, notes: "Från importen" })]));
    expect(db.prepare("SELECT notes FROM recipes").get()).toEqual({ notes: "Från importen" });
  });

  it("databasen avvisar okänd svårighetsgrad", () => {
    db.exec(buildImportSql([lasagne]));
    expect(() => db.exec("UPDATE recipes SET difficulty = 'Svår'")).toThrow(/CHECK/);
  });

  it("delar kategorier mellan recept", () => {
    const soppa = recipeSchema.parse({ ...lasagne, slug: undefined, title: "Soppa", categories: ["middag"] });
    db.exec(buildImportSql([lasagne, soppa]));
    expect(count("categories")).toBe(2); // "middag" matchar befintliga "Middag"
    expect(count("recipe_categories")).toBe(3);
  });

  it("klarar apostrofer och SQL-tecken i text", () => {
    const tricky = recipeSchema.parse({ ...lasagne, slug: undefined, title: "Mormor's '); DROP TABLE recipes; --", steps: ["Det är 'bra'."] });
    db.exec(buildImportSql([tricky]));
    expect(db.prepare("SELECT title FROM recipes").get()).toEqual({ title: "Mormor's '); DROP TABLE recipes; --" });
    expect(db.prepare("SELECT text FROM steps").get()).toEqual({ text: "Det är 'bra'." });
  });

  it("borttaget recept tar med sig sina rader", () => {
    db.exec(buildImportSql([lasagne]));
    db.exec("DELETE FROM recipes");
    expect(count("ingredients") + count("steps") + count("recipe_categories")).toBe(0);
    expect(count("categories")).toBe(2); // kategorierna finns kvar
  });
});

describe("sqlValue", () => {
  it("formaterar värden", () => {
    expect(sqlValue(null)).toBe("NULL");
    expect(sqlValue(true)).toBe("1");
    expect(sqlValue(1.5)).toBe("1.5");
    expect(sqlValue("it's")).toBe("'it''s'");
    expect(() => sqlValue(NaN)).toThrow();
  });
});
