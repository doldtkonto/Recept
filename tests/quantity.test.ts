import { describe, expect, it } from "vitest";
import { formatAmount, formatQuantity, scaleQuantity } from "../lib/quantity.ts";
import { nameKey, planShoppingAdditions } from "../lib/shopping.ts";

describe("scaleQuantity", () => {
  it("skalar proportionellt", () => {
    expect(scaleQuantity(500, 4, 2)).toBe(250);
    expect(scaleQuantity(2, 4, 6)).toBe(3);
    expect(scaleQuantity(0.75, 6, 12)).toBe(1.5);
  });
  it("oförändrat vid samma portioner och null förblir null", () => {
    expect(scaleQuantity(0.75, 4, 4)).toBe(0.75);
    expect(scaleQuantity(null, 4, 8)).toBeNull();
  });
  it("inget flyttalsbrus", () => {
    expect(scaleQuantity(0.1, 3, 9)).toBe(0.3);
    expect(scaleQuantity(1, 3, 1)).toBe(0.3333333333);
  });
  it("små mängder avrundas aldrig bort", () => {
    expect(scaleQuantity(0.0005, 10, 1)).toBe(0.00005);
    expect(scaleQuantity(0.25, 8, 1)).toBe(0.03125);
  });
  it("tillbaka till ursprunget ger exakt originalet", () => {
    expect(scaleQuantity(scaleQuantity(2.5, 4, 8), 8, 4)).toBe(2.5);
  });
});

describe("formatQuantity", () => {
  it("bråk för köksmått", () => {
    expect(formatQuantity(0.75, "dl")).toBe("¾");
    expect(formatQuantity(1.5, "msk")).toBe("1½");
    expect(formatQuantity(0.3333, "dl")).toBe("⅓");
    expect(formatQuantity(2.6667, "dl")).toBe("2⅔");
    expect(formatQuantity(0.5, null)).toBe("½");
  });
  it("decimaler för vikt", () => {
    expect(formatQuantity(0.75, "kg")).toBe("0,75");
    expect(formatQuantity(333.3333, "g")).toBe("333");
    expect(formatQuantity(12.5, "g")).toBe("12,5");
  });
  it("udda bråk visas som decimaler", () => {
    expect(formatQuantity(0.15, "dl")).toBe("0,15");
    expect(formatQuantity(1.1666666667, "dl")).toBe("1,17");
  });
  it("åttondelar", () => {
    expect(formatQuantity(0.125, "tsk")).toBe("⅛");
    expect(formatQuantity(1.375, "dl")).toBe("1⅜");
  });
  it("bråk används bara när värdet är exakt, aldrig som avrundning", () => {
    expect(formatQuantity(0.26, "tsk")).toBe("0,26"); // inte ¼
    expect(formatQuantity(0.49, "dl")).toBe("0,49"); // inte ½
  });
  it("små mängder visas med tillräcklig precision, aldrig som 0", () => {
    expect(formatQuantity(0.004, "kg")).toBe("0,004");
    expect(formatQuantity(0.0833333333, "tsk")).toBe("0,0833");
    expect(formatQuantity(0.03125, "krm")).toBe("0,0313");
    expect(formatQuantity(0.0175, "kg")).toBe("0,0175");
    expect(formatQuantity(0.35, "dl")).toBe("0,35");
    expect(formatQuantity(0.00005, "kg")).toBe("0,00005");
    expect(formatQuantity(2.5, "g")).toBe("2,5");
  });
  it("visad mängd avviker högst 0,5 % från verkligt värde", () => {
    const parse = (s: string) => {
      const glyphs: Record<string, number> = { "⅛": 1 / 8, "¼": 1 / 4, "⅓": 1 / 3, "⅜": 3 / 8, "½": 1 / 2, "⅝": 5 / 8, "⅔": 2 / 3, "¾": 3 / 4, "⅞": 7 / 8 };
      const m = s.match(/^(\d*)([⅛¼⅓⅜½⅝⅔¾⅞])$/);
      return m ? Number(m[1] || 0) + glyphs[m[2]] : Number(s.replace(/[\s\u00a0]/g, "").replace(",", "."));
    };
    for (const unit of ["g", "dl", "tsk", "kg"]) {
      for (const base of [0.0007, 0.004, 0.03, 0.125, 0.3, 0.75, 1, 1.5, 2.5, 7, 12.5, 50, 333, 800]) {
        for (const [from, to] of [[4, 1], [4, 3], [6, 4], [3, 7], [8, 5], [2, 9]]) {
          const value = scaleQuantity(base, from, to)!;
          const shown = parse(formatQuantity(value, unit));
          expect(shown, `${base} ${unit} ${from}→${to}: ${value} visas som ${formatQuantity(value, unit)}`).toBeGreaterThan(0);
          expect(Math.abs(shown - value) / value).toBeLessThanOrEqual(0.005 + 1e-9);
        }
      }
    }
  });
  it("tusentalsavgränsning med hårt mellanslag", () => {
    expect(formatQuantity(2000, "g")).toBe("2\u00a0000");
    expect(formatQuantity(12500, "g")).toBe("12\u00a0500");
    expect(formatQuantity(1500.5, "g")).toBe("1\u00a0501");
    expect(formatQuantity(999, "g")).toBe("999");
    expect(formatAmount(2000, "g")).toBe("2\u00a0000 g");
  });
  it("heltal och saknad mängd", () => {
    expect(formatQuantity(500, "g")).toBe("500");
    expect(formatQuantity(null, "g")).toBe("");
  });
  it("mängd med enhet", () => {
    expect(formatAmount(1.5, "dl")).toBe("1½ dl");
    expect(formatAmount(3, null)).toBe("3");
    expect(formatAmount(null, null)).toBe("");
  });
});

describe("planShoppingAdditions", () => {
  it("slår ihop samma vara och enhet", () => {
    const plan = planShoppingAdditions(
      [{ id: 1, nameKey: "grädde", quantity: 2, unit: "dl", checked: false }],
      [{ name: "Grädde", quantity: 3, unit: "dl" }],
    );
    expect(plan).toEqual({ updates: [{ id: 1, quantity: 5 }], inserts: [] });
  });
  it("olika enheter blir separata rader", () => {
    const plan = planShoppingAdditions(
      [{ id: 1, nameKey: "smör", quantity: 50, unit: "g", checked: false }],
      [{ name: "smör", quantity: 2, unit: "msk" }],
    );
    expect(plan.updates).toEqual([]);
    expect(plan.inserts).toEqual([{ name: "smör", nameKey: "smör", quantity: 2, unit: "msk" }]);
  });
  it("avbockade varor rörs inte", () => {
    const plan = planShoppingAdditions(
      [{ id: 1, nameKey: "mjölk", quantity: 1, unit: "l", checked: true }],
      [{ name: "mjölk", quantity: 1, unit: "l" }],
    );
    expect(plan).toEqual({ updates: [], inserts: [{ name: "mjölk", nameKey: "mjölk", quantity: 1, unit: "l" }] });
  });
  it("varor utan mängd läggs inte till två gånger", () => {
    const plan = planShoppingAdditions(
      [{ id: 1, nameKey: "salt och peppar", quantity: null, unit: null, checked: false }],
      [{ name: "Salt och  peppar", quantity: null, unit: null }],
    );
    expect(plan).toEqual({ updates: [], inserts: [] });
  });
  it("dubbletter inom samma tillägg slås ihop", () => {
    const plan = planShoppingAdditions([], [
      { name: "gul lök", quantity: 1, unit: "st" },
      { name: "Gul lök", quantity: 2, unit: "st" },
    ]);
    expect(plan.inserts).toEqual([{ name: "gul lök", nameKey: "gul lök", quantity: 3, unit: "st" }]);
  });
  it("enhet jämförs utan hänsyn till versaler", () => {
    const plan = planShoppingAdditions([{ id: 7, nameKey: "mjöl", quantity: 1, unit: "dl", checked: false }], [{ name: "mjöl", quantity: 0.5, unit: "DL" }]);
    expect(plan.updates).toEqual([{ id: 7, quantity: 1.5 }]);
  });
  it("normaliserar namn", () => {
    expect(nameKey("  Röd   Paprika ")).toBe("röd paprika");
  });
});
