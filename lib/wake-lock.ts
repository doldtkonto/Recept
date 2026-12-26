// Håller skärmen tänd i lagningsläget med Screen Wake Lock API.
// Utan React och utan globala objekt, så att logiken kan testas med en låtsad webbläsare.
// Webbläsaren släpper låset själv när fliken/appen döljs; därför begärs det på nytt när
// sidan blir synlig igen, så länge lagningsläget är på. Saknas stöd, eller nekas låset
// (t.ex. vid lågt batteri), rapporteras det bara som status – inget fel kastas.

export type WakeLockStatus =
  /** Läget är av, eller låset har ännu inte hunnit beviljas. */
  | "av"
  /** Skärmen hålls tänd. */
  | "aktiv"
  /** Webbläsaren saknar Screen Wake Lock API. */
  | "stods-inte"
  /** Webbläsaren nekade låset. */
  | "nekad"
  /** Webbläsaren släppte låset medan läget är på; det begärs igen när sidan visas. */
  | "slappt";

export type WakeLockSentinelLike = {
  readonly released: boolean;
  release(): Promise<void>;
  addEventListener(type: "release", listener: () => void): void;
};

export type WakeLockNavigator = {
  wakeLock?: { request(type: "screen"): Promise<WakeLockSentinelLike> };
};

export type WakeLockDocument = {
  readonly visibilityState: string;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
};

export type WakeLockController = {
  /** Slår på: begär låset nu och på nytt varje gång sidan blir synlig. */
  start(): Promise<void>;
  /** Slår av och släpper låset. */
  stop(): Promise<void>;
};

export function createWakeLock(nav: WakeLockNavigator, doc: WakeLockDocument, onStatus: (status: WakeLockStatus) => void): WakeLockController {
  let wanted = false;
  let sentinel: WakeLockSentinelLike | null = null;
  let requesting = false;

  async function acquire() {
    if (!wanted || requesting || (sentinel && !sentinel.released)) return;
    const api = nav.wakeLock;
    if (!api || typeof api.request !== "function") {
      onStatus("stods-inte");
      return;
    }
    // Låset kan bara beviljas för en synlig sida; visibilitychange försöker igen.
    if (doc.visibilityState !== "visible") return;
    requesting = true;
    try {
      const lock = await api.request("screen");
      if (!wanted) {
        // Läget avslutades medan begäran pågick.
        await lock.release().catch(() => {});
        return;
      }
      sentinel = lock;
      lock.addEventListener("release", () => {
        if (sentinel !== lock) return;
        sentinel = null;
        if (wanted) onStatus("slappt");
      });
      onStatus("aktiv");
    } catch {
      if (wanted) onStatus("nekad");
    } finally {
      requesting = false;
    }
  }

  const onVisibility = () => {
    if (doc.visibilityState === "visible") void acquire();
  };

  return {
    async start() {
      if (wanted) return;
      wanted = true;
      doc.addEventListener("visibilitychange", onVisibility);
      await acquire();
    },
    async stop() {
      if (!wanted) return;
      wanted = false;
      doc.removeEventListener("visibilitychange", onVisibility);
      const lock = sentinel;
      sentinel = null;
      onStatus("av");
      if (lock && !lock.released) await lock.release().catch(() => {});
    },
  };
}

/** Text för den diskreta statusraden i lagningsläget (tom när inget behöver sägas). */
export function wakeLockMessage(status: WakeLockStatus): string {
  switch (status) {
    case "aktiv":
      return "Skärmen hålls tänd";
    case "stods-inte":
      return "Skärmlås stöds inte i denna webbläsare";
    case "nekad":
      return "Skärmen kunde inte hållas tänd just nu";
    case "slappt":
      return "Skärmlåset släpptes – det slås på igen när du återvänder hit";
    default:
      return "";
  }
}
