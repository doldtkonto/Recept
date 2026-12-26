import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MAX_IMAGE_BYTES, checkImage, detectImageType, imageKeyFor } from "../lib/image.ts";

const png = new Uint8Array(readFileSync("tests/fixtures/testbild.png"));
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const webp = new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8 ")]);

describe("bildkontroll", () => {
  it("känner igen JPEG, PNG och WebP på innehållet", () => {
    expect(detectImageType(png)).toEqual({ type: "image/png", ext: "png" });
    expect(detectImageType(jpeg)).toEqual({ type: "image/jpeg", ext: "jpg" });
    expect(detectImageType(webp)).toEqual({ type: "image/webp", ext: "webp" });
  });
  it("avvisar annat innehåll oavsett filnamn", () => {
    expect(checkImage(new TextEncoder().encode("<svg onload=alert(1)></svg>"))).toEqual({ error: "Filen är ingen bild i formatet JPEG, PNG eller WebP." });
    expect(checkImage(new TextEncoder().encode("GIF89a.........."))).toHaveProperty("error");
    expect(checkImage(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0, 0, 0, 0, 0, 0, 0, 0]))).toHaveProperty("error"); // PDF
  });
  it("avvisar tomma och för stora filer", () => {
    expect(checkImage(new Uint8Array())).toEqual({ error: "Bildfilen är tom." });
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(jpeg);
    expect(checkImage(big)).toEqual({ error: "Bilden är för stor (max 8 MB)." });
  });
  it("bildnyckeln innehåller slug och är unik för varje uppladdning (37490477, 0716bf23)", async () => {
    const checked = checkImage(png);
    if ("error" in checked) throw new Error(checked.error);
    const key = await imageKeyFor("lasagne", checked);
    expect(key).toMatch(/^recipes\/lasagne-[0-9a-f]{12}\.png$/);
    // Samma bild sparad två gånger (t.ex. från två enheter) får olika nycklar, så att städningen
    // efter den ena sparningen aldrig kan radera den bild som den andra sparningen använder.
    const keys = new Set(await Promise.all(Array.from({ length: 50 }, () => imageKeyFor("lasagne", checked))));
    expect(keys.size).toBe(50);
  });
});
