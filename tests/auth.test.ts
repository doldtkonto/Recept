import { describe, expect, it } from "vitest";
import {
  SESSION_COOKIE,
  SESSION_SECONDS,
  createSessionToken,
  hashPassword,
  safeNextPath,
  sessionCookieOptions,
  verifyPassword,
  verifySessionToken,
} from "../lib/auth.ts";

describe("lösenord", () => {
  it("hash innehåller inte lösenordet och verifieras korrekt", async () => {
    const hash = await hashPassword("mitt hemliga lösenord");
    expect(hash).toMatch(/^pbkdf2_sha256\$100000\$[\w-]+\$[\w-]+$/);
    expect(hash).not.toContain("hemliga");
    expect(await verifyPassword("mitt hemliga lösenord", hash)).toBe(true);
    expect(await verifyPassword("fel lösenord", hash)).toBe(false);
    expect(await verifyPassword("", hash)).toBe(false);
  });

  it("samma lösenord ger olika hash (unikt salt)", async () => {
    expect(await hashPassword("abcdefghij")).not.toBe(await hashPassword("abcdefghij"));
  });

  it("avvisar trasiga hash-strängar", async () => {
    expect(await verifyPassword("x", "")).toBe(false);
    expect(await verifyPassword("x", "md5$1$a$b")).toBe(false);
    expect(await verifyPassword("x", "pbkdf2_sha256$abc$a$b")).toBe(false);
  });
});

describe("session", () => {
  const secret = "test-hemlighet";

  it("giltig token godkänns", async () => {
    expect(await verifySessionToken(await createSessionToken(secret), secret)).toBe(true);
  });

  it("går ut efter 2 timmar", async () => {
    const start = Date.now();
    const token = await createSessionToken(secret, start);
    expect(SESSION_SECONDS).toBe(7200);
    expect(await verifySessionToken(token, secret, start + 7199_000)).toBe(true);
    expect(await verifySessionToken(token, secret, start + 7200_000)).toBe(false);
  });

  it("avvisar manipulerad eller främmande token", async () => {
    const token = await createSessionToken(secret);
    const [exp, sig] = token.split(".");
    expect(await verifySessionToken(`${Number(exp) + 99999}.${sig}`, secret)).toBe(false); // förlängd
    expect(await verifySessionToken(token, "annan-hemlighet")).toBe(false);
    expect(await verifySessionToken(undefined, secret)).toBe(false);
    expect(await verifySessionToken("skräp", secret)).toBe(false);
    expect(await verifySessionToken("123.!!!", secret)).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("tillåter bara interna sökvägar", () => {
    expect(safeNextPath("/inkopslista")).toBe("/inkopslista");
    expect(safeNextPath("/recept/lasagne?portioner=2")).toBe("/recept/lasagne?portioner=2");
    expect(safeNextPath("https://evil.example")).toBe("/");
    expect(safeNextPath("//evil.example")).toBe("/");
    expect(safeNextPath("/\\evil.example")).toBe("/");
    expect(safeNextPath(null)).toBe("/");
  });
});

describe("cookie-inställningar", () => {
  it("__Host-prefix, HttpOnly, alltid Secure, SameSite=Lax, Path=/, 2 timmar, ingen Domain", () => {
    expect(SESSION_COOKIE).toBe("__Host-kokbok_session");
    expect(sessionCookieOptions()).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 7200 });
    expect(sessionCookieOptions()).not.toHaveProperty("domain");
  });
});
