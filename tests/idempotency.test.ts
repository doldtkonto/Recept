// Engångsnycklar för tillägg i inköpslistan (migration 0005). Den riktiga SQL:en körs mot
// alla migrationer i SQLite; varje "batch" körs som en transaktion, precis som i D1.
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import {
  keyedAdditionStatements,
  keyedOutcome,
  newRequestKey,
  parseRequestKey,
  requestFingerprint,
  REQUEST_KEY_TTL_MS,
  type KeyRow,
} from "../lib/idempotency.ts";
import type { NewItem, Statement } from "../lib/shopping.ts";

const migrations = readdirSync("migrations").sort();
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

/** Bygger ett anrop som servern gör det: eget slumpvärde (claim) per anrop. */
async function request(key: string, items: NewItem[], opts: { payload?: unknown; result?: unknown; now?: number } = {}) {
  const addition = {
    key,
    fingerprint: await requestFingerprint(opts.payload ?? items),
    claim: crypto.randomUUID(),
    items,
    result: opts.result ?? { added: items.length },
    now: opts.now ?? Date.now(),
  };
  const statements = keyedAdditionStatements(addition);
  /** Kör anropets transaktion och tolkar svaret, som addShoppingItemsOnce. */
  const send = () => keyedOutcome<unknown>(addition, batch(statements).at(-1)![0] as KeyRow | undefined);
  return { send };
}
const addOnce = async (key: string, items: NewItem[], opts?: Parameters<typeof request>[2]) => (await request(key, items, opts)).send();

const rows = () =>
  db.prepare("SELECT name, quantity, unit, checked FROM shopping_items ORDER BY id").all() as {
    name: string;
    quantity: number | null;
    unit: string | null;
    checked: number;
  }[];
const keyCount = () => (db.prepare("SELECT COUNT(*) n FROM shopping_requests").get() as { n: number }).n;

const gradde: NewItem = { name: "grädde", quantity: 2, unit: "dl" };
const K1 = "6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b";
const K2 = "0a7d4c1e-9f8b-4a6c-b5d4-e3f2a1b0c9d8";

beforeEach(() => {
  db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON");
  for (const f of migrations) db.exec(readFileSync(`migrations/${f}`, "utf8"));
});

describe("engångsnycklar: samma tillägg registreras aldrig två gånger", () => {
  it("upprepade identiska anrop lägger bara till en gång och ger samma resultat", async () => {
    const first = await addOnce(K1, [gradde]);
    const second = await addOnce(K1, [gradde]);
    const third = await addOnce(K1, [gradde]);
    expect(first).toEqual({ status: "applied", result: { added: 1 } });
    expect(second).toEqual({ status: "replayed", result: { added: 1 } });
    expect(third).toEqual(second);
    expect(rows().map((r) => r.quantity)).toEqual([2]);
    expect(keyCount()).toBe(1);
  });

  it("samtidiga anrop med samma nyckel: bara ett genomförs, det andra får samma resultat", async () => {
    // Två enheter (eller två flikar/omsändningar) skickar samma nyckel samtidigt. Båda anropen
    // är färdigbyggda innan något körts. D1 kör transaktionerna en i taget, i valfri ordning.
    for (const order of [[0, 1], [1, 0]]) {
      db.exec("DELETE FROM shopping_items; DELETE FROM shopping_requests;");
      const calls = await Promise.all([request(K1, [gradde]), request(K1, [gradde])]);
      const outcomes = await Promise.all(order.map(async (i) => calls[i].send()));
      expect(outcomes.map((o) => o.status)).toEqual(["applied", "replayed"]);
      expect(rows().map((r) => r.quantity)).toEqual([2]);
    }
  });

  it("nätverksavbrott efter genomförd transaktion: svaret försvinner, omförsöket ändrar inget", async () => {
    const call = await request(K1, [gradde, { name: "salt", quantity: null, unit: null }]);
    call.send(); // servern sparade tillägget – svaret når aldrig klienten
    const before = JSON.stringify(rows());
    // Klienten vet inte om det gick fram och skickar samma tillägg igen med samma nyckel
    // (servern ger det nya anropet ett nytt slumpvärde).
    const retry = await addOnce(K1, [gradde, { name: "salt", quantity: null, unit: null }]);
    expect(retry).toEqual({ status: "replayed", result: { added: 2 } });
    expect(JSON.stringify(rows())).toBe(before);
    expect(rows().map((r) => [r.name, r.quantity])).toEqual([["grädde", 2], ["salt", null]]);
  });

  it("återförsök efter återanslutning: misslyckad transaktion lämnar inget kvar, omförsöket genomförs en gång", async () => {
    // Anslutningen bryts mitt i transaktionen: allt rullas tillbaka, även nyckeln.
    const statements = keyedAdditionStatements({ key: K1, fingerprint: "x", claim: "c1", items: [gradde], result: {}, now: Date.now() });
    db.exec("BEGIN");
    for (const s of statements.slice(0, 3)) db.prepare(s.sql).all(...(s.params as never[]));
    db.exec("ROLLBACK");
    expect(rows()).toEqual([]);
    expect(keyCount()).toBe(0);
    // Nätet är tillbaka: samma nyckel skickas igen och genomförs nu – exakt en gång.
    expect((await addOnce(K1, [gradde])).status).toBe("applied");
    expect((await addOnce(K1, [gradde])).status).toBe("replayed");
    expect(rows().map((r) => r.quantity)).toEqual([2]);
  });

  it("olika nycklar för två legitima tillägg: båda genomförs och slås ihop", async () => {
    expect((await addOnce(K1, [gradde])).status).toBe("applied");
    expect((await addOnce(K2, [gradde])).status).toBe("applied");
    expect(rows().map((r) => [r.quantity, r.unit])).toEqual([[4, "dl"]]);
    expect(keyCount()).toBe(2);
  });

  it("samma nyckel med annat innehåll nekas och ändrar ingenting", async () => {
    await addOnce(K1, [gradde]);
    const other = await addOnce(K1, [{ name: "mjölk", quantity: 1, unit: "l" }]);
    expect(other).toEqual({ status: "conflict" });
    expect(rows().map((r) => r.name)).toEqual(["grädde"]);
  });

  it("vid omförsök skickas det sparade resultatet tillbaka, inte ett nytt", async () => {
    await addOnce(K1, [gradde], { payload: "p", result: { added: 3 } });
    expect(await addOnce(K1, [gradde], { payload: "p", result: { added: 99 } })).toEqual({ status: "replayed", result: { added: 3 } });
  });

  it("tillägg utan varor att lägga till registrerar ändå nyckeln", async () => {
    expect((await addOnce(K1, [{ name: "  ", quantity: 1, unit: null }])).status).toBe("applied");
    expect(rows()).toEqual([]);
    expect(keyCount()).toBe(1);
  });
});

describe("engångsnycklar: tabellen växer inte obegränsat", () => {
  it("nycklar äldre än 24 timmar rensas vid nästa tillägg, nyare behålls", async () => {
    const now = Date.now();
    await addOnce(K1, [gradde], { now: now - REQUEST_KEY_TTL_MS - 1 });
    await addOnce(K2, [gradde], { now: now - REQUEST_KEY_TTL_MS + 60_000 });
    await addOnce(newRequestKey(), [gradde], { now });
    const keys = (db.prepare("SELECT request_key FROM shopping_requests").all() as { request_key: string }[]).map((r) => r.request_key);
    expect(keys).not.toContain(K1);
    expect(keys).toContain(K2);
    expect(keys).toHaveLength(2);
  });

  it("antalet satser är fast oavsett antal varor (gratisplanen: max 50 per anrop)", () => {
    const items = Array.from({ length: 60 }, (_, i) => ({ name: `vara ${i}`, quantity: 1, unit: "g" }));
    expect(keyedAdditionStatements({ key: K1, fingerprint: "f", claim: "c", items, result: {}, now: 0 })).toHaveLength(6);
  });
});

describe("engångsnycklar: validering", () => {
  it("godtar bara UUID:er", () => {
    expect(parseRequestKey(K1.toUpperCase())).toBe(K1);
    expect(parseRequestKey("abc")).toBeNull();
    expect(parseRequestKey(undefined)).toBeNull();
    expect(parseRequestKey(`${K1}' OR 1=1`)).toBeNull();
  });
  it("skapar giltiga och unika nycklar, även utan crypto.randomUUID", () => {
    const original = crypto.randomUUID;
    try {
      Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
      const keys = new Set(Array.from({ length: 1000 }, newRequestKey));
      expect(keys.size).toBe(1000);
      for (const k of keys) expect(parseRequestKey(k)).toBe(k);
    } finally {
      Object.defineProperty(crypto, "randomUUID", { value: original, configurable: true });
    }
  });
});

describe("migrationer 0004–0006 tillsammans", () => {
  it("gäller en befintlig databas (0001–0003 med data) utan att ändra befintliga data", () => {
    const old = new DatabaseSync(":memory:");
    old.exec("PRAGMA foreign_keys = ON");
    const before0004 = migrations.filter((f) => f < "0004");
    for (const f of before0004) old.exec(readFileSync(`migrations/${f}`, "utf8"));
    old.exec(`INSERT INTO recipes (slug, title, description, servings) VALUES ('pannkakor', 'Pannkakor', '', 4);
              INSERT INTO shopping_items (name, name_key, quantity, unit) VALUES ('grädde', 'grädde', 2, 'dl');`);
    const dump = () =>
      ["recipes", "shopping_items", "categories", "ingredients", "steps"].map((t) => JSON.stringify(old.prepare(`SELECT * FROM ${t}`).all()));
    const tablesBefore = old.prepare("SELECT name, sql FROM sqlite_master ORDER BY name").all();
    const dataBefore = dump();

    for (const f of migrations.filter((m) => m >= "0004")) old.exec(readFileSync(`migrations/${f}`, "utf8"));

    expect(dump()).toEqual(dataBefore);
    // Inget befintligt schema har ändrats; bara nya tabeller och index har tillkommit.
    const tablesAfter = old.prepare("SELECT name, sql FROM sqlite_master ORDER BY name").all();
    expect(tablesAfter).toEqual(expect.arrayContaining(tablesBefore));
    const added = (tablesAfter as { name: string }[]).map((t) => t.name).filter((n) => !(tablesBefore as { name: string }[]).some((t) => t.name === n));
    expect(added.sort()).toEqual([
      "idx_login_attempts_ip_time",
      "idx_sessions_expires",
      "idx_shopping_requests_created",
      "login_attempts",
      "sessions",
      "shopping_requests",
      "sqlite_autoindex_sessions_1",
      "sqlite_autoindex_shopping_requests_1",
    ]); // autoindex: primärnyckeln (TEXT)
  });

  it("0004 och 0005 är oberoende och fungerar i båda ordningarna", () => {
    const [m4, m5] = ["0004", "0005"].map((p) => migrations.find((f) => f.startsWith(p))!);
    for (const order of [[m4, m5], [m5, m4]]) {
      const d = new DatabaseSync(":memory:");
      for (const f of migrations.filter((m) => m < "0004")) d.exec(readFileSync(`migrations/${f}`, "utf8"));
      for (const f of order) d.exec(readFileSync(`migrations/${f}`, "utf8"));
      expect(d.prepare("SELECT COUNT(*) n FROM login_attempts").get()).toEqual({ n: 0 });
      expect(d.prepare("SELECT COUNT(*) n FROM shopping_requests").get()).toEqual({ n: 0 });
    }
  });

  it("migrationsnumren är unika och i följd", () => {
    expect(migrations.map((f) => f.slice(0, 4))).toEqual(migrations.map((_, i) => String(i + 1).padStart(4, "0")));
  });
});
