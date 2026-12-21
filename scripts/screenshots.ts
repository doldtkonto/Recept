// Lokala skärmbilder i mobil-, surfplatte- och datorstorlek (endast utveckling).
//
//   npm run screenshots -- / /inkopslista /logga-in
//
// Kräver att utvecklingsservern körs (npm run dev). Loggar in genom att skapa en session i den
// LOKALA databasen och signera cookien med SESSION_SECRET och PASSWORD_HASH från .dev.vars –
// lösenordet behövs inte. Sessionen tas bort igen när skriptet är klart.
// Bilderna sparas i screenshots/ (ignoreras av git).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { chromium } from "playwright";
import { SESSION_COOKIE, createSessionToken, passwordBinding, sessionIdHash } from "../lib/auth.ts";

const base = process.env.BASE_URL ?? "http://localhost:5173";
const paths = process.argv.slice(2).filter((a) => a.startsWith("/"));
if (!paths.length) paths.push("/");

const viewports = [
  { name: "mobil", width: 390, height: 844, isMobile: true, deviceScaleFactor: 2 },
  { name: "surfplatta", width: 820, height: 1180, isMobile: true, deviceScaleFactor: 2 },
  { name: "dator", width: 1440, height: 900, isMobile: false, deviceScaleFactor: 1 },
];

const devVars = readFileSync(".dev.vars", "utf8");
const secret = devVars.match(/^SESSION_SECRET='?([^'\n]+)'?/m)?.[1];
const passwordHash = devVars.match(/^PASSWORD_HASH='?([^'\n]+)'?/m)?.[1];
if (!secret || !passwordHash) throw new Error("SESSION_SECRET eller PASSWORD_HASH saknas i .dev.vars (kör npm run set-password)");
const { token, sessionId, expires } = await createSessionToken(secret, await passwordBinding(passwordHash));
const idHash = await sessionIdHash(sessionId); // hex – säkert att lägga i SQL-texten
// Endast --local: rör aldrig produktionsdatabasen.
const d1 = (sql: string) => execFileSync("npx", ["wrangler", "d1", "execute", "kokbok-db", "--local", "--command", sql], { stdio: "ignore" });
d1(`INSERT INTO sessions (id_hash, created_at, expires_at) VALUES ('${idHash}', ${Math.floor(Date.now() / 1000)}, ${expires})`);

mkdirSync("screenshots", { recursive: true });
const browser = await chromium.launch();
try {
  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.deviceScaleFactor,
      isMobile: vp.isMobile,
      hasTouch: vp.isMobile,
      locale: "sv-SE",
      colorScheme: "dark",
    });
    await context.addCookies([{ name: SESSION_COOKIE, value: token, domain: new URL(base).hostname, path: "/", secure: true, sameSite: "Lax" }]);
    const page = await context.newPage();
    for (const path of paths) {
      const res = await page.goto(base + path, { waitUntil: "networkidle" });
      await page.evaluate(() => document.fonts.ready);
      const file = `screenshots/${vp.name}${path === "/" ? "-start" : path.replace(/[/?=&]+/g, "-")}.png`;
      await page.screenshot({ path: file, fullPage: true });
      // Det man ser utan att scrolla (fasta element som flikraden hamnar rätt här).
      await page.screenshot({ path: file.replace(/\.png$/, "-skarm.png") });
      console.log(`${res?.status()} ${file}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  d1(`DELETE FROM sessions WHERE id_hash = '${idHash}'`);
}
