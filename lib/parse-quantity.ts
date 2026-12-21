// Tolkar mängder som de skrivs i formuläret: "2", "1,5", "1.5", "1/2", "1 1/2", "½", "1½".
import { cleanNumber } from "./quantity.ts";

const GLYPHS: Record<string, number> = { "⅛": 1 / 8, "¼": 1 / 4, "⅓": 1 / 3, "⅜": 3 / 8, "½": 1 / 2, "⅝": 5 / 8, "⅔": 2 / 3, "¾": 3 / 4, "⅞": 7 / 8 };
const GLYPH_CLASS = "[⅛¼⅓⅜½⅝⅔¾⅞]";

export type ParsedQuantity = { value: number | null } | { error: string };

export function parseQuantity(input: string): ParsedQuantity {
  const s = input.trim().replace(/\s+/g, " ");
  if (!s) return { value: null };

  let value: number | null = null;
  let m: RegExpMatchArray | null;
  if ((m = s.match(new RegExp(`^(\\d+)? ?(${GLYPH_CLASS})$`)))) {
    value = Number(m[1] ?? 0) + GLYPHS[m[2]];
  } else if ((m = s.match(/^(\d+) (\d+)\/(\d+)$/))) {
    value = Number(m[1]) + Number(m[2]) / Number(m[3]);
  } else if ((m = s.match(/^(\d+)\/(\d+)$/))) {
    value = Number(m[1]) / Number(m[2]);
  } else if (/^\d+([.,]\d+)?$/.test(s)) {
    value = Number(s.replace(",", "."));
  } else if (/^[.,]\d+$/.test(s)) {
    value = Number(`0${s.replace(",", ".")}`);
  } else {
    return { error: "Skriv mängden som t.ex. 2, 1,5 eller 1/2" };
  }

  if (!Number.isFinite(value) || value <= 0) return { error: "Mängden måste vara större än 0" };
  if (value > 100000) return { error: "Mängden är orimligt stor" };
  return { value: cleanNumber(value) };
}

/** Visar en sparad mängd i formuläret utan att tappa precision (0,75 · 1⅓ · 2). */
export function quantityToInput(value: number | null): string {
  if (value == null) return "";
  const whole = Math.floor(value);
  const rest = value - whole;
  if (rest > 1e-9) {
    for (const [glyph, frac] of Object.entries(GLYPHS)) {
      // Bara tredjedelar behöver tecken – övriga bråk kan skrivas exakt som decimaltal.
      if ((glyph === "⅓" || glyph === "⅔") && Math.abs(rest - frac) < 1e-6) return whole ? `${whole}${glyph}` : glyph;
    }
  }
  return String(value).replace(".", ",");
}
