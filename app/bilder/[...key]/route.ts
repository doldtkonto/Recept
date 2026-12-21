// Visar receptbilder från bildlagringen (Workers KV). Skyddas av inloggningen (proxy.ts).
// Bildnycklarna innehåller en hash av innehållet, så de kan cachas länge.
import { getImage } from "@/lib/image-store";

export async function GET(_request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const { key: parts } = await params;
  const key = parts.map(decodeURIComponent).join("/");
  const notFound = () => new Response("Hittades inte", { status: 404, headers: { "cache-control": "no-store" } });
  if (!key.startsWith("recipes/") || key.includes("..")) return notFound();

  const image = await getImage(key);
  if (!image) return notFound();

  return new Response(image.body, {
    headers: {
      "content-type": image.contentType,
      "cache-control": "private, max-age=31536000, immutable",
      etag: `"${key.slice(key.lastIndexOf("-") + 1)}"`,
      // Bilden visas bara som bild: ingen typgissning, inga skript, ingen inbäddning.
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox; frame-ancestors 'none'",
    },
  });
}
