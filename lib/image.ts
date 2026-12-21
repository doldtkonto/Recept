// Kontroll av uppladdade bilder. Filtypen avgörs av filens innehåll (magiska bytes),
// inte av filnamn eller den typ webbläsaren uppger.

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB (bilder förminskas normalt till < 1 MB i webbläsaren)

const TYPES = [
  { type: "image/jpeg", ext: "jpg", test: (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/png", ext: "png", test: (b: Uint8Array) => [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v) },
  {
    type: "image/webp",
    ext: "webp",
    test: (b: Uint8Array) => String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP",
  },
] as const;

export function detectImageType(bytes: Uint8Array): { type: string; ext: string } | null {
  if (bytes.length < 12) return null;
  const match = TYPES.find((t) => t.test(bytes));
  return match ? { type: match.type, ext: match.ext } : null;
}

export type CheckedImage = { bytes: Uint8Array; type: string; ext: string };

export function checkImage(bytes: Uint8Array): CheckedImage | { error: string } {
  if (bytes.length === 0) return { error: "Bildfilen är tom." };
  if (bytes.length > MAX_IMAGE_BYTES) return { error: "Bilden är för stor (max 8 MB)." };
  const kind = detectImageType(bytes);
  if (!kind) return { error: "Filen är ingen bild i formatet JPEG, PNG eller WebP." };
  return { bytes, ...kind };
}

export async function imageKeyFor(slug: string, image: CheckedImage): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", image.bytes as Uint8Array<ArrayBuffer>));
  const hash = [...digest.slice(0, 6)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `recipes/${slug}-${hash}.${image.ext}`;
}

/**
 * Bildnycklar skapas bara av servern (imageKeyFor) och importen (scripts/import.ts):
 * "recipes/<slug>-<12 hex>.<jpg|jpeg|png|webp>". Allt annat avvisas innan bildlagringen läses,
 * så att inga andra nycklar (eller sökvägstrick som "..") kan nås via /bilder/.
 */
export function isImageKey(key: string): boolean {
  return /^recipes\/[a-z0-9-]{1,200}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/.test(key);
}
