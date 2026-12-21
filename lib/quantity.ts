// Portionsskalning och visning av mängder.

/** Skalar en mängd från receptets portioner till önskat antal. Avrundar bort flyttalsbrus. */
export function scaleQuantity(quantity: number | null, baseServings: number, servings: number): number | null {
  if (quantity == null) return null;
  return Math.round(((quantity * servings) / baseServings) * 10000) / 10000;
}

const FRACTIONS: [number, string][] = [
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [1 / 2, "½"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
];

// Enheter där bråk är naturliga (dl, msk …). För vikt och volym i ml/g visas decimaler.
const FRACTION_UNITS = new Set(["dl", "l", "msk", "tsk", "krm", "st", "kopp", "koppar", "klyfta", "klyftor", "knippe", "burk", "burkar", "paket", "nypa", "skivor", "skiva"]);

function decimal(value: number, maxDecimals: number): string {
  return value.toLocaleString("sv-SE", { maximumFractionDigits: maxDecimals, useGrouping: false });
}

/** "¾", "1½", "2", "0,35", "333" – läsbart men så exakt som möjligt. */
export function formatQuantity(value: number | null, unit: string | null): string {
  if (value == null) return "";
  if (Number.isInteger(value)) return String(value);

  const useFractions = unit == null || FRACTION_UNITS.has(unit.toLowerCase());
  if (useFractions) {
    const whole = Math.floor(value);
    const rest = value - whole;
    for (const [frac, glyph] of FRACTIONS) {
      if (Math.abs(rest - frac) < 0.005) return whole ? `${whole}${glyph}` : glyph;
    }
  }
  if (value >= 100) return decimal(value, 0);
  if (value >= 10) return decimal(value, 1);
  return decimal(value, 2);
}

/** Mängd + enhet, t.ex. "1½ dl" eller "" när mängd saknas. */
export function formatAmount(value: number | null, unit: string | null): string {
  const q = formatQuantity(value, unit);
  if (!q) return unit ?? "";
  return unit ? `${q} ${unit}` : q;
}
