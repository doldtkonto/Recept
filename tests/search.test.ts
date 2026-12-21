import { describe, expect, it } from "vitest";
import { formatMinutes } from "../lib/format.ts";
import { filterRecipes, sortByTitle, type RecipeSummary } from "../lib/search.ts";

const r = (title: string, extra: Partial<RecipeSummary> = {}): RecipeSummary => ({
  slug: title.toLowerCase(),
  title,
  description: "",
  minutes: null,
  imageKey: null,
  isFavorite: false,
  categories: [],
  ingredientNames: [],
  ...extra,
});

const recipes = [
  r("Ölbröd", { categories: [{ name: "Bakning", slug: "bakning" }], ingredientNames: ["mörk öl", "vetemjöl"] }),
  r("Lasagne", { description: "Krämig och mustig", categories: [{ name: "Middag", slug: "middag" }], ingredientNames: ["nötfärs"] }),
  r("Laxpasta", { categories: [{ name: "Middag", slug: "middag" }, { name: "Fisk", slug: "fisk" }], ingredientNames: ["lax", "grädde"] }),
];

describe("filterRecipes", () => {
  it("utan sökning och filter visas allt", () => {
    expect(filterRecipes(recipes, "", undefined)).toHaveLength(3);
  });
  it("söker i titel oberoende av versaler, även å/ä/ö", () => {
    expect(filterRecipes(recipes, "ÖLBRÖD", undefined).map((x) => x.title)).toEqual(["Ölbröd"]);
  });
  it("söker i ingredienser, beskrivning och kategori", () => {
    expect(filterRecipes(recipes, "grädde", undefined).map((x) => x.title)).toEqual(["Laxpasta"]);
    expect(filterRecipes(recipes, "krämig", undefined).map((x) => x.title)).toEqual(["Lasagne"]);
    expect(filterRecipes(recipes, "fisk", undefined).map((x) => x.title)).toEqual(["Laxpasta"]);
  });
  it("alla ord måste matcha", () => {
    expect(filterRecipes(recipes, "middag lax", undefined).map((x) => x.title)).toEqual(["Laxpasta"]);
    expect(filterRecipes(recipes, "middag öl", undefined)).toEqual([]);
  });
  it("filtrerar på kategori och kombinerar med sökning", () => {
    expect(filterRecipes(recipes, "", "middag").map((x) => x.title)).toEqual(["Lasagne", "Laxpasta"]);
    expect(filterRecipes(recipes, "färs", "middag").map((x) => x.title)).toEqual(["Lasagne"]);
    expect(filterRecipes(recipes, "", "finns-inte")).toEqual([]);
  });
});

describe("sortByTitle", () => {
  it("sorterar enligt svensk ordning (å, ä, ö sist)", () => {
    const titles = sortByTitle([r("Ölbröd"), r("Äppelkaka"), r("Ålgryta"), r("Zucchini"), r("Apelsin")]).map((x) => x.title);
    expect(titles).toEqual(["Apelsin", "Zucchini", "Ålgryta", "Äppelkaka", "Ölbröd"]);
  });
});

describe("formatMinutes", () => {
  it("formaterar tid", () => {
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(60)).toBe("1 h");
    expect(formatMinutes(90)).toBe("1 h 30 min");
    expect(formatMinutes(null)).toBeNull();
    expect(formatMinutes(0)).toBeNull();
  });
});
