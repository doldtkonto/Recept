import { describe, expect, it } from "vitest";
import { removeReplacedImages } from "../lib/import-cleanup.ts";

describe("städning av ersatta bilder efter import (a4ac7096)", () => {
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

  it("ett misslyckat borttagningsförsök rapporteras men stoppar inte resten", () => {
    const deleted: string[] = [];
    const result = removeReplacedImages(oldKeys, newKeys, (key) => {
      if (key.startsWith("recipes/lasagne")) throw new Error("KV svarar inte");
      deleted.push(key);
    });
    expect(result).toEqual({ removed: ["recipes/kladdkaka-bbbbbbbbbbbb.jpg"], stranded: ["recipes/lasagne-aaaaaaaaaaaa.jpg"] });
    expect(deleted).toEqual(["recipes/kladdkaka-bbbbbbbbbbbb.jpg"]);
  });

  it("tar bara bort ersatta bilder", () => {
    const deleted: string[] = [];
    removeReplacedImages(oldKeys, newKeys, (key) => deleted.push(key));
    expect(deleted).toEqual(["recipes/lasagne-aaaaaaaaaaaa.jpg", "recipes/kladdkaka-bbbbbbbbbbbb.jpg"]);
  });
});
