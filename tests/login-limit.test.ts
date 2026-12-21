import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import {
  LOGIN_MAX_FAILURES,
  LOGIN_WINDOW_MS,
  hashIp,
  ipKey,
  releaseLoginAttempt,
  reserveLoginAttempt,
} from "../lib/login-limit";

// Minimal D1-liknande adapter över Nodes inbyggda SQLite, med den riktiga migrationen.
// batch() körs som en transaktion, precis som i D1.
function testDb() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync("migrations/0004_inloggningsforsok.sql", "utf8"));
  const prepare = (sql: string) => {
    let args: unknown[] = [];
    const stmt = {
      bind: (...a: unknown[]) => ((args = a), stmt),
      allSync: () => ({ results: sqlite.prepare(sql).all(...(args as never[])) }),
      all: async () => stmt.allSync(),
      run: async () => (sqlite.prepare(sql).run(...(args as never[])), { results: [] }),
    };
    return stmt;
  };
  const db = {
    prepare,
    batch: async (stmts: ReturnType<typeof prepare>[]) => {
      sqlite.exec("BEGIN");
      try {
        const out = [];
        for (const s of stmts) out.push(s.allSync()); // ingen await: hela batchen är en odelbar enhet
        sqlite.exec("COMMIT");
        return out;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
  };
  const count = () => (sqlite.prepare("SELECT COUNT(*) AS n FROM login_attempts").get() as { n: number }).n;
  return { db: db as unknown as D1Database, count };
}

describe("inloggningsgräns", () => {
  it("tillåter 3 misslyckade försök och stoppar det fjärde", async () => {
    const { db } = testDb();
    const now = 1_000_000_000;
    for (let i = 0; i < LOGIN_MAX_FAILURES; i++) expect(await reserveLoginAttempt(db, "ip-a", now + i)).not.toBeNull();
    expect(await reserveLoginAttempt(db, "ip-a", now + 10)).toBeNull();
  });

  it("stoppade försök räknas inte och förlänger inte spärren", async () => {
    const { db, count } = testDb();
    const now = 1_000_000_000;
    for (let i = 0; i < 3; i++) await reserveLoginAttempt(db, "ip-a", now);
    for (let i = 0; i < 20; i++) expect(await reserveLoginAttempt(db, "ip-a", now + 1000)).toBeNull();
    expect(count()).toBe(3);
    expect(await reserveLoginAttempt(db, "ip-a", now + LOGIN_WINDOW_MS + 1)).not.toBeNull();
  });

  it("rullande fönster: ett försök slutar räknas exakt efter 10 minuter", async () => {
    const { db } = testDb();
    const t0 = 1_000_000_000;
    await reserveLoginAttempt(db, "ip-a", t0);
    await reserveLoginAttempt(db, "ip-a", t0 + 60_000);
    await reserveLoginAttempt(db, "ip-a", t0 + 120_000);
    expect(await reserveLoginAttempt(db, "ip-a", t0 + LOGIN_WINDOW_MS - 1)).toBeNull(); // första fortfarande inom 10 min
    expect(await reserveLoginAttempt(db, "ip-a", t0 + LOGIN_WINDOW_MS)).not.toBeNull(); // första har fallit ut
    expect(await reserveLoginAttempt(db, "ip-a", t0 + LOGIN_WINDOW_MS + 1)).toBeNull(); // nu 3 inom fönstret igen
  });

  it("lyckade inloggningar räknas inte", async () => {
    const { db, count } = testDb();
    for (let i = 0; i < 10; i++) {
      const id = await reserveLoginAttempt(db, "ip-a");
      expect(id).not.toBeNull();
      await releaseLoginAttempt(db, id!);
    }
    expect(count()).toBe(0);
  });

  it("räknar per adress (under det globala taket)", async () => {
    const { db } = testDb();
    for (let i = 0; i < 3; i++) await reserveLoginAttempt(db, "ip-a");
    expect(await reserveLoginAttempt(db, "ip-a")).toBeNull();
    expect(await reserveLoginAttempt(db, "ip-b")).not.toBeNull();
  });

  it("parallella försök kan inte kringgå gränsen", async () => {
    const { db, count } = testDb();
    const results = await Promise.all(Array.from({ length: 25 }, () => reserveLoginAttempt(db, "ip-a")));
    expect(results.filter((r) => r !== null)).toHaveLength(3);
    expect(count()).toBe(3);
  });

  it("rensar gamla försök från alla adresser", async () => {
    const { db, count } = testDb();
    const t0 = 1_000_000_000;
    await reserveLoginAttempt(db, "ip-a", t0);
    await reserveLoginAttempt(db, "ip-b", t0);
    await reserveLoginAttempt(db, "ip-c", t0 + LOGIN_WINDOW_MS + 1);
    expect(count()).toBe(1);
  });
});

describe("IP-hash", () => {
  it("lagrar aldrig adressen i klartext och beror på hemligheten", async () => {
    const h = await hashIp("203.0.113.7", "hemlig");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain("203");
    expect(await hashIp("203.0.113.7", "hemlig")).toBe(h);
    expect(await hashIp("203.0.113.7", "annan")).not.toBe(h);
    expect(await hashIp("203.0.113.8", "hemlig")).not.toBe(h);
  });

  it("IPv4 räknas per adress, IPv6 per /64-nät", () => {
    expect(ipKey("203.0.113.7")).toBe("203.0.113.7");
    expect(ipKey("2001:db8:1:2:aaaa::1")).toBe("2001:db8:1:2::/64");
    expect(ipKey("2001:DB8:1:2:ffff:ffff:ffff:ffff")).toBe("2001:db8:1:2::/64");
    expect(ipKey("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ipKey("::1")).toBe("0:0:0:0::/64");
    expect(ipKey("2001:db8:1:3::1")).not.toBe(ipKey("2001:db8:1:2::1"));
  });
});
