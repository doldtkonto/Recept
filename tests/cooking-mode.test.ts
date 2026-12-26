import { describe, expect, it } from "vitest";
import { EMPTY_PROGRESS, parseProgress, recipeSignature, serializeProgress } from "../lib/cooking-progress.ts";
import { createWakeLock, wakeLockMessage, type WakeLockSentinelLike, type WakeLockStatus } from "../lib/wake-lock.ts";

// ---- Låtsad webbläsare ----

class FakeSentinel implements WakeLockSentinelLike {
  released = false;
  private listeners: (() => void)[] = [];
  addEventListener(_type: "release", listener: () => void) {
    this.listeners.push(listener);
  }
  async release() {
    if (this.released) return;
    this.released = true;
    for (const l of this.listeners) l();
  }
}

function fakeBrowser(opts: { supported?: boolean; deny?: boolean } = {}) {
  const sentinels: FakeSentinel[] = [];
  let listeners: (() => void)[] = [];
  const doc = {
    visibilityState: "visible",
    addEventListener: (_t: "visibilitychange", l: () => void) => void listeners.push(l),
    removeEventListener: (_t: "visibilitychange", l: () => void) => void (listeners = listeners.filter((x) => x !== l)),
  };
  const nav =
    opts.supported === false
      ? {}
      : {
          wakeLock: {
            request: async (_type: "screen") => {
              if (opts.deny) throw new DOMException("Nekad", "NotAllowedError");
              const s = new FakeSentinel();
              sentinels.push(s);
              return s;
            },
          },
        };
  const setVisible = async (visible: boolean) => {
    doc.visibilityState = visible ? "visible" : "hidden";
    // Webbläsaren släpper låset själv när sidan döljs.
    if (!visible) for (const s of sentinels) await s.release();
    for (const l of listeners) l();
    await Promise.resolve();
    await Promise.resolve();
  };
  const statuses: WakeLockStatus[] = [];
  return { nav, doc, sentinels, setVisible, statuses, listenerCount: () => listeners.length, onStatus: (s: WakeLockStatus) => statuses.push(s) };
}

describe("createWakeLock", () => {
  it("begär låset vid start och släpper det vid stopp", async () => {
    const b = fakeBrowser();
    const lock = createWakeLock(b.nav, b.doc, b.onStatus);
    await lock.start();
    expect(b.sentinels).toHaveLength(1);
    expect(b.statuses.at(-1)).toBe("aktiv");
    await lock.stop();
    expect(b.sentinels[0].released).toBe(true);
    expect(b.statuses.at(-1)).toBe("av");
    expect(b.listenerCount()).toBe(0);
  });

  it("begär låset igen när sidan blir synlig och läget fortfarande är på", async () => {
    const b = fakeBrowser();
    const lock = createWakeLock(b.nav, b.doc, b.onStatus);
    await lock.start();
    await b.setVisible(false);
    expect(b.statuses.at(-1)).toBe("slappt");
    await b.setVisible(true);
    expect(b.sentinels).toHaveLength(2);
    expect(b.sentinels[1].released).toBe(false);
    expect(b.statuses.at(-1)).toBe("aktiv");
    await lock.stop();
  });

  it("begär inte låset igen efter att läget avslutats", async () => {
    const b = fakeBrowser();
    const lock = createWakeLock(b.nav, b.doc, b.onStatus);
    await lock.start();
    await lock.stop();
    await b.setVisible(false);
    await b.setVisible(true);
    expect(b.sentinels).toHaveLength(1);
    expect(b.statuses.at(-1)).toBe("av");
  });

  it("släpper ett lås som beviljas först efter att läget avslutats", async () => {
    const b = fakeBrowser();
    const lock = createWakeLock(b.nav, b.doc, b.onStatus);
    const starting = lock.start();
    await lock.stop();
    await starting;
    expect(b.sentinels[0].released).toBe(true);
    expect(b.statuses).not.toContain("aktiv");
  });

  it("utan stöd: bara status, inget fel", async () => {
    const b = fakeBrowser({ supported: false });
    const lock = createWakeLock(b.nav, b.doc, b.onStatus);
    await expect(lock.start()).resolves.toBeUndefined();
    expect(b.statuses).toEqual(["stods-inte"]);
    await expect(lock.stop()).resolves.toBeUndefined();
  });

  it("nekat lås: bara status, inget fel", async () => {
    const b = fakeBrowser({ deny: true });
    const lock = createWakeLock(b.nav, b.doc, b.onStatus);
    await expect(lock.start()).resolves.toBeUndefined();
    expect(b.statuses).toEqual(["nekad"]);
  });

  it("väntar med begäran tills sidan är synlig", async () => {
    const b = fakeBrowser();
    b.doc.visibilityState = "hidden";
    const lock = createWakeLock(b.nav, b.doc, b.onStatus);
    await lock.start();
    expect(b.sentinels).toHaveLength(0);
    await b.setVisible(true);
    expect(b.sentinels).toHaveLength(1);
    await lock.stop();
  });

  it("statustexter", () => {
    expect(wakeLockMessage("stods-inte")).toBe("Skärmlås stöds inte i denna webbläsare");
    expect(wakeLockMessage("aktiv")).toBe("Skärmen hålls tänd");
    expect(wakeLockMessage("av")).toBe("");
  });
});

describe("cooking-progress", () => {
  const sig = recipeSignature([4, 5, 6], ["Hacka löken.", "Stek."]);

  it("sparar och läser bockar för samma recept", () => {
    const raw = serializeProgress({ ingredients: [4, 6], steps: [1] }, sig);
    expect(parseProgress(raw, sig)).toEqual({ ingredients: [4, 6], steps: [1] });
  });

  it("ignorerar bockar från en äldre version av receptet", () => {
    const raw = serializeProgress({ ingredients: [4], steps: [0] }, sig);
    expect(parseProgress(raw, recipeSignature([4, 5, 6], ["Hacka löken.", "Stek i smör."]))).toEqual(EMPTY_PROGRESS);
    expect(parseProgress(raw, recipeSignature([4, 5], ["Hacka löken.", "Stek."]))).toEqual(EMPTY_PROGRESS);
  });

  it("tål saknad eller trasig data", () => {
    expect(parseProgress(null, sig)).toEqual(EMPTY_PROGRESS);
    expect(parseProgress("{inte json", sig)).toEqual(EMPTY_PROGRESS);
    expect(parseProgress(JSON.stringify({ v: 1, sig, ingredients: ["x", 2], steps: "nej" }), sig)).toEqual({ ingredients: [2], steps: [] });
  });
});
