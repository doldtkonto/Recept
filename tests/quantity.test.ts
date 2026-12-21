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
    expect(scaleQuantity(1, 3, 1)).toBe(0.3333);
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
