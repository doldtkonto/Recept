// Tolkar en egen vara i inköpslistan: "2 dl grädde", "1 1/2 kg potatis", "3 ägg", "tandkräm".
import { parseQuantity } from "./parse-quantity.ts";
import { UNITS } from "./recipe-basics.ts";

export type ParsedItem = { name: string; quantity: number | null; unit: string | null } | { error: string };

const UNIT_SET = new Set(UNITS.map((u) => u.toLocaleLowerCase("sv")));

export function parseShoppingInput(input: string): ParsedItem {
  const words = input.trim().replace(/\s+/g, " ").split(" ").filter(Boolean);
  if (!words.length) return { error: "Skriv vad du vill lägga till." };

  let quantity: number | null = null;
  let used = 0;
  // Blandat tal "1 1/2" eller "1 ½" först, sedan ett enkelt tal.
  for (const n of [2, 1]) {
    if (words.length < n) continue;
    const candidate = words.slice(0, n).join(" ");
    if (!/^[\d.,/½¼¾⅓⅔⅛⅜⅝⅞ ]+$/.test(candidate)) continue;
    const parsed = parseQuantity(candidate);
    if ("value" in parsed && parsed.value != null) {
      quantity = parsed.value;
      used = n;
      break;
    }
    if (n === 1 && "error" in parsed) return { error: parsed.error };
  }

  let unit: string | null = null;
  if (quantity != null && words[used] && UNIT_SET.has(words[used].toLocaleLowerCase("sv").replace(/\.$/, ""))) {
    unit = words[used].toLocaleLowerCase("sv").replace(/\.$/, "");
    used++;
  }

  const name = words.slice(used).join(" ");
  if (!name) return { error: "Skriv vilken vara det gäller, t.ex. 2 dl grädde." };
  if (name.length > 120) return { error: "Namnet är för långt." };
  return { name, quantity, unit };
}
