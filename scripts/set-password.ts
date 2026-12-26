// Sätter lösenordet för kokboken lokalt.
//
//   npm run set-password
//
// Lösenordet skrivs dolt och sparas ENDAST som hash i .dev.vars (som inte checkas in).
// Skapar också SESSION_SECRET om den saknas. Produktion ställs in separat vid deploy.
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../lib/auth.ts";

const MIN_LENGTH = 10;
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const devVars = join(root, ".dev.vars");

function askHidden(question: string): Promise<string> {
  return new Promise((done) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) {
      console.error("Kör kommandot i en terminal (eller sätt KOKBOK_PASSWORD).");
      process.exit(1);
    }
    stdout.write(question);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          stdout.write("\n");
          return done(value);
        }
        if (c === "\u0003") process.exit(130); // Ctrl+C
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on("data", onData);
  });
}

let password = process.env.KOKBOK_PASSWORD;
if (!password) {
  password = await askHidden("Nytt lösenord: ");
  const again = await askHidden("Upprepa lösenordet: ");
  if (password !== again) {
    console.error("✗ Lösenorden matchar inte. Inget ändrades.");
    process.exit(1);
  }
}
if (password.length < MIN_LENGTH) {
  console.error(`✗ Lösenordet måste vara minst ${MIN_LENGTH} tecken. Inget ändrades.`);
  process.exit(1);
}

const hash = await hashPassword(password);
const lines = existsSync(devVars) ? readFileSync(devVars, "utf8").split("\n").filter((l) => l.trim()) : [];
const get = (name: string) => lines.find((l) => l.startsWith(`${name}=`));
const set = (name: string, value: string) => {
  const line = `${name}='${value}'`; // enkla citattecken: "$" i hashen tolkas inte
  const i = lines.findIndex((l) => l.startsWith(`${name}=`));
  if (i >= 0) lines[i] = line;
  else lines.push(line);
};

set("PASSWORD_HASH", hash);
if (!get("SESSION_SECRET")) set("SESSION_SECRET", randomBytes(32).toString("base64url"));
// mode gäller bara när filen skapas – en befintlig fil får strikta behörigheter INNAN hemligheterna skrivs.
if (existsSync(devVars)) chmodSync(devVars, 0o600);
writeFileSync(devVars, lines.join("\n") + "\n", { mode: 0o600 });

console.log("✓ Lösenordet är sparat som hash i .dev.vars.");
console.log("  Starta om utvecklingsservern (npm run dev) om den är igång.");
