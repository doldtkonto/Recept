// Gemensamt för de två sätten att ta bort ett recept (admin och receptsidan) och för saveRecipe,
// så att regeln för bildradering bara finns på ett ställe. Bara för serverkod.
import { env } from "cloudflare:workers";
import { deleteImage } from "./image-store.ts";

export const DELETE_CONFLICT_MESSAGE =
  "Receptet har ändrats på en annan enhet sedan sidan öppnades, så det togs inte bort. Ladda om sidan och kontrollera innan du tar bort det.";

/**
 * Tar bort en bild ur bildlagringen, men bara om inget recept pekar på den. Anropas först när
 * databasändringen är bekräftad (receptet borttaget, eller sparat med en annan bild).
 *
 * Bildnycklar är slumpade för varje uppladdning och delas inte mellan recept (lib/image.ts), så
 * kontrollen behövs normalt inte. Den finns som ett extra skydd: hellre en oanvänd bild kvar än
 * en bild som ett recept pekar på raderad.
 *
 * Ett fel här får inte få det att se ut som att ingenting sparades eller togs bort – i värsta
 * fall blir en oanvänd bild kvar, och den syns i `npm run image-audit`.
 */
export async function deleteImageIfUnused(key: string): Promise<void> {
  try {
    const used = await env.DB.prepare(`SELECT 1 FROM recipes WHERE image_key = ? LIMIT 1`).bind(key).first();
    if (!used) await deleteImage(key);
  } catch (e) {
    console.error("Bilden kunde inte tas bort ur bildlagringen", key, e);
  }
}
