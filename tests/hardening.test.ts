// Säkerhetshärdningar från revisionen 2026-12-21 (se README, avsnittet Säkerhet).
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { isImageKey, imageKeyFor, checkImage } from "../lib/image.ts";
import { LOGIN_GLOBAL_MAX_FAILURES, LOGIN_MAX_FAILURES, reserveLoginAttempt } from "../lib/login-limit.ts";
import { MAX_ITEM_LENGTH, parseShoppingInput } from "../lib/parse-item.ts";
import { rateLimited } from "../lib/rate-limit.ts";
import { recipeSchema } from "../lib/recipe.ts";
import { buildRecipeWrites, type Statement } from "../lib/recipe-write.ts";

function sqliteWithMigrations() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const f of readdirSync("migrations").sort()) db.exec(readFileSync(`migrations/${f}`, "utf8"));
  return db;
}

/** D1-liknande adapter (batch = transaktion). */
function d1(db: DatabaseSync): D1Database {
  const prepare = (sql: string) => {
    let args: unknown[] = [];
    const stmt = {
      bind: (...a: unknown[]) => ((args = a), stmt),
      allSync: () => ({ results: db.prepare(sql).all(...(args as never[])) }),
      run: async () => (db.prepare(sql).run(...(args as never[])), { results: [] }),
    };
    return stmt;
  };
  return {
    prepare,
    batch: async (stmts: ReturnType<typeof prepare>[]) => {
      db.exec("BEGIN");
      try {
        const out = stmts.map((s) => s.allSync());
        db.exec("COMMIT");
        return out;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  } as unknown as D1Database;
}

describe("inloggning: övergripande tak mot gissning från många IP-adresser", () => {
  it(`högst ${LOGIN_GLOBAL_MAX_FAILURES} misslyckade försök per fönster från alla adresser tillsammans`, async () => {
    const db = d1(sqliteWithMigrations());
    let accepted = 0;
    // Ett botnät: varje adress försöker högst LOGIN_MAX_FAILURES gånger (under spärren per adress).
    for (let ip = 0; ip < 60; ip++) {
      for (let i = 0; i < LOGIN_MAX_FAILURES; i++) if ((await reserveLoginAttempt(db, `botnat-${ip}`)) !== null) accepted++;
    }
    expect(accepted).toBe(LOGIN_GLOBAL_MAX_FAILURES);
    // Även en helt ny adress stoppas nu, tills fönstret har passerat.
    expect(await reserveLoginAttempt(db, "ny-adress")).toBeNull();
  });

  it("taket släpper när fönstret passerat", async () => {
    const db = d1(sqliteWithMigrations());
    const t0 = 1_000_000_000_000;
    for (let ip = 0; ip < 40; ip++) for (let i = 0; i < 3; i++) await reserveLoginAttempt(db, `ip-${ip}`, t0);
    expect(await reserveLoginAttempt(db, "ny", t0 + 1000)).toBeNull();
    expect(await reserveLoginAttempt(db, "ny", t0 + 10 * 60 * 1000 + 1)).not.toBeNull();
  });
});

describe("anropsbegränsning (Cloudflare-bindningen)", () => {
  it("stoppar när bindningen säger nej, släpper igenom om den saknas eller fallerar", async () => {
    expect(await rateLimited({ limit: async () => ({ success: false }) }, "k")).toBe(true);
    expect(await rateLimited({ limit: async () => ({ success: true }) }, "k")).toBe(false);
    expect(await rateLimited(undefined, "k")).toBe(false);
    expect(
      await rateLimited({ limit: async () => { throw new Error("nere"); } }, "k"),
    ).toBe(false); // den exakta gränsen i D1 gäller ändanå
  });
});

describe("recept: obegränsat antal ingredienser och steg", () => {
  const big = recipeSchema.parse({
    title: "Stort recept",
    servings: 4,
    categories: ["Fest"],
    ingredients: Array.from({ length: 500 }, (_, i) => ({ quantity: i + 1, unit: "g", name: `ingrediens ${i}` })),
    steps: Array.from({ length: 300 }, (_, i) => `Steg ${i}`),
  });

  it("antalet SQL-satser är fast oavsett storlek (gratisplanen: max 50 frågor per anrop)", () => {
    const small = recipeSchema.parse({ ...big, ingredients: big.ingredients.slice(0, 1), steps: big.steps.slice(0, 1) });
    expect(buildRecipeWrites(big, { mode: "create", slug: "stort" }, null)).toHaveLength(
      buildRecipeWrites(small, { mode: "create", slug: "stort" }, null).length,
    );
    expect(buildRecipeWrites(big, { mode: "update", id: 1, expectedVersion: "v" }, null).length).toBeLessThan(10);
  });

  it("500 ingredienser och 300 steg sparas komplett och i rätt ordning", () => {
    const db = sqliteWithMigrations();
    const run = (stmts: Statement[]) => {
      db.exec("BEGIN");
      for (const s of stmts) db.prepare(s.sql).all(...(s.params as never[]));
      db.exec("COMMIT");
    };
    run(buildRecipeWrites(big, { mode: "create", slug: "stort" }, null));
    const ingr = db.prepare("SELECT position, quantity, unit, name FROM ingredients ORDER BY position").all() as {
      position: number; quantity: number; unit: string; name: string;
    }[];
    expect(ingr).toHaveLength(500);
    expect(ingr.every((r, i) => r.position === i && r.quantity === i + 1 && r.name === `ingrediens ${i}` && r.unit === "g")).toBe(true);
    const steps = db.prepare("SELECT position, text FROM steps ORDER BY position").all() as { position: number; text: string }[];
    expect(steps.map((s) => s.text)).toEqual(big.steps);
    // Uppdatering ersätter allt, också med specialtecken som inte får tolkas som SQL eller JSON.
    const id = (db.prepare("SELECT id, updated_at FROM recipes").get() as { id: number }).id;
    const weird = recipeSchema.parse({ ...big, ingredients: [{ quantity: null, unit: null, name: `'); DROP TABLE recipes;-- "\\ ${" "}` }], steps: ['"}]'] });
    run(buildRecipeWrites(weird, { mode: "update", id }, null));
    expect(db.prepare("SELECT name, quantity, unit FROM ingredients").all()).toEqual([{ name: weird.ingredients[0].name, quantity: null, unit: null }]);
    expect(db.prepare("SELECT text FROM steps").all()).toEqual([{ text: '"}]' }]);
    expect(db.prepare("SELECT COUNT(*) n FROM recipes").get()).toEqual({ n: 1 });
  });
});

describe("inköpslista: längdgräns på servern", () => {
  // Varunamnet var redan begränsat (120 tecken). Nytt: taket för hela texten, så att servern
  // aldrig behöver dela upp jättelika strängar från direktanrop.
  it(`nekar text längre än ${MAX_ITEM_LENGTH} tecken, även vid direktanrop`, () => {
    const ok = `2 dl ${"grädde ".repeat(17)}`.trim(); // 123 tecken totalt, namnet 118
    expect(ok.length).toBeLessThanOrEqual(MAX_ITEM_LENGTH);
    expect(parseShoppingInput(ok)).not.toHaveProperty("error");
    expect(parseShoppingInput(`${"1 ".repeat(70)}x`)).toEqual({ error: `Texten är för lång (max ${MAX_ITEM_LENGTH} tecken).` });
    expect(parseShoppingInput("x".repeat(5_000_000))).toHaveProperty("error");
    expect(parseShoppingInput(42 as unknown as string)).toHaveProperty("error");
  });
});

describe("bilder: bara nycklar i serverns eget format", () => {
  it("godtar nycklar som servern och importen skapar", async () => {
    const png = new Uint8Array(readFileSync("tests/fixtures/testbild.png"));
    const checked = checkImage(png);
    if ("error" in checked) throw new Error(checked.error);
    expect(isImageKey(await imageKeyFor("kanelbullar-2", checked))).toBe(true);
    expect(isImageKey("recipes/lasagne-0123456789ab.jpeg")).toBe(true);
  });

  it("nekar allt annat", () => {
    for (const k of [
      "recipes/../hemligt",
      "recipes/a-0123456789ab.svg",
      "recipes/a-0123456789ab.html",
      "recipes/A-0123456789ab.png",
      "recipes/a-0123456789ab.png/../../x",
      "andra/a-0123456789ab.png",
      "recipes/a-0123456789ab.png\n",
      "recipes/-0123456789ab.png ",
      "",
    ])
      expect(isImageKey(k), k).toBe(false);
  });
});
