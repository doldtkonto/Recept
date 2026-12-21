// TILLFÄLLIGT röktest (steg 1): verifierar läsning/skrivning mot D1.
// Tas bort i steg 2 när det riktiga schemat och migreringarna läggs in.
import { env } from "cloudflare:workers";

async function ensureTable() {
  await env.DB.prepare(
    "CREATE TABLE IF NOT EXISTS rooktest (id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now')))",
  ).run();
}

export async function GET() {
  await ensureTable();
  const { results } = await env.DB.prepare("SELECT * FROM rooktest ORDER BY id").all();
  return Response.json({ rows: results });
}

export async function POST(request: Request) {
  await ensureTable();
  const { text } = (await request.json()) as { text?: string };
  if (!text) return Response.json({ error: "text saknas" }, { status: 400 });
  const row = await env.DB.prepare("INSERT INTO rooktest (text) VALUES (?) RETURNING *").bind(text).first();
  return Response.json({ inserted: row }, { status: 201 });
}
