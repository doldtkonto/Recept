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

  it("ny version med millisekunder vid uppdatering (som admin-formuläret)", () => {
    db.exec(buildImportSql([lasagne]));
    db.exec(buildImportSql([recipeSchema.parse({ ...lasagne, servings: 6 })]));
    const { updated_at } = db.prepare("SELECT updated_at FROM recipes").get() as { updated_at: string };
    expect(updated_at).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$/);
  });

  it("importen avbryts helt om receptet ändrats i admin sedan det lästes (333836c0)", () => {
    db.exec(buildImportSql([lasagne]));
    const read = (db.prepare("SELECT updated_at FROM recipes").get() as { updated_at: string }).updated_at;
    // Admin sparar receptet efter att importen läst versionen.
    db.prepare("UPDATE recipes SET title = 'Från admin', updated_at = '2999-01-01 00:00:00.000'").run();
    const importAll = (sql: string) => {
      db.exec("BEGIN"); // wrangler kör hela filen som en transaktion
      try {
        db.exec(sql);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    };
    const other = recipeSchema.parse({ ...lasagne, title: "Annat", slug: "annat" });
    expect(() => importAll(buildImportSql([{ ...other, expectedVersion: null }, { ...lasagne, servings: 9, expectedVersion: read }]))).toThrow(/malformed JSON/);
    expect(db.prepare("SELECT title FROM recipes").all()).toEqual([{ title: "Från admin" }]); // inget skrevs över
    expect(count("recipes")).toBe(1); // inte heller det nya receptet
    // Ett recept som skapats i admin efter läsningen (förväntat: fanns inte) skrivs inte heller över.
    expect(() => importAll(buildImportSql([{ ...lasagne, expectedVersion: null }]))).toThrow(/malformed JSON/);
    // Med aktuell version går importen igenom.
    importAll(buildImportSql([{ ...lasagne, servings: 9, expectedVersion: "2999-01-01 00:00:00.000" }]));
    expect(db.prepare("SELECT title, servings, updated_at FROM recipes").get()).toEqual({ title: "Lasagne", servings: 9, updated_at: "2999-01-01 00:00:00.001" });
  });

  it("behåller bild vid ny import utan bild", () => {
    db.exec(buildImportSql([{ ...lasagne, imageKey: "recipes/lasagne-abc.png" }]));
    db.exec(buildImportSql([lasagne]));
    expect(db.prepare("SELECT image_key FROM recipes").get()).toEqual({ image_key: "recipes/lasagne-abc.png" });
  });

  it("sparar svårighetsgrad", () => {
    db.exec(buildImportSql([recipeSchema.parse({ ...lasagne, difficulty: "Medel" })]));
    expect(db.prepare("SELECT difficulty FROM recipes").get()).toEqual({ difficulty: "Medel" });
  });

  it("schemat saknar favoriter och anteckningar", () => {
    const columns = (db.prepare("PRAGMA table_info(recipes)").all() as { name: string }[]).map((c) => c.name);
    expect(columns).toContain("difficulty");
    expect(columns).not.toContain("is_favorite");
    expect(columns).not.toContain("notes");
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
