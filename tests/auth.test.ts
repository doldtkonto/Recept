import { describe, expect, it } from "vitest";
import {
  SESSION_COOKIE,
  SESSION_SECONDS,
  createSessionToken,
  hashPassword,
  isSameOriginPost,
  passwordBinding,
  loginNextPath,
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
  const binding = "fingeravtryck-av-losenordet";

  it("giltig token godkänns och ger sessions-id:t", async () => {
    const { token, sessionId } = await createSessionToken(secret, binding);
    expect(await verifySessionToken(token, secret, binding)).toBe(sessionId);
    expect(sessionId).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });

  it("går ut efter 2 timmar", async () => {
    const start = Date.now();
    const { token } = await createSessionToken(secret, binding, start);
    expect(SESSION_SECONDS).toBe(7200);
    expect(await verifySessionToken(token, secret, binding, start + 7199_000)).not.toBeNull();
    expect(await verifySessionToken(token, secret, binding, start + 7200_000)).toBeNull();
  });

  it("avvisar manipulerad eller främmande token", async () => {
    const { token } = await createSessionToken(secret, binding);
    const [exp, id, sig] = token.split(".");
    expect(await verifySessionToken(`${Number(exp) + 99999}.${id}.${sig}`, secret, binding)).toBeNull(); // förlängd
    expect(await verifySessionToken(`${exp}.${"A".repeat(22)}.${sig}`, secret, binding)).toBeNull(); // annat id
    expect(await verifySessionToken(token, "annan-hemlighet", binding)).toBeNull();
    expect(await verifySessionToken(undefined, secret, binding)).toBeNull();
    expect(await verifySessionToken("skräp", secret, binding)).toBeNull();
    expect(await verifySessionToken("123.!!!", secret, binding)).toBeNull();
    expect(await verifySessionToken(`${exp}.${sig}`, secret, binding)).toBeNull(); // gammalt format (v1)
    expect(await verifySessionToken(`${token}${"x".repeat(300)}`, secret, binding)).toBeNull();
  });

  it("byte av lösenord gör alla befintliga tokens ogiltiga", async () => {
    const before = await passwordBinding("pbkdf2_sha256$100000$a$gammal");
    const after = await passwordBinding("pbkdf2_sha256$100000$b$ny");
    const { token } = await createSessionToken(secret, before);
    expect(await verifySessionToken(token, secret, before)).not.toBeNull();
    expect(await verifySessionToken(token, secret, after)).toBeNull();
  });

  it("varje inloggning får ett nytt, slumpmässigt sessions-id", async () => {
    const ids = new Set(await Promise.all(Array.from({ length: 50 }, async () => (await createSessionToken(secret, binding)).sessionId)));
    expect(ids.size).toBe(50);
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

  it("kontrolltecken kan inte användas för att lämna sajten (tabb, CR, LF, NUL)", () => {
    for (const c of ["\t", "\n", "\r", "\u0000", "\u001f", "\u007f"]) {
      expect(safeNextPath(`/${c}/evil.example`)).toBe("/");
      expect(safeNextPath(`${c}//evil.example`)).toBe("/");
    }
  });

  it("varje godkänd sökväg stannar på samma sajt", () => {
    const tricky = ["/%2F%2Fevil.example", "/%5Cevil.example", "/./evil", "/..//evil.example", "/a/../..//evil.example", "/@evil.example", "/ok#//evil"];
    for (const n of tricky) {
      const p = safeNextPath(n);
      expect(new URL(p, "https://recept.skyddas.se").host).toBe("recept.skyddas.se");
      expect(p.startsWith("//")).toBe(false);
    }
  });
});

describe("Origin-kontroll för formulär (CSRF)", () => {
  const post = (origin?: string) =>
    new Request("https://recept.skyddas.se/api/auth/login", { method: "POST", headers: origin === undefined ? {} : { origin } });
  it("godtar samma värd och anrop utan Origin, nekar andra", () => {
    expect(isSameOriginPost(post("https://recept.skyddas.se"))).toBe(true);
    expect(isSameOriginPost(post())).toBe(true);
    expect(isSameOriginPost(post("https://evil.example"))).toBe(false);
    expect(isSameOriginPost(post("https://recept.skyddas.se.evil.example"))).toBe(false);
    expect(isSameOriginPost(post("null"))).toBe(false);
    expect(isSameOriginPost(post("inte en url"))).toBe(false);
  });
});

describe("cookie-inställningar", () => {
  it("__Host-prefix, HttpOnly, alltid Secure, SameSite=Lax, Path=/, 2 timmar, ingen Domain", () => {
    expect(SESSION_COOKIE).toBe("__Host-kokbok_session");
    expect(sessionCookieOptions()).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 7200 });
    expect(sessionCookieOptions()).not.toHaveProperty("domain");
  });
});

describe("loginNextPath (0307726e)", () => {
  const login = "https://recept.skyddas.se/api/auth/login";
  it("läser målsidan ur adressen, så att den finns även när kroppen aldrig läses", () => {
    expect(loginNextPath(`${login}?next=${encodeURIComponent("/recept/lasagne?portioner=2")}`)).toBe("/recept/lasagne?portioner=2");
    expect(loginNextPath(login)).toBe("/");
  });
  it("använder formulärets fält när adressen saknar målsida", () => {
    expect(loginNextPath(login, "/inkopslista")).toBe("/inkopslista");
    expect(loginNextPath(`${login}?next=/admin`, "/inkopslista")).toBe("/admin");
  });
  it("öppen omdirigering stoppas både i adressen och i formuläret", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example"]) {
      expect(loginNextPath(`${login}?next=${encodeURIComponent(bad)}`)).toBe("/");
      expect(loginNextPath(login, bad)).toBe("/");
      expect(loginNextPath(`${login}?next=${encodeURIComponent(bad)}`, bad)).toBe("/");
    }
  });
});
