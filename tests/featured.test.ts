import { describe, expect, it } from "vitest";
import { pickFeatured, swedishDayNumber } from "../lib/featured.ts";

const r = (slug: string, imageKey: string | null = `recipes/${slug}-aaaaaaaaaaaa.webp`) => ({ slug, imageKey });
const recipes = [r("gryta"), r("lasagne"), r("pannkakor"), r("soppa", null), r("sallad")];

describe("dagens recept", () => {
  it("samma datum ger alltid samma recept, oavsett tid på dagen och ordning", () => {
    const morning = pickFeatured(recipes, new Date("2026-12-26T06:00:00+01:00"));
    const evening = pickFeatured(recipes, new Date("2026-12-26T23:59:59+01:00"));
    const shuffled = pickFeatured([...recipes].reverse(), new Date("2026-12-26T12:00:00+01:00"));
    expect(morning).not.toBeNull();
    expect(evening).toEqual(morning);
    expect(shuffled).toEqual(morning);
  });

  it("väljer bara recept med bild", () => {
    for (let d = 0; d < 20; d++) {
      const pick = pickFeatured(recipes, new Date(Date.UTC(2026, 0, 1 + d, 12)));
      expect(pick?.imageKey).toBeTruthy();
    }
  });

  it("går igenom alla recept med bild, ett per dag", () => {
    const seen = new Set<string>();
    for (let d = 0; d < 4; d++) seen.add(pickFeatured(recipes, new Date(Date.UTC(2026, 5, 1 + d, 12)))!.slug);
    expect(seen).toEqual(new Set(["gryta", "lasagne", "pannkakor", "sallad"]));
  });

  it("null när inget recept har bild", () => {
    expect(pickFeatured([r("a", null)], new Date())).toBeNull();
    expect(pickFeatured([], new Date())).toBeNull();
  });

  it("byter vid midnatt svensk tid på vintern (UTC+1)", () => {
    const before = swedishDayNumber(new Date("2026-12-26T22:59:59Z")); // 23:59:59 i Sverige
    const after = swedishDayNumber(new Date("2026-12-26T23:00:00Z")); // 00:00 den 27:e
    expect(after - before).toBe(1);
    expect(pickFeatured(recipes, new Date("2026-12-26T22:59:59Z"))).not.toEqual(pickFeatured(recipes, new Date("2026-12-26T23:00:00Z")));
  });

  it("byter vid midnatt svensk tid på sommaren (UTC+2), inte vid midnatt UTC", () => {
    expect(swedishDayNumber(new Date("2026-07-01T21:59:59Z")) + 1).toBe(swedishDayNumber(new Date("2026-07-01T22:00:00Z")));
    expect(swedishDayNumber(new Date("2026-07-01T22:00:00Z"))).toBe(swedishDayNumber(new Date("2026-07-01T23:59:59Z")));
  });

  it("dagarna då sommartid börjar och slutar räknas som en dag var", () => {
    // 29 mars 2026 (23 timmar) och 25 oktober 2026 (25 timmar).
    expect(swedishDayNumber(new Date("2026-03-29T21:59:59Z")) - swedishDayNumber(new Date("2026-03-28T23:00:00Z"))).toBe(0);
    expect(swedishDayNumber(new Date("2026-03-29T22:00:00Z")) - swedishDayNumber(new Date("2026-03-28T23:00:00Z"))).toBe(1);
    expect(swedishDayNumber(new Date("2026-10-25T22:59:59Z")) - swedishDayNumber(new Date("2026-10-24T22:00:00Z"))).toBe(0);
    expect(swedishDayNumber(new Date("2026-10-25T23:00:00Z")) - swedishDayNumber(new Date("2026-10-24T22:00:00Z"))).toBe(1);
  });

  it("årsskiftet", () => {
    expect(swedishDayNumber(new Date("2026-12-31T23:00:00Z")) - swedishDayNumber(new Date("2026-12-31T22:59:59Z"))).toBe(1);
  });
});
