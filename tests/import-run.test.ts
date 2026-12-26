// Regressionstester för N1: importens bildnycklar får aldrig leda till att en bild som används raderas –
// varken vid parallella importer, versionskonflikter, samtidig radering/redigering i admin eller
// när databasens resultat är okänt. Databasen är SQLite med projektets migreringar; varje
// SQL-fil körs som en transaktion, som wrangler gör. Bildlagringen är en Map som vägrar skriva över.
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { isImageKey, randomImageKey } from "../lib/image.ts";
import { runImport, type ImportDeps, type ImportImage, type ImportResult } from "../lib/import-run.ts";
import { recipeSchema } from "../lib/recipe.ts";

let db: DatabaseSync;
let kv: Map<string, string>;

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const f of readdirSync("migrations").sort()) db.exec(readFileSync(`migrations/${f}`, "utf8"));
  kv = new Map();
});

const gryta = recipeSchema.parse({ title: "Gryta", ingredients: [{ quantity: 1, unit: "st", name: "lök" }], steps: ["Koka."] });
const bild: ImportImage = { slug: "gryta", path: "gryta.png", type: "image/png", ext: "png" };

function deps(overrides: Partial<ImportDeps> = {}): ImportDeps {
  return {
    readExisting: (slugs) =>
      db.prepare(`SELECT slug, image_key, updated_at FROM recipes WHERE slug IN (${slugs.map(() => "?").join(",")})`).all(...slugs) as never,
    newImageKey: randomImageKey,
    putImage: (key, image) => {
      if (kv.has(key)) throw new Error(`skulle skriva över ${key}`);
      kv.set(key, image.path);
    },
    deleteImage: (key) => void kv.delete(key),
    usedImageKeys: (keys) =>
      (db.prepare(`SELECT DISTINCT image_key FROM recipes WHERE image_key IN (${keys.map(() => "?").join(",")})`).all(...keys) as { image_key: string }[]).map(
        (r) => r.image_key,
      ),
    executeSql: (sql) => {
      db.exec("BEGIN");
      try {
        db.exec(sql);
        db.exec("COMMIT");
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
    ...overrides,
  };
}

const row = () => db.prepare("SELECT image_key, updated_at FROM recipes WHERE slug = 'gryta'").get() as { image_key: string | null; updated_at: string } | undefined;

/** Invarianten: varje bild som ett recept pekar på finns i bildlagringen. */
function expectNoMissingImages() {
  for (const { image_key } of db.prepare("SELECT image_key FROM recipes WHERE image_key IS NOT NULL").all() as { image_key: string }[]) {
    expect(kv.has(image_key), `receptets bild saknas: ${image_key}`).toBe(true);
  }
}

const ok = (r: ImportResult) => {
  if (r.status !== "ok") throw new Error(`förväntade ok, fick ${r.status}`);
  return r;
};

/** Admin raderar receptet: samma steg som deleteRecipeFromAdmin + deleteImageIfUnused. */
function adminDeletes() {
  const deleted = db.prepare("DELETE FROM recipes WHERE slug = 'gryta' RETURNING image_key").get() as { image_key: string | null } | undefined;
  const key = deleted?.image_key;
  if (key && !db.prepare("SELECT 1 FROM recipes WHERE image_key = ?").get(key)) kv.delete(key);
}

/** Admin byter bild: ny slumpad nyckel, versionen ökar, den gamla bilden tas bort om den är oanvänd. */
function adminReplacesImage() {
  const old = row()!.image_key;
  const key = randomImageKey("gryta", "webp");
  kv.set(key, "admin.webp");
  db.prepare("UPDATE recipes SET image_key = ?, updated_at = '2999-01-01 00:00:00.000' WHERE slug = 'gryta'").run(key);
  if (old && !db.prepare("SELECT 1 FROM recipes WHERE image_key = ?").get(old)) kv.delete(old);
  return key;
}

describe("unika nycklar", () => {
  it("varje uppladdning får en ny nyckel i giltigt format, även för samma bild", () => {
    const keys = new Set(Array.from({ length: 1000 }, () => randomImageKey("gryta", "png")));
    expect(keys.size).toBe(1000);
    for (const k of keys) expect(isImageKey(k)).toBe(true);
  });

  it("samma import igen laddar upp på nytt och tar bort den gamla bilden först efter lyckad sparning", () => {
    const first = ok(runImport([gryta], [bild], deps()));
    const second = ok(runImport([gryta], [bild], deps()));
    expect(second.uploaded[0]).not.toBe(first.uploaded[0]);
    expect(second.removedOld).toEqual([first.uploaded[0]]);
    expect(row()!.image_key).toBe(second.uploaded[0]);
    expect([...kv.keys()]).toEqual([second.uploaded[0]]);
  });
});

describe("parallella importer", () => {
  it("en misslyckad import raderar aldrig bilden som en annan, lyckad import använder", () => {
    ok(runImport([gryta], [bild], deps())); // receptet finns med en bild
    let a: ImportResult | undefined;
    // B har läst och laddat upp; precis innan B skriver hinner A göra hela sin import.
    const b = runImport([gryta], [bild], deps({
      executeSql: (sql) => {
        a = runImport([gryta], [bild], deps());
        deps().executeSql(sql);
      },
    }));
    const aOk = ok(a!);
    expect(b.status).toBe("db-failed");
    if (b.status !== "db-failed") return;
    expect(b.conflict).toBe(true);
    expect(row()!.image_key).toBe(aOk.uploaded[0]);
    expect(kv.has(aOk.uploaded[0])).toBe(true); // A:s bild finns kvar
    expect(kv.has(b.keptImages[0])).toBe(true); // B:s bild behålls (oanvänd) och rapporteras
    expect(b.keptImages[0]).not.toBe(aOk.uploaded[0]);
    expectNoMissingImages();
  });

  it("två importer av ett nytt recept: den andra avbryts utan att röra den förstas bild", () => {
    let a: ImportResult | undefined;
    const b = runImport([gryta], [bild], deps({
      putImage: (key, image) => {
        a = runImport([gryta], [bild], deps()); // A skapar receptet medan B laddar upp
        deps().putImage(key, image);
      },
    }));
    ok(a!);
    expect(b.status).toBe("db-failed");
    expectNoMissingImages();
  });
});

describe("versionskonflikter med admin", () => {
  it("admin byter bild medan importen pågår: importen avbryts och admins bild finns kvar", () => {
    ok(runImport([gryta], [bild], deps()));
    let adminKey = "";
    const r = runImport([gryta], [bild], deps({
      putImage: (key, image) => {
        adminKey = adminReplacesImage();
        deps().putImage(key, image);
      },
    }));
    expect(r.status).toBe("db-failed");
    expect(row()!.image_key).toBe(adminKey);
    expectNoMissingImages();
  });

  it("admin raderar receptet efter att importen läst det: importen avbryts, inget recept saknar bild", () => {
    ok(runImport([gryta], [bild], deps()));
    const r = runImport([gryta], [bild], deps({
      putImage: (key, image) => {
        adminDeletes();
        deps().putImage(key, image);
      },
    }));
    expect(r.status).toBe("db-failed");
    expect(row()).toBeUndefined();
    expectNoMissingImages();
  });

  it("admin raderar receptet innan importen läser: importen skapar det med en ny bild som admin inte kan träffa", () => {
    const first = ok(runImport([gryta], [bild], deps()));
    let deleteOldKeyLate = () => {};
    const r = ok(runImport([gryta], [bild], deps({
      readExisting: (slugs) => {
        // Admin har tagit bort raden men ännu inte hunnit radera bilden ur bildlagringen.
        db.prepare("DELETE FROM recipes WHERE slug = 'gryta'").run();
        deleteOldKeyLate = () => kv.delete(first.uploaded[0]);
        return deps().readExisting(slugs);
      },
    })));
    deleteOldKeyLate(); // admins radering kommer fram efter importen
    expect(row()!.image_key).toBe(r.uploaded[0]);
    expectNoMissingImages();
  });
});

describe("okänt databasresultat", () => {
  it("skrivningen genomfördes men svaret försvann: inga bilder raderas", () => {
    const first = ok(runImport([gryta], [bild], deps()));
    const r = runImport([gryta], [bild], deps({
      executeSql: (sql) => {
        deps().executeSql(sql);
        throw new Error("fetch failed: socket hang up");
      },
    }));
    expect(r.status).toBe("db-failed");
    if (r.status !== "db-failed") return;
    expect(r.conflict).toBe(false);
    expect(row()!.image_key).toBe(r.keptImages[0]); // sparningen hann genomföras …
    expect(kv.has(r.keptImages[0])).toBe(true); // … och dess bild finns kvar
    expect(kv.has(first.uploaded[0])).toBe(true); // den gamla raderas inte heller utan bekräftelse
    expectNoMissingImages();
  });

  it("skrivningen misslyckades med okänt fel: bilderna behålls och rapporteras", () => {
    const deleted: string[] = [];
    const r = runImport([gryta], [bild], deps({
      executeSql: () => {
        throw new Error("timeout");
      },
      deleteImage: (key) => void deleted.push(key),
    }));
    expect(r.status).toBe("db-failed");
    if (r.status !== "db-failed") return;
    expect(deleted).toEqual([]);
    expect(r.keptImages).toHaveLength(1);
    expect(kv.has(r.keptImages[0])).toBe(true);
  });
});

describe("misslyckad uppladdning", () => {
  it("databasen anropas inte, och bara körningens egna nyuppladdade bilder tas bort", () => {
    const first = ok(runImport([gryta], [bild], deps()));
    const soppa = recipeSchema.parse({ ...gryta, title: "Soppa" });
    let calls = 0;
    let sqlCalled = false;
    const r = runImport([gryta, soppa], [bild, { ...bild, slug: "soppa" }], deps({
      putImage: (key, image) => {
        if (++calls === 2) throw new Error("KV svarar inte");
        deps().putImage(key, image);
      },
      executeSql: () => {
        sqlCalled = true;
      },
    }));
    expect(r.status).toBe("upload-failed");
    if (r.status !== "upload-failed") return;
    expect(sqlCalled).toBe(false);
    expect(r.removed).toHaveLength(1);
    expect(r.removed[0]).not.toBe(first.uploaded[0]);
    expect([...kv.keys()]).toEqual([first.uploaded[0]]); // receptets befintliga bild är orörd
    expectNoMissingImages();
  });
});

describe("ersatt bild som ett annat recept använder (34263f65)", () => {
  it("behålls när ett annat recept pekar på samma nyckel", () => {
    const first = ok(runImport([gryta], [bild], deps()));
    const shared = first.uploaded[0];
    // Två recept delar nyckel (t.ex. efter en manuell ändring i databasen).
    db.prepare("INSERT INTO recipes (slug, title, image_key) VALUES ('soppa', 'Soppa', ?)").run(shared);
    const second = ok(runImport([gryta], [bild], deps()));
    expect(second.removedOld).toEqual([]);
    expect(second.inUseOld).toEqual([shared]);
    expect(kv.has(shared)).toBe(true);
    expectNoMissingImages();
  });

  it("behålls när kontrollen av användning misslyckas", () => {
    const first = ok(runImport([gryta], [bild], deps()));
    const old = first.uploaded[0];
    const second = ok(runImport([gryta], [bild], deps({ usedImageKeys: () => { throw new Error("D1 svarar inte"); } })));
    expect(second.removedOld).toEqual([]);
    expect(second.uncheckedOld).toEqual([old]);
    expect(kv.has(old)).toBe(true);
    expectNoMissingImages();
  });

  it("tas bort när inget recept längre använder den", () => {
    const first = ok(runImport([gryta], [bild], deps()));
    const old = first.uploaded[0];
    const second = ok(runImport([gryta], [bild], deps()));
    expect(second.removedOld).toEqual([old]);
    expect(second.inUseOld).toEqual([]);
    expect(kv.has(old)).toBe(false);
  });

  it("kontrollen görs efter sparningen och frågar bara om de ersatta nycklarna", () => {
    ok(runImport([gryta], [bild], deps()));
    const calls: { keys: string[]; savedKey: string | null }[] = [];
    ok(runImport([gryta], [bild], deps({
      usedImageKeys: (keys) => {
        calls.push({ keys, savedKey: row()!.image_key });
        return [];
      },
    })));
    expect(calls).toHaveLength(1);
    expect(calls[0].keys).toHaveLength(1);
    expect(calls[0].savedKey).not.toBe(calls[0].keys[0]); // databasen pekar redan på den nya bilden
  });

  it("ingen kontroll när ingen bild ersätts", () => {
    let called = false;
    ok(runImport([gryta], [], deps({ usedImageKeys: () => { called = true; return []; } })));
    expect(called).toBe(false);
  });
});
