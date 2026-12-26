// Kontrast enligt WCAG 2.1 AA för färgpaletten i app/globals.css. Läser färgerna direkt ur filen,
// så att en ändrad färg som ger för låg kontrast upptäcks.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("app/globals.css", "utf8");
const color = (name: string): string => {
  const m = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6})`, "i"));
  if (!m) throw new Error(`--color-${name} saknas`);
  return m[1];
};
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** Färgen fg med genomskinlighet alpha ovanpå bg (som webbläsaren blandar, i sRGB). */
export const over = (fg: string, alpha: number, bg: string) =>
  "#" + rgb(fg).map((c, i) => Math.round(c * alpha + rgb(bg)[i] * (1 - alpha)).toString(16).padStart(2, "0")).join("");
const luminance = (hex: string) => {
  const [r, g, b] = rgb(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const ink = color("ink"), panel = color("panel"), raised = color("panel-raised");
const cream = color("cream"), muted = color("muted"), brass = color("brass"), brassLight = color("brass-light");

// [förgrund, bakgrund, beskrivning] – text som ska läsas (krav 4,5:1).
const text: [string, string, string][] = [
  [cream, ink, "brödtext och rubriker på bakgrunden"],
  [cream, panel, "text i paneler"],
  [cream, raised, "text i upphöjda paneler"],
  [muted, ink, "sekundär text på bakgrunden"],
  [muted, panel, "sekundär text i paneler"],
  [muted, raised, "sekundär text i upphöjda paneler"],
  [brass, ink, "champagnefärgade överrubriker och länkar"],
  [brass, panel, "champagnefärgad text i paneler"],
  [brassLight, ink, "ljus accenttext"],
  [brassLight, panel, "ljus accenttext i paneler"],
  [ink, brass, "knappar: mörk text på champagne"],
  [ink, brassLight, "knappar vid hovring"],
  [cream, over(brass, 0.1, ink), "aktivt kategorival"],
  [cream, over(ink, 0.55, panel), "sökfältet i hero (halvgenomskinligt)"],
  [muted, over(ink, 0.55, panel), "platshållartext i hero-sökfältet"],
  [over(cream, 0.85, ink), ink, "hero-ingress (gräddvit 85 %)"],
];

describe("kontrast (WCAG 2.1 AA)", () => {
  for (const [fg, bg, what] of text) {
    it(`${what}: ${fg} på ${bg}`, () => {
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("champagnefärgade linjer och ramar syns mot bakgrunden (3:1 för grafiska objekt)", () => {
    expect(contrast(over(brass, 0.6, ink), ink)).toBeGreaterThanOrEqual(3);
  });
});
