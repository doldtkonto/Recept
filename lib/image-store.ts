// Lagring av receptbilder i Cloudflare Workers KV (bindningen IMAGES).
// Bildtypen sparas som metadata. Nycklarna ("recipes/<slug>-<12 hex>.<ext>") är unika för varje
// uppladdning (slumptal, både i admin och i importen) och skrivs aldrig över, så en nyckel
// pekar alltid på samma bild.
import { env } from "cloudflare:workers";

type ImageMetadata = { contentType: string };

export async function putImage(key: string, bytes: Uint8Array, contentType: string): Promise<void> {
  await env.IMAGES.put(key, bytes, { metadata: { contentType } satisfies ImageMetadata });
}

export async function getImage(key: string): Promise<{ body: ReadableStream; contentType: string } | null> {
  const { value, metadata } = await env.IMAGES.getWithMetadata<ImageMetadata>(key, { type: "stream" });
  if (!value) return null;
  return { body: value, contentType: metadata?.contentType ?? "application/octet-stream" };
}

export async function deleteImage(key: string): Promise<void> {
  await env.IMAGES.delete(key);
}
