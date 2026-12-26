// Synkronisering mellan enheter: den riktiga SQL:en körs mot alla migrationer i SQLite.
// Varje "batch" körs som en transaktion, precis som i D1.
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { recipeSchema } from "../lib/recipe.ts";
import { buildRecipeWrites } from "../lib/recipe-write.ts";
import {
  guardedDeleteStatement,
  parseSeen,
  remainingStatement,
  setCheckedStatement,
  shoppingAdditionStatements,
  type SeenItem,
  type NewItem,
  type Statement,
} from "../lib/shopping.ts";

let db: DatabaseSync;
const batch = (stmts: Statement[]) => {
  db.exec("BEGIN");
  try {
    const out = stmts.map((s) => db.prepare(s.sql).all(...(s.params as never[])));
    db.exec("COMMIT");
    return out;
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
};
const add = (...items: NewItem[]) => batch(shoppingAdditionStatements(items));
const rows = () =>
  db.prepare("SELECT id, name, name_key, quantity, unit, checked FROM shopping_items ORDER BY id").all() as {
    id: number;
    name: string;
    name_key: string;
    quantity: number | null;
    unit: string | null;
    checked: number;
  }[];
const insert = (name: string, quantity: number | null, unit: string | null, checked = 0) =>
  Number(
    db
      .prepare("INSERT INTO shopping_items (name, name_key, quantity, unit, checked) VALUES (?, ?, ?, ?, ?)")
      .run(name, name.toLowerCase(), quantity, unit, checked).lastInsertRowid,
  );
const clear = (seen: SeenItem[], onlyChecked = false) => {
  const [, rem] = batch([guardedDeleteStatement(seen, onlyChecked), remainingStatement(seen)]);
  return (rem[0] as { n: number }).n;
};

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const f of readdirSync("migrations").sort()) db.exec(readFileSync(`migrations/${f}`, "utf8"));
});

describe("inköpslista: sammanslagning i databasen", () => {
  it("slår ihop samma vara och enhet", () => {
    insert("grädde", 2, "dl");
    add({ name: "Grädde", quantity: 3, unit: "dl" });
    expect(rows().map((r) => [r.name_key, r.quantity, r.unit])).toEqual([["grädde", 5, "dl"]]);
  });
  it("olika enheter blir separata rader", () => {
    insert("smör", 50, "g");
    add({ name: "smör", quantity: 2, unit: "msk" });
    expect(rows().map((r) => [r.quantity, r.unit])).toEqual([[50, "g"], [2, "msk"]]);
  });
  it("avbockade varor rörs inte", () => {
    insert("mjölk", 1, "l", 1);
    add({ name: "mjölk", quantity: 1, unit: "l" });
    expect(rows().map((r) => [r.quantity, r.checked])).toEqual([[1, 1], [1, 0]]);
  });
  it("varor utan mängd läggs inte till två gånger", () => {
    add({ name: "Salt och  peppar", quantity: null, unit: null });
    add({ name: "salt och peppar", quantity: null, unit: null });
    expect(rows()).toHaveLength(1);
    expect(rows()[0].name).toBe("Salt och peppar");
  });
  it("dubbletter inom samma tillägg slås ihop", () => {
    add({ name: "gul lök", quantity: 1, unit: "st" }, { name: "Gul lök", quantity: 2, unit: "st" });
    expect(rows().map((r) => [r.quantity, r.unit])).toEqual([[3, "st"]]);
  });
  it("enhet utan hänsyn till versaler, och utan enhet (NULL) matchar NULL", () => {
    insert("mjöl", 1, "dl");
    insert("ägg", 2, null);
    add({ name: "mjöl", quantity: 0.5, unit: "DL" }, { name: "ägg", quantity: 3, unit: null });
    expect(rows().map((r) => r.quantity)).toEqual([1.5, 5]);
  });
  it("tar bort flyttalsbrus", () => {
    add({ name: "socker", quantity: 0.1, unit: "dl" });
    add({ name: "socker", quantity: 0.2, unit: "dl" });
    expect(rows()[0].quantity).toBe(0.3);
  });
  it("lägger till i första ej avbockade raden när flera finns", () => {
    insert("grädde", 1, "dl");
    insert("grädde", 7, "dl");
    add({ name: "grädde", quantity: 1, unit: "dl" });
    expect(rows().map((r) => r.quantity)).toEqual([2, 7]);
  });
  it("ett helt recept med 60 ingredienser blir bara 3 satser (gratisplanen: max 50 per anrop)", () => {
    const items = Array.from({ length: 60 }, (_, i) => ({ name: `vara ${i}`, quantity: i + 1, unit: "g" }));
    expect(shoppingAdditionStatements(items)).toHaveLength(3);
    add(...items);
    add(...items);
    expect(rows()).toHaveLength(60);
    expect(rows().every((r, i) => r.quantity === 2 * (i + 1))).toBe(true);
  });
  it("många tillägg i följd från olika enheter tappar aldrig något", () => {
    insert("grädde", 1, "dl");
    // Varje batch är en egen transaktion; D1 kör dem en i taget, i valfri ordning.
    for (let i = 0; i < 24; i++) add({ name: "grädde", quantity: 1, unit: "dl" });
    expect(rows().map((r) => r.quantity)).toEqual([25]);
  });
});

describe("inköpslista: inaktuell skärm raderar aldrig andras data", () => {
  it("Töm listan tar bara bort de varor som visades", () => {
    const mjolk = insert("mjölk", 1, "l");
    const shown = [{ id: mjolk, quantity: 1 }];
    add({ name: "tvål", quantity: null, unit: null }); // från en annan enhet, aldrig visad
    expect(clear(shown)).toBe(0);
    expect(rows().map((r) => r.name)).toEqual(["tvål"]);
  });
  it("en visad vara som fått mer från en annan enhet behålls", () => {
    const gradde = insert("grädde", 2, "dl");
    const shown = [{ id: gradde, quantity: 2 }];
    add({ name: "grädde", quantity: 3, unit: "dl" });
    expect(clear(shown)).toBe(1);
    expect(rows().map((r) => r.quantity)).toEqual([5]);
  });
  it("Rensa avbockade tar inte bort en vara som avbockats om på en annan enhet", () => {
    const a = insert("ägg", 6, "st", 1);
    const b = insert("mjölk", 1, "l", 1);
    db.prepare("UPDATE shopping_items SET checked = 0 WHERE id = ?").run(b); // annan enhet
    expect(clear([{ id: a, quantity: 6 }, { id: b, quantity: 1 }], true)).toBe(1);
    expect(rows().map((r) => r.name)).toEqual(["mjölk"]);
  });
  it("att upprepa samma borttagning är ofarligt", () => {
    const a = insert("ägg", 6, "st");
    expect(clear([{ id: a, quantity: 6 }])).toBe(0);
    expect(clear([{ id: a, quantity: 6 }])).toBe(0);
    expect(rows()).toEqual([]);
  });
  it("heltal och decimaltal jämförs korrekt, liksom varor utan mängd", () => {
    const a = insert("smör", 2, "dl");
    const b = insert("salt", null, null);
    const c = insert("mjöl", 0.30000000000000004, "dl");
    expect(clear([{ id: a, quantity: 2 }, { id: b, quantity: null }, { id: c, quantity: 0.30000000000000004 }])).toBe(0);
  });
  it("Töm listan tar inte bort en vara som bockats av på en annan enhet (6ed940d5)", () => {
    const a = insert("ägg", 6, "st");
    const b = insert("mjölk", 1, "l");
    db.prepare("UPDATE shopping_items SET checked = 1 WHERE id = ?").run(b); // annan enhet
    expect(clear([{ id: a, quantity: 6, checked: false }, { id: b, quantity: 1, checked: false }])).toBe(1);
    expect(rows().map((r) => [r.name, r.checked])).toEqual([["mjölk", 1]]);
  });
  it("Ta bort en vara som bockats av på en annan enhet lämnas kvar (6ed940d5)", () => {
    const a = insert("ägg", 6, "st");
    db.prepare("UPDATE shopping_items SET checked = 1 WHERE id = ?").run(a);
    expect(clear([{ id: a, quantity: 6, checked: false }])).toBe(1);
    expect(clear([{ id: a, quantity: 6, checked: true }])).toBe(0);
  });
  it("inaktuell bock ger konflikt i stället för att godtas (6ed940d5)", () => {
    const a = insert("ägg", 6, "st");
    const toggle = (seen: SeenItem, checked: boolean) => {
      const st = setCheckedStatement(seen, checked);
      return Number(db.prepare(st.sql).run(...(st.params as never[])).changes);
    };
    db.prepare("UPDATE shopping_items SET checked = 1 WHERE id = ?").run(a); // annan enhet bockar av
    expect(toggle({ id: a, quantity: 6, checked: true }, false)).toBe(1); // visad som avbockad: ok
    // Här visas varan fortfarande som avbockad, men den har nu bockats på igen: konflikt.
    expect(toggle({ id: a, quantity: 6, checked: true }, false)).toBe(0);
    expect(toggle({ id: a, quantity: 7, checked: false }, true)).toBe(0); // annan mängd: konflikt
    expect(toggle({ id: a, quantity: 6, checked: false }, true)).toBe(1);
  });
  it("validerar det klienten skickar", () => {
    expect(parseSeen([{ id: 1, quantity: 2, checked: true }])).toEqual([{ id: 1, quantity: 2, checked: true }]);
    expect(parseSeen([{ id: 1, quantity: 2, checked: "ja" }])).toBeNull();
    expect(parseSeen([{ id: 1, quantity: 2 }])).toEqual([{ id: 1, quantity: 2 }]);
    expect(parseSeen([{ id: 1, quantity: null }])).toEqual([{ id: 1, quantity: null }]);
    expect(parseSeen([{ id: "1", quantity: 2 }])).toBeNull();
    expect(parseSeen([{ id: 1, quantity: Infinity }])).toBeNull();
    expect(parseSeen("x")).toBeNull();
    expect(parseSeen(Array(3000).fill({ id: 1, quantity: 1 }))).toBeNull();
  });
});

describe("recept: versionskontroll", () => {
  const recipe = recipeSchema.parse({
    title: "Pannkakor",
    servings: 4,
    categories: ["Vardag"],
    ingredients: [{ quantity: 3, unit: "dl", name: "mjöl" }],
    steps: ["Vispa.", "Stek."],
  });
  const version = (id: number) => (db.prepare("SELECT updated_at FROM recipes WHERE id = ?").get(id) as { updated_at: string }).updated_at;
  const setup = () => {
    batch(buildRecipeWrites(recipe, { mode: "create", slug: "pannkakor" }, null));
    return (db.prepare("SELECT id FROM recipes").get() as { id: number }).id;
  };

  it("sparar när versionen stämmer och ger en ny version med millisekunder", () => {
    const id = setup();
    const v0 = version(id);
    batch(buildRecipeWrites({ ...recipe, title: "Tunna pannkakor" }, { mode: "update", id, expectedVersion: v0 }, null));
    expect((db.prepare("SELECT title FROM recipes").get() as { title: string }).title).toBe("Tunna pannkakor");
    expect(version(id)).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d\.\d{3}$/);
  });

  it("ett äldre formulär skriver aldrig över en nyare ändring – inget alls ändras", () => {
    const id = setup();
    const v0 = version(id);
    // Datorn sparar först (ny titel, ny ingrediens).
    batch(
      buildRecipeWrites(
        { ...recipe, title: "Från datorn", ingredients: [...recipe.ingredients, { quantity: 1, unit: "krm", name: "salt" }] },
        { mode: "update", id, expectedVersion: v0 },
        null,
      ),
    );
    const before = JSON.stringify(db.prepare("SELECT * FROM ingredients ORDER BY id").all());
    // Mobilen sparar sitt formulär från v0.
    expect(() =>
      batch(buildRecipeWrites({ ...recipe, title: "Från mobilen", categories: [] }, { mode: "update", id, expectedVersion: v0 }, null)),
    ).toThrow(/malformed JSON/);
    expect((db.prepare("SELECT title FROM recipes").get() as { title: string }).title).toBe("Från datorn");
    expect(JSON.stringify(db.prepare("SELECT * FROM ingredients ORDER BY id").all())).toBe(before);
    expect(db.prepare("SELECT COUNT(*) n FROM recipe_categories").get()).toEqual({ n: 1 });
  });

  it("ett borttaget recept kan inte sparas tillbaka av ett gammalt formulär", () => {
    const id = setup();
    const v0 = version(id);
    db.prepare("DELETE FROM recipes WHERE id = ?").run(id);
    expect(() => batch(buildRecipeWrites(recipe, { mode: "update", id, expectedVersion: v0 }, null))).toThrow();
    expect(db.prepare("SELECT COUNT(*) n FROM ingredients").get()).toEqual({ n: 0 });
  });
});
