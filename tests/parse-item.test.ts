import { describe, expect, it } from "vitest";
import { parseShoppingInput } from "../lib/parse-item.ts";

describe("parseShoppingInput", () => {
  it("mängd, enhet och vara", () => {
    expect(parseShoppingInput("2 dl grädde")).toEqual({ quantity: 2, unit: "dl", name: "grädde" });
    expect(parseShoppingInput("1,5 kg potatis")).toEqual({ quantity: 1.5, unit: "kg", name: "potatis" });
    expect(parseShoppingInput("1 1/2 l mjölk")).toEqual({ quantity: 1.5, unit: "l", name: "mjölk" });
    expect(parseShoppingInput("½ tsk salt")).toEqual({ quantity: 0.5, unit: "tsk", name: "salt" });
    expect(parseShoppingInput("2 DL Grädde")).toEqual({ quantity: 2, unit: "dl", name: "Grädde" });
  });
  it("mängd utan enhet", () => {
    expect(parseShoppingInput("3 ägg")).toEqual({ quantity: 3, unit: null, name: "ägg" });
    expect(parseShoppingInput("2 röda paprikor")).toEqual({ quantity: 2, unit: null, name: "röda paprikor" });
  });
  it("bara vara", () => {
    expect(parseShoppingInput("tandkräm")).toEqual({ quantity: null, unit: null, name: "tandkräm" });
    expect(parseShoppingInput("  dl  ")).toEqual({ quantity: null, unit: null, name: "dl" });
    expect(parseShoppingInput("Kaffe 500 g")).toEqual({ quantity: null, unit: null, name: "Kaffe 500 g" });
  });
  it("fel", () => {
    expect(parseShoppingInput("")).toHaveProperty("error");
    expect(parseShoppingInput("2 dl")).toEqual({ error: "Skriv vilken vara det gäller, t.ex. 2 dl grädde." });
    expect(parseShoppingInput("0 ägg")).toEqual({ error: "Mängden måste vara större än 0" });
  });
});
