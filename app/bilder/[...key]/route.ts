// Visar receptbilder från bildlagringen (Workers KV). Skyddas av inloggningen (proxy.ts).
// Bildnycklarna innehåller en hash av innehållet, så de kan cachas länge.
import { isImageKey } from "@/lib/image";
import { getImage } from "@/lib/image-store";
import { hasSession } from "@/lib/require-session";

export async function GET(request: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const notFound = () => new Response("Hittades inte", { status: 404, headers: { "cache-control": "no-store" } });
  // Egen kontroll utöver proxy.ts (försvar på djupet).
  if (!(await hasSession(request))) return new Response("Inte inloggad", { status: 401, headers: { "cache-control": "no-store" } });

  const { key: parts } = await params;
  let key: string;
  try {
    key = parts.map(decodeURIComponent).join("/");
  } catch {
    return notFound(); // trasig procentkodning
  }
  if (!isImageKey(key)) return notFound(); // bara nycklar i det format servern själv skapar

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
