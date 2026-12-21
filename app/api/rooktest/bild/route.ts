// TILLFÄLLIGT röktest (steg 1): verifierar uppladdning till och läsning från R2.
import { env } from "cloudflare:workers";

export async function POST(request: Request) {
  const form = await request.formData();
  const file = form.get("bild");
  if (!(file instanceof File)) return Response.json({ error: "bild saknas" }, { status: 400 });
  const key = `rooktest/${crypto.randomUUID()}-${file.name}`;
  await env.IMAGES.put(key, await file.arrayBuffer(), {
    httpMetadata: { contentType: file.type || "application/octet-stream" },
  });
  return Response.json({ key, size: file.size }, { status: 201 });
}

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key");
  if (!key) return Response.json({ error: "key saknas" }, { status: 400 });
  const obj = await env.IMAGES.get(key);
  if (!obj) return new Response("Hittades inte", { status: 404 });
  return new Response(obj.body, {
    headers: { "content-type": obj.httpMetadata?.contentType ?? "application/octet-stream" },
  });
}
