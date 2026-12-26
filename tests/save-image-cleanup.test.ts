// Admins sparning: en nyuppladdad bild får bara tas bort när felet bevisligen är versionskontrollen.
// Flödet nedan speglar saveRecipe (app/(site)/admin/actions.ts): ladda upp → batch → vid fel
// cleanupAfterFailedSave + deleteImageIfUnused, vid lyckad sparning tas den ersatta bilden bort.
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { randomImageKey } from "../lib/image.ts";
import { recipeSchema } from "../lib/recipe.ts";
import { buildRecipeWrites, type Statement } from "../lib/recipe-write.ts";
import { cleanupAfterFailedSave, isVersionConflictError, type RowAfterFailure } from "../lib/save-image-cleanup.ts";

let db: DatabaseSync;
let kv: Set<string>;

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const f of readdirSync("migrations").sort()) db.exec(readFileSync(`migrations/${f}`, "utf8"));
  kv = new Set();
});

const recipe = recipeSchema.parse({ title: "Gryta", ingredients: [{ quantity: 1, unit: "st", name: "lök" }], steps: ["Koka."] });

/** D1-batch: en transaktion. */
const batch = (stmts: Statement[]) => {
  db.exec("BEGIN");
  try {
    for (const s of stmts) db.prepare(s.sql).run(...(s.params as never[]));
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
};
const current = () => db.prepare("SELECT id, updated_at, image_key FROM recipes WHERE slug = 'gryta'").get() as { id: number; updated_at: string; image_key: string | null } | undefined;

function createRecipe() {
  const key = randomImageKey("gryta", "webp");
  kv.add(key);
  batch(buildRecipeWrites(recipe, { mode: "create", slug: "gryta" }, key));
  return current()!;
}

/** Som saveRecipe vid redigering med ny bild. runBatch kan ersättas för att simulera fel. */
function saveWithNewImage(opened: { id: number; updated_at: string; image_key: string | null }, runBatch = batch) {
  const newKey = randomImageKey("gryta", "webp");
  kv.add(newKey);
  const writes = buildRecipeWrites(recipe, { mode: "update", id: opened.id, expectedVersion: opened.updated_at }, newKey);
  try {
    runBatch(writes);
  } catch (error) {
    const r = current();
    const row: RowAfterFailure = r ? { updated_at: r.updated_at, image_key: r.image_key } : null;
    const decision = cleanupAfterFailedSave({ error, versionChecked: true, expectedVersion: opened.updated_at, newImageKey: newKey, row });
    if (decision.action === "delete" && !db.prepare("SELECT 1 FROM recipes WHERE image_key = ?").get(newKey)) kv.delete(newKey);
    return { ok: false as const, newKey, decision };
  }
  if (opened.image_key && opened.image_key !== newKey && !db.prepare("SELECT 1 FROM recipes WHERE image_key = ?").get(opened.image_key)) kv.delete(opened.image_key);
  return { ok: true as const, newKey };
}

function expectNoMissingImages() {
  for (const { image_key } of db.prepare("SELECT image_key FROM recipes WHERE image_key IS NOT NULL").all() as { image_key: string }[]) {
    expect(kv.has(image_key), `receptets bild saknas: ${image_key}`).toBe(true);
  }
}

describe("admins bildstädning efter misslyckad sparning", () => {
  it("bekräftad versionskonflikt: den nya bilden städas bort", () => {
    const opened = createRecipe();
    db.prepare("UPDATE recipes SET title = 'Annan enhet', updated_at = '2999-01-01 00:00:00.000' WHERE id = ?").run(opened.id);
    const r = saveWithNewImage(opened);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.decision).toEqual({ action: "delete" });
    expect(kv.has(r.newKey)).toBe(false);
    expect(kv.has(opened.image_key!)).toBe(true); // receptets bild orörd
    expectNoMissingImages();
  });

  it("versionskonflikt för ett recept som tagits bort: den nya bilden städas bort", () => {
    const opened = createRecipe();
    db.prepare("DELETE FROM recipes WHERE id = ?").run(opened.id);
    const r = saveWithNewImage(opened);
    expect(!r.ok && r.decision).toEqual({ action: "delete" });
  });

  it("riktiga konfliktfelet känns igen, andra fel inte", () => {
    const opened = createRecipe();
    db.prepare("UPDATE recipes SET updated_at = '2999-01-01 00:00:00.000' WHERE id = ?").run(opened.id);
    let error: unknown;
    try {
      batch(buildRecipeWrites(recipe, { mode: "update", id: opened.id, expectedVersion: opened.updated_at }, null));
    } catch (e) {
      error = e;
    }
    expect(isVersionConflictError(error)).toBe(true);
    expect(isVersionConflictError(new Error("D1_ERROR: Network connection lost."))).toBe(false);
    expect(isVersionConflictError(new Error("UNIQUE constraint failed: recipes.slug"))).toBe(false);
  });

  it("okänt databasfel utan att något sparades: bilden behålls", () => {
    const opened = createRecipe();
    const r = saveWithNewImage(opened, () => {
      throw new Error("D1_ERROR: Network connection lost.");
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.decision.action).toBe("keep");
    expect(kv.has(r.newKey)).toBe(true);
  });

  it("skrivningen genomfördes men svaret försvann: bilden behålls och receptet har sin bild", () => {
    const opened = createRecipe();
    const r = saveWithNewImage(opened, (writes) => {
      batch(writes);
      throw new Error("D1_ERROR: Network connection lost.");
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.decision.action).toBe("keep");
    expect(current()!.image_key).toBe(r.newKey);
    expect(kv.has(r.newKey)).toBe(true);
    expectNoMissingImages();
  });

  it("skrivningen genomfördes och ett osynligt nytt försök gav konfliktfelet: bilden behålls", () => {
    const opened = createRecipe();
    const r = saveWithNewImage(opened, (writes) => {
      batch(writes); // första försöket gick igenom …
      batch(writes); // … ett nytt försök stoppas av versionskontrollen (version ändrad av första)
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.decision).toEqual({ action: "keep", reason: "receptet pekar på den nya bilden" });
    expect(kv.has(r.newKey)).toBe(true);
    expectNoMissingImages();
  });

  it("receptet kunde inte läsas efter felet: bilden behålls", () => {
    const d = cleanupAfterFailedSave({ error: new Error("malformed JSON"), versionChecked: true, expectedVersion: "v1", newImageKey: "k", row: undefined });
    expect(d.action).toBe("keep");
  });

  it("konfliktfel men oförändrad version (stämmer inte): bilden behålls", () => {
    const d = cleanupAfterFailedSave({ error: new Error("malformed JSON"), versionChecked: true, expectedVersion: "v1", newImageKey: "k", row: { updated_at: "v1", image_key: "annan" } });
    expect(d.action).toBe("keep");
  });

  it("nytt recept (ingen versionskontroll): bilden behålls vid fel", () => {
    const d = cleanupAfterFailedSave({ error: new Error("malformed JSON"), versionChecked: false, expectedVersion: "", newImageKey: "k", row: null });
    expect(d.action).toBe("keep");
  });

  it("lyckad sparning: den nya bilden behålls och den ersatta tas bort", () => {
    const opened = createRecipe();
    const r = saveWithNewImage(opened);
    expect(r.ok).toBe(true);
    expect(current()!.image_key).toBe(r.newKey);
    expect(kv.has(r.newKey)).toBe(true);
    expect(kv.has(opened.image_key!)).toBe(false);
    expectNoMissingImages();
  });
});
