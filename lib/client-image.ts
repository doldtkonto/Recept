// Förminskar en vald bild i webbläsaren innan uppladdning (max 1600 px, WebP eller JPEG).
// Inga beroenden – använder canvas. Servern kontrollerar alltid filen igen.

const MAX_SIDE = 1600;
const MAX_INPUT_BYTES = 40 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];

export type PreparedImage = { blob: Blob; previewUrl: string } | { error: string };

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  if (file.type && !ACCEPTED.includes(file.type)) return { error: "Välj en bild i formatet JPEG, PNG eller WebP." };
  if (file.size > MAX_INPUT_BYTES) return { error: "Bilden är för stor (max 40 MB före förminskning)." };

  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    let blob = await toBlob(canvas, "image/webp", 0.85);
    if (!blob || blob.type !== "image/webp") blob = await toBlob(canvas, "image/jpeg", 0.85); // äldre Safari
    if (!blob) throw new Error("toBlob");
    if (blob.size > MAX_UPLOAD_BYTES) return { error: "Bilden blev för stor även efter förminskning." };
    return { blob, previewUrl: URL.createObjectURL(blob) };
  } catch {
    // Kunde inte förminskas – skicka originalet om det är tillräckligt litet.
    if (file.size <= MAX_UPLOAD_BYTES) return { blob: file, previewUrl: URL.createObjectURL(file) };
    return { error: "Bilden kunde inte läsas. Prova en annan bild." };
  }
}
