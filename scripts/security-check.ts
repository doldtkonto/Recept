// Säkerhetstest mot en LOKAL körning av produktionsbygget (aldrig mot produktion).
//
//   npm run build
//   npx wrangler d1 migrations apply kokbok-db --local --persist-to .wrangler/sakerhetstest -c dist/server/wrangler.json
//   npx wrangler dev --config dist/server/wrangler.json --port 8799 --persist-to .wrangler/sakerhetstest \
//     --var "PASSWORD_HASH:<hash av testlösenordet>" --var "SESSION_SECRET:<slumpvärde>"
//   KOKBOK_TEST_PASSWORD=<testlösenordet> npm run security-check
//
// Använder ett syntetiskt testlösenord och en egen, tillfällig lokal databas. Kontrollerar:
// serverfunktioner utan inloggning (via alla sökvägar), förfalskade/utgångna/återkallade
// sessioner, flera enheter, CSRF, öppen omdirigering, bildvägen, säkerhetsrubriker,
// anropsbegränsning och samtidiga tillägg med samma engångsnyckel.
//
// Obs: testet utlöser avsiktligt spärren för inloggningsförsök. Använd en ny --persist-to-mapp
// (eller vänta 10 minuter) inför nästa körning.
export {};

const base = process.env.BASE_URL ?? "http://localhost:8799";
const passwordEnv = process.env.KOKBOK_TEST_PASSWORD;
const host = new URL(base).hostname;
if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
  console.error(`Vägrar: ${base} är inte en lokal adress. Detta test får aldrig köras mot produktion.`);
  process.exit(2);
}
if (!passwordEnv) {
  console.error("Sätt KOKBOK_TEST_PASSWORD till testlösenordet som servern startades med.");
  process.exit(2);
}
const password: string = passwordEnv;

const COOKIE = "__Host-kokbok_session";
const manifest: Record<string, string[]> = (await import(`${process.cwd()}/dist/server/__vinext_action_owner_manifest.js`)).default;
const actions = Object.keys(manifest);

let failed = 0;
let passed = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) passed++;
  else failed++;
  console.log(`${ok ? "✓" : "✗"} ${name}${!ok && detail ? `\n    ${detail}` : ""}`);
}

async function login(origin = base): Promise<{ status: number; location: string; cookie: string | null }> {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", origin },
    body: new URLSearchParams({ password, next: "/" }),
  });
  const setCookie = res.headers.get("set-cookie") ?? "";
  const cookie = setCookie.match(new RegExp(`${COOKIE}=([^;]+)`))?.[1] ?? null;
  return { status: res.status, location: res.headers.get("location") ?? "", cookie: cookie || null };
}

const page = (path: string, cookie?: string) =>
  fetch(base + path, { redirect: "manual", headers: cookie ? { cookie: `${COOKIE}=${cookie}` } : {} });

/** Anropar en serverfunktion. Argumenten [] är ofarliga för alla funktioner: de nekas av valideringen. */
async function callAction(path: string, id: string, args: unknown[] = [], cookie?: string, extra: Record<string, string> = {}) {
  const res = await fetch(base + path, {
    method: "POST",
    redirect: "manual",
    headers: { "x-rsc-action": id, "content-type": "text/plain;charset=UTF-8", ...(cookie ? { cookie: `${COOKIE}=${cookie}` } : {}), ...extra },
    body: JSON.stringify(args),
  });
  const body = await res.text();
  // Kördes funktionen syns dess returvärde: "returnValue":{"ok":true,"data":…}
  return { status: res.status, body, executed: /"returnValue":\{"ok":true,"data":\{/.test(body) };
}

console.log(`Säkerhetstest mot ${base} (${actions.length} serverfunktioner)\n`);

// ---- 1. Serverfunktioner utan inloggning, via alla tänkbara sökvägar ----
const paths = ["/logga-in", "/api/auth/login", "/api/auth/logout", "/", "/admin", "/inkopslista", "/recept/x", "/bilder/recipes/x", "/finns-inte"];
for (const id of actions) {
  const hits: string[] = [];
  for (const p of paths) {
    for (const extra of [{}, { "x-action-forwarded": "1" }, { "next-action": id }] as Record<string, string>[]) {
      const r = await callAction(p, id, [], undefined, extra);
      if (r.executed) hits.push(`${p} ${JSON.stringify(extra)}: ${r.body.slice(0, 120)}`);
    }
  }
  check(`utan inloggning kan ${id.split("#")[1]} inte köras via någon sökväg`, hits.length === 0, hits.join("\n    "));
}

// ---- 2. Inloggning, sessioner och flera enheter ----
// Avsnitt 1 skickar många anrop till /api/auth/login. Spärren för inloggningsförsök räknar varje
// POST dit innan kroppen läses (även skräp), så vänta ut perioden (60 s, se wrangler.jsonc).
console.log("  (väntar 61 s på att spärren för inloggningsförsök släpper efter avsnitt 1)");
await new Promise((r) => setTimeout(r, 61_000));
const wrongOrigin = await login("https://evil.example");
check("inloggning från annan sajt nekas (CSRF)", wrongOrigin.status === 403 && !wrongOrigin.cookie);

const mobil = await login();
const dator = await login();
check("inloggning med rätt lösenord ger session", mobil.status === 303 && !!mobil.cookie && !!dator.cookie);
if (!mobil.cookie || !dator.cookie) {
  console.error("\nKan inte fortsätta utan inloggning – är servern startad med testlösenordet och migrationerna körda?");
  process.exit(1);
}
check("två enheter får olika sessioner", mobil.cookie !== dator.cookie);
check("inloggad enhet når admin", (await page("/admin", mobil.cookie)).status === 200);

// Kontroll av testmetoden: inloggad körs funktionen (och nekar de ofarliga argumenten).
const control = await callAction("/admin", actions.find((a) => a.endsWith("#createCategory"))!, [], mobil.cookie);
check("kontroll: inloggat anrop körs (testmetoden fungerar)", control.executed, control.body.slice(0, 200));

const [exp, sid, sig] = decodeURIComponent(mobil.cookie).split(".");
const forged = [
  `${Number(exp) + 86400}.${sid}.${sig}`, // förlängd
  `${exp}.${"A".repeat(22)}.${sig}`, // annat id
  `${exp}.${sig}`, // gammalt format
  `9999999999.${"A".repeat(22)}.${"A".repeat(43)}`, // påhittad
];
for (const f of forged) check(`förfalskad cookie nekas (${f.slice(0, 18)}…)`, (await page("/admin", f)).status === 307);
for (const id of actions.slice(0, 3)) {
  const r = await callAction("/admin", id, [], `${Number(exp) + 86400}.${sid}.${sig}`);
  check(`förfalskad cookie kan inte köra ${id.split("#")[1]}`, !r.executed);
}

// Utloggning från annan sajt nekas; riktig utloggning återkallar sessionen på servern.
const csrfLogout = await fetch(`${base}/api/auth/logout`, { method: "POST", redirect: "manual", headers: { origin: "https://evil.example", cookie: `${COOKIE}=${dator.cookie}` } });
check("utloggning från annan sajt nekas (CSRF)", csrfLogout.status === 403 && (await page("/admin", dator.cookie)).status === 200);

await fetch(`${base}/api/auth/logout`, { method: "POST", redirect: "manual", headers: { origin: base, cookie: `${COOKIE}=${dator.cookie}` } });
check("utloggad (kopierad) cookie slutar gälla på servern", (await page("/admin", dator.cookie)).status === 307);
const afterLogout = await callAction("/admin", actions.find((a) => a.endsWith("#createCategory"))!, [], dator.cookie);
check("utloggad cookie kan inte köra serverfunktioner", !afterLogout.executed);
check("utloggning på en enhet påverkar inte den andra", (await page("/admin", mobil.cookie)).status === 200);

// ---- 3. Öppen omdirigering ----
for (const next of ["/\t/evil.example", "/\n/evil.example", "//evil.example", "/\\evil.example", "https://evil.example"]) {
  const res = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", origin: base },
    body: new URLSearchParams({ password, next }),
  });
  const loc = new URL(res.headers.get("location") ?? "/", base);
  check(`omdirigering stannar på sajten (${JSON.stringify(next)})`, loc.host === new URL(base).host, loc.href);
  // Samma målsida i adressen (inloggningsformuläret skickar den där, 0307726e).
  const viaUrl = await fetch(`${base}/api/auth/login?${new URLSearchParams({ next })}`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", origin: base },
    body: new URLSearchParams({ password }),
  });
  const loc2 = new URL(viaUrl.headers.get("location") ?? "/", base);
  check(`omdirigering via adressen stannar på sajten (${JSON.stringify(next)})`, loc2.host === new URL(base).host, loc2.href);
}

// ---- 4. Bilder ----
check("bilder kräver inloggning", (await page("/bilder/recipes/x-0123456789ab.png")).status === 307);
for (const p of ["/bilder/recipes/..%2F..%2Fx", "/bilder/%2e%2e/wrangler.jsonc", "/bilder/recipes/x.svg"]) {
  const s = (await page(p, mobil.cookie)).status;
  check(`ogiltig bildsökväg ger 404 (${p})`, s === 404, `status ${s}`);
}
// Trasig procentkodning avvisas redan av ramverket (400 "Bad Request", utan intern information).
const malformed = await page("/bilder/%E0%A4%A", mobil.cookie);
check("trasig procentkodning avvisas utan läckage", [400, 404].includes(malformed.status) && !/at |Error|stack/i.test(await malformed.text()));

// ---- 5. Rubriker ----
const h = (await page("/logga-in")).headers;
check("strikt CSP med nonce, utan unsafe-inline", /script-src 'self' 'nonce-/.test(h.get("content-security-policy") ?? "") && !/unsafe-inline/.test(h.get("content-security-policy") ?? ""));
check("skydd mot inbäddning och typgissning", h.get("x-frame-options") === "DENY" && h.get("x-content-type-options") === "nosniff");
check("ingen CORS", !h.has("access-control-allow-origin"));

// ---- 6. Samtidiga tillägg med samma engångsnyckel ----
const addId = actions.find((a) => a.endsWith("#addOwnItem"))!;
const itemName = `sakerhetstest ${Date.now()}`;
const key = crypto.randomUUID();
const parallel = await Promise.all(Array.from({ length: 10 }, () => callAction("/inkopslista", addId, [`1 st ${itemName}`, key], mobil.cookie!)));
const list = await (await page("/inkopslista", mobil.cookie!)).text();
const rowsWithName = list.split("<li").filter((li: string) => li.includes(itemName));
const shown = rowsWithName[0]?.match(/tabular-nums[^>]*>([^<]*)</)?.[1];
check(
  "10 samtidiga anrop med samma nyckel lägger till exakt en gång",
  parallel.every((r) => r.executed) && rowsWithName.length === 1 && shown === "1 st",
  `rader: ${rowsWithName.length}, mängd: ${shown}`,
);

// ---- 7. Anropsbegränsning för inloggning ----
let limited = false;
for (let i = 0; i < 15 && !limited; i++) {
  const r = await fetch(`${base}/api/auth/login`, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", origin: base },
    body: new URLSearchParams({ password: "fel-lösenord", next: "/" }),
  });
  limited = (r.headers.get("location") ?? "").includes("for-manga-forsok");
}
check("upprepade felaktiga inloggningar spärras", limited);

console.log(`\n${passed} godkända, ${failed} underkända`);
process.exit(failed ? 1 : 0);
