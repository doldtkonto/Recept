// Den gemensamma bildstädningen vid borttagning och sparning (2ad11261, 1d5b43e3).
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ used: false, failSelect: false, deleted: [] as string[] }));
vi.mock("cloudflare:workers", () => ({
  env: {
    DB: {
      prepare: () => ({
        bind: () => ({
          first: async () => {
            if (state.failSelect) throw new Error("D1 nere");
            return state.used ? { 1: 1 } : null;
          },
        }),
      }),
    },
    IMAGES: { delete: async (key: string) => void state.deleted.push(key) },
  },
}));

const { deleteImageIfUnused } = await import("../lib/recipe-delete.ts");

describe("deleteImageIfUnused", () => {
  beforeEach(() => {
    Object.assign(state, { used: false, failSelect: false, deleted: [] });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  it("tar bort en bild som inget recept pekar på", async () => {
    await deleteImageIfUnused("recipes/a-aaaaaaaaaaaa.webp");
    expect(state.deleted).toEqual(["recipes/a-aaaaaaaaaaaa.webp"]);
  });
  it("behåller en bild som ett recept pekar på", async () => {
    state.used = true;
    await deleteImageIfUnused("recipes/a-aaaaaaaaaaaa.webp");
    expect(state.deleted).toEqual([]);
  });
  it("behåller bilden och kastar inte när kontrollen misslyckas", async () => {
    state.failSelect = true;
    await expect(deleteImageIfUnused("recipes/a-aaaaaaaaaaaa.webp")).resolves.toBeUndefined();
    expect(state.deleted).toEqual([]);
  });
});

describe("regeln finns bara på ett ställe", () => {
  const files = ["app/(site)/admin/actions.ts", "app/(site)/recept/[slug]/actions.ts"];
  it("båda borttagningsvägarna använder den gemensamma modulen", () => {
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(src, f).toMatch(/import \{ DELETE_CONFLICT_MESSAGE, deleteImageIfUnused \} from "@\/lib\/recipe-delete"/);
      expect(src, f).not.toMatch(/const DELETE_CONFLICT_MESSAGE/);
      expect(src, f).not.toMatch(/WHERE image_key = \?/);
      expect(src, f).not.toMatch(/\bdeleteImage\(/);
    }
  });
});
