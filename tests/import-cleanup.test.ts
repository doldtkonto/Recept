import { describe, expect, it } from "vitest";
import { removeReplacedImages, replacedImageKeys } from "../lib/import-cleanup.ts";

describe("städning av ersatta bilder efter import (a4ac7096, 34263f65)", () => {
  const oldKeys = new Map<string, string | null>([
    ["lasagne", "recipes/lasagne-aaaaaaaaaaaa.jpg"],
    ["kladdkaka", "recipes/kladdkaka-bbbbbbbbbbbb.jpg"],
    ["pannkakor", null],
    ["soppa", "recipes/soppa-cccccccccccc.jpg"],
  ]);
  const newKeys = new Map([
    ["lasagne", "recipes/lasagne-111111111111.jpg"],
    ["kladdkaka", "recipes/kladdkaka-222222222222.jpg"],
    ["pannkakor", "recipes/pannkakor-333333333333.jpg"],
    ["soppa", "recipes/soppa-cccccccccccc.jpg"], // samma bild: rörs inte
  ]);
  const replaced = replacedImageKeys(oldKeys, newKeys);

  it("bara bilder som faktiskt ersatts räknas", () => {
    expect(replaced).toEqual(["recipes/lasagne-aaaaaaaaaaaa.jpg", "recipes/kladdkaka-bbbbbbbbbbbb.jpg"]);
  });

  it("ett misslyckat borttagningsförsök rapporteras men stoppar inte resten", () => {
    const deleted: string[] = [];
    const result = removeReplacedImages(replaced, new Set(), (key) => {
      if (key.startsWith("recipes/lasagne")) throw new Error("KV svarar inte");
      deleted.push(key);
    });
    expect(result).toEqual({ removed: ["recipes/kladdkaka-bbbbbbbbbbbb.jpg"], stranded: ["recipes/lasagne-aaaaaaaaaaaa.jpg"], inUse: [], unchecked: [] });
    expect(deleted).toEqual(["recipes/kladdkaka-bbbbbbbbbbbb.jpg"]);
  });

  it("en bild som fortfarande används raderas aldrig", () => {
    const deleted: string[] = [];
    const result = removeReplacedImages(replaced, new Set(["recipes/lasagne-aaaaaaaaaaaa.jpg"]), (key) => deleted.push(key));
    expect(deleted).toEqual(["recipes/kladdkaka-bbbbbbbbbbbb.jpg"]);
    expect(result.inUse).toEqual(["recipes/lasagne-aaaaaaaaaaaa.jpg"]);
  });

  it("misslyckad kontroll: ingenting raderas", () => {
    const deleted: string[] = [];
    const result = removeReplacedImages(replaced, null, (key) => deleted.push(key));
    expect(deleted).toEqual([]);
    expect(result.unchecked).toEqual(replaced);
  });
});
