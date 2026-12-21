// Visar receptbilder från R2. Skyddas av inloggningen (proxy.ts) som resten av sajten.
// Bildnycklarna innehåller en hash av innehållet, så de kan cachas länge.
import { env } from "cloudflare:workers";

export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key: parts } = await params;
  const key = parts.map(decodeURIComponent).join("/");
  if (!key.startsWith("recipes/") || key.includes("..")) {
    return new Response("Hittades inte", { status: 404 });
  }

  const object = await env.IMAGES.get(key);
  if (!object) return new Response("Hittades inte", { status: 404 });

  return new Response(object.body, {
    headers: {
      "content-type": object.httpMetadata?.contentType ?? "application/octet-stream",
      "cache-control": "private, max-age=31536000, immutable",
      etag: object.httpEtag,
      // Bilden visas bara som bild: ingen typgissning, inga skript, ingen inbäddning.
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox; frame-ancestors 'none'",
    },
  });
}
