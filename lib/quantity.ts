// Portionsskalning och visning av mängder.

/** Tar bort flyttalsbrus (0.30000000000000004 → 0.3) utan att avrunda bort små mängder. */
export function cleanNumber(n: number): number {
  return Number(n.toPrecision(10));
}

/** Skalar en mängd från receptets portioner till önskat antal. */
export function scaleQuantity(quantity: number | null, baseServings: number, servings: number): number | null {
  if (quantity == null) return null;
  return cleanNumber((quantity * servings) / baseServings);
}

const FRACTIONS: [number, string][] = [
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [3 / 8, "⅜"],
  [1 / 2, "½"],
  [5 / 8, "⅝"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
  [7 / 8, "⅞"],
];

// Enheter där bråk är naturliga (dl, msk …). För vikt och volym i ml/g visas decimaler.
const FRACTION_UNITS = new Set(["dl", "l", "msk", "tsk", "krm", "st", "kopp", "koppar", "klyfta", "klyftor", "knippe", "burk", "burkar", "paket", "nypa", "skivor", "skiva"]);

/** Svensk formatering: decimalkomma och tusentalsavgränsning med hårt mellanslag (2 000). */
function decimal(value: number, maxDecimals: number): string {
  return value.toLocaleString("sv-SE", { maximumFractionDigits: maxDecimals });
}

/**
 * Antal decimaler så att visningen avviker högst ca 0,5 % från det verkliga värdet
 * och en positiv mängd aldrig visas som 0:
 *   ≥ 100 → 0 decimaler (333,33 g → 333), ≥ 10 → 1, ≥ 1 → 2,
 *   < 1 → tre värdesiffror (0,35 · 0,0833 · 0,004).
 */
function decimalsFor(value: number): number {
  if (value >= 100) return 0;
  if (value >= 10) return 1;
  if (value >= 1) return 2;
  return Math.max(2, Math.floor(-Math.log10(value)) + 3);
}

/** "¾", "1½", "⅛", "2", "0,35", "0,0175", "333", "2 000" – läsbart utan att små mängder förvanskas. */
export function formatQuantity(value: number | null, unit: string | null): string {
  if (value == null) return "";
  if (Number.isInteger(value)) return decimal(value, 0);

  const useFractions = unit == null || FRACTION_UNITS.has(unit.toLowerCase());
  if (useFractions) {
    const whole = Math.floor(value);
    const rest = value - whole;
    for (const [frac, glyph] of FRACTIONS) {
      // Bara när bråket är (nästan) exakt – t.ex. 0,3333 för ⅓ – aldrig som avrundning.
      if (Math.abs(rest - frac) < 0.0005) return whole ? `${whole}${glyph}` : glyph;
    }
  }
  return decimal(value, decimalsFor(value));
}

/** Mängd + enhet, t.ex. "1½ dl" eller "" när mängd saknas. */
export function formatAmount(value: number | null, unit: string | null): string {
  const q = formatQuantity(value, unit);
  if (!q) return unit ?? "";
  return unit ? `${q} ${unit}` : q;
}
