// Återkallbara sessioner (migration 0006, lib/session.ts) mot den riktiga SQL:en i SQLite.
// Flera enheter = flera sessioner; ett syntetiskt lösenord och en syntetisk hemlighet.
import { readdirSync, readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import { SESSION_SECONDS, createSessionToken, hashPassword, passwordBinding } from "../lib/auth.ts";
import { endSession, startSession, validSession, type SessionEnv } from "../lib/session.ts";

let sqlite: DatabaseSync;
let env: SessionEnv;

/** Minimal D1-adapter över SQLite (batch = transaktion, som i D1). */
function d1(db: DatabaseSync): D1Database {
  const prepare = (sql: string) => {
    let args: unknown[] = [];
    const stmt = {
      bind: (...a: unknown[]) => ((args = a), stmt),
      allSync: () => ({ results: db.prepare(sql).all(...(args as never[])) }),
      first: async () => db.prepare(sql).get(...(args as never[])) ?? null,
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

const rows = () => sqlite.prepare("SELECT * FROM sessions").all() as { id_hash: string; created_at: number; expires_at: number }[];

beforeEach(async () => {
  sqlite = new DatabaseSync(":memory:");
  for (const f of readdirSync("migrations").sort()) sqlite.exec(readFileSync(`migrations/${f}`, "utf8"));
  env = { DB: d1(sqlite), SESSION_SECRET: "syntetisk-testhemlighet-0123456789", PASSWORD_HASH: await hashPassword("syntetiskt-lösenord-1") };
});

describe("sessioner på servern", () => {
  it("en ny session gäller", async () => {
    const token = await startSession(env);
    expect(await validSession(env, token)).not.toBeNull();
  });

  it("utloggning avslutar sessionen på servern – en kopierad cookie slutar gälla", async () => {
    const token = await startSession(env);
    const stolen = token; // t.ex. kopierad av skadlig kod eller från en lånad dator
    await endSession(env, token);
    expect(await validSession(env, stolen)).toBeNull();
    expect(rows()).toHaveLength(0);
  });

  it("flera enheter: utloggning på en enhet påverkar inte de andra", async () => {
    const mobil = await startSession(env);
    const dator = await startSession(env);
    const surfplatta = await startSession(env);
    await endSession(env, dator);
    expect(await validSession(env, mobil)).not.toBeNull();
    expect(await validSession(env, dator)).toBeNull();
    expect(await validSession(env, surfplatta)).not.toBeNull();
  });

  it("byte av lösenord loggar ut alla enheter", async () => {
    const mobil = await startSession(env);
    const dator = await startSession(env);
    env = { ...env, PASSWORD_HASH: await hashPassword("nytt-syntetiskt-lösenord-2") };
    expect(await validSession(env, mobil)).toBeNull();
    expect(await validSession(env, dator)).toBeNull();
  });

  it("byte av SESSION_SECRET loggar ut alla enheter", async () => {
    const token = await startSession(env);
    expect(await validSession({ ...env, SESSION_SECRET: "en-helt-annan-hemlighet-9876543210" }, token)).toBeNull();
  });

  it("en korrekt signerad token som inte finns i databasen godtas inte", async () => {
    // T.ex. en token som signerats med en läckt hemlighet men aldrig skapats vid en inloggning.
    const { token } = await createSessionToken(env.SESSION_SECRET!, await passwordBinding(env.PASSWORD_HASH!));
    expect(await validSession(env, token)).toBeNull();
  });

  it("går ut efter 2 timmar, även om raden finns kvar", async () => {
    const t0 = Date.now();
    const token = await startSession(env, t0);
    expect(await validSession(env, token, t0 + (SESSION_SECONDS - 1) * 1000)).not.toBeNull();
    expect(await validSession(env, token, t0 + SESSION_SECONDS * 1000)).toBeNull();
  });

  it("utgångna sessioner rensas vid nästa inloggning", async () => {
    const t0 = Date.now();
    await startSession(env, t0);
    await startSession(env, t0);
    await startSession(env, t0 + SESSION_SECONDS * 1000 + 1000);
    expect(rows()).toHaveLength(1);
  });

  it("databasen innehåller aldrig sessions-id:t i klartext", async () => {
    const token = await startSession(env);
    const sessionId = token.split(".")[1];
    const dump = JSON.stringify(rows());
    expect(dump).not.toContain(sessionId);
    expect(rows()[0].id_hash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("utan SESSION_SECRET eller PASSWORD_HASH godkänns ingenting (säkert läge)", async () => {
    const token = await startSession(env);
    expect(await validSession({ ...env, SESSION_SECRET: undefined }, token)).toBeNull();
    expect(await validSession({ ...env, PASSWORD_HASH: undefined }, token)).toBeNull();
    expect(await validSession({ ...env, SESSION_SECRET: "" }, token)).toBeNull();
    await expect(startSession({ ...env, PASSWORD_HASH: undefined })).rejects.toThrow();
  });

  it("utloggning med skräp eller förfalskad cookie raderar ingenting", async () => {
    const token = await startSession(env);
    await endSession(env, "skräp");
    await endSession(env, undefined);
    const [exp, , sig] = token.split(".");
    await endSession(env, `${exp}.${"B".repeat(22)}.${sig}`);
    expect(await validSession(env, token)).not.toBeNull();
  });
});
