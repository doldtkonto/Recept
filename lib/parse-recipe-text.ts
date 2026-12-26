// Tolkar inklistrad recepttext (från ChatGPT, Claude eller en receptblogg) till kokbokens
// receptformat. Ren funktion utan beroenden utöver kokbokens egna små hjälpare, så att den
// kan köras direkt i webbläsaren. Resultatet är ett förslag – det visas alltid i det vanliga
// receptformuläret för granskning innan något sparas. Hellre ett tomt fält än en fel gissning.
import { parseQuantity } from "./parse-quantity.ts";
import { DIFFICULTIES, UNITS, type Difficulty } from "./recipe-basics.ts";

export type ParsedIngredient = { quantity: number | null; unit: string | null; name: string };

export type ParsedRecipe = {
  title: string;
  description: string;
  servings: number | null;
  minutes: number | null;
  difficulty: Difficulty | null;
  categories: string[];
  ingredients: ParsedIngredient[];
  steps: string[];
  /** Saker som tolken ändrade och som bör kontrolleras (t.ex. kortade fält). */
  warnings: string[];
};

/** Samma gränser som receptschemat (lib/recipe.ts), så att förhandsgranskningen går att spara. */
const MAX_TITLE = 120;
const MAX_DESCRIPTION = 2000;
const MAX_INGREDIENT_NAME = 120;
const MAX_STEP = 2000;

/** Övre gräns för inklistrad text (tecken). */
export const MAX_RECIPE_TEXT_LENGTH = 30_000;

// ---------- Ingredienser ----------

const UNIT_SET = new Set(UNITS.map((u) => u.toLocaleLowerCase("sv")));
const UNIT_ALIASES: Record<string, string> = {
  gram: "g",
  hekto: "hg",
  kilo: "kg",
  kilogram: "kg",
  milliliter: "ml",
  centiliter: "cl",
  deciliter: "dl",
  liter: "l",
  kryddmått: "krm",
  tesked: "tsk",
  teskedar: "tsk",
  matsked: "msk",
  matskedar: "msk",
  styck: "st",
  stycken: "st",
  förpackning: "förp",
  förpackningar: "förp",
};

function toUnit(word: string): string | null {
  const w = word.toLocaleLowerCase("sv").replace(/\.$/, "");
  if (UNIT_SET.has(w)) return w;
  return UNIT_ALIASES[w] ?? null;
}

const GLYPH = "[½¼¾⅓⅔⅛⅜⅝⅞]";
const QTY = `\\d+\\s+\\d+\\/\\d+|\\d+\\s?${GLYPH}|${GLYPH}|\\d+\\/\\d+|\\d+(?:[.,]\\d+)?`;
const APPROX = "(?:ca\\.?|c:a|cirka|ungefär|omkring)\\s*";
const RANGE_RE = new RegExp(`^(?:${APPROX})?(?:${QTY})\\s*[-–—]\\s*(?:${QTY})(?![\\d/])`, "i");
const LEADING_RE = new RegExp(`^(?:${APPROX})?(${QTY})(?![\\d/])\\s*(.*)$`, "i");

/** Mängd och enhet i början av texten, och det som står efter. */
function parseLeading(text: string): { quantity: number; unit: string | null; rest: string } | null {
  const m = text.match(LEADING_RE);
  if (!m) return null;
  const q = parseQuantity(m[1].replace(/\s+/g, " "));
  if (!("value" in q) || q.value == null) return null;
  let rest = m[2];
  let unit: string | null = null;
  const u = rest.match(/^([\p{L}]+\.?)(?=[\s,;:)]|$)/u);
  if (u) {
    unit = toUnit(u[1]);
    if (unit) rest = rest.slice(u[1].length);
  }
  return { quantity: q.value, unit, rest: rest.trim() };
}

const cleanName = (s: string) => s.replace(/^(?:av\s+|[,:;]\s*)/i, "").trim();

/** Tolkar en ingrediensrad: "2 dl grädde", "500g färs", "Smör: 100 g", "Salt och peppar". */
export function parseIngredientLine(line: string): ParsedIngredient {
  const text = line.trim().replace(/\s+/g, " ");
  // Intervall som "2–3 msk" kan inte lagras som en mängd – behåll texten oförändrad.
  if (RANGE_RE.test(text)) return { quantity: null, unit: null, name: text };

  const lead = parseLeading(text);
  if (lead) {
    const name = cleanName(lead.rest);
    if (name) return { quantity: lead.quantity, unit: lead.unit, name };
    return { quantity: null, unit: null, name: text };
  }

  // Namnet först: "Smör: 100 g", "Mjölk – 3 dl, ljummen".
  const nm = text.match(/^([^:\d][^:]*?)\s*(?::|\s[-–—]\s)\s*(.+)$/);
  if (nm && !RANGE_RE.test(nm[2])) {
    const right = parseLeading(nm[2]);
    if (right) {
      const rest = right.rest;
      const name = rest ? (/^[,(]/.test(rest) ? `${nm[1]}${rest}` : `${nm[1]} ${cleanName(rest)}`) : nm[1];
      return { quantity: right.quantity, unit: right.unit, name: name.trim() };
    }
  }
  return { quantity: null, unit: null, name: text };
}

// ---------- Rader ----------

type Line = {
  /** Texten utan markdown, listmarkör och emoji. */
  text: string;
  /** Originalraden (trimmad). */
  raw: string;
  marker: "bullet" | "number" | null;
  /** Markdown-rubrik (#) eller en rad som bara består av fetstil. */
  heading: boolean;
  blankBefore: boolean;
};

const EMOJI_RE = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu;

function stripInlineMarkdown(s: string): string {
  return s
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/(^|[^\p{L}\d*])\*(?!\s)([^*]+?)\*(?![\p{L}\d*])/gu, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function toLines(input: string): Line[] {
  const lines: Line[] = [];
  let blank = true;
  for (const rawLine of input.replace(/\r\n?/g, "\n").replace(/[\u00a0\t]/g, " ").split("\n")) {
    // "1️⃣ Sätt ugnen …" → "1. Sätt ugnen …", så att numreringen känns igen innan emoji tas bort.
    let t = rawLine
      .replace(/(\d)\u{FE0F}?\u{20E3}/gu, "$1. ")
      .replace(/\u{1F51F}/gu, "10. ")
      .replace(EMOJI_RE, "")
      .trim();
    if (!t || /^([-*_=]\s*){3,}$/.test(t)) {
      blank = true;
      continue;
    }
    const raw = t;
    let heading = false;
    let marker: Line["marker"] = null;
    const h = t.match(/^#{1,6}\s+(.*)$/);
    if (h) {
      heading = true;
      t = h[1];
    }
    const b = t.match(/^(?:[-*•·+▪◦–])\s+(.*)$/);
    const n = t.match(/^(?:\d{1,2}[.)]|steg\s+\d{1,2}\s*[:.)]?)\s+(.*)$/i);
    if (b) {
      marker = "bullet";
      t = b[1];
    } else if (n) {
      marker = "number";
      t = n[1];
    }
    if (/^(\*\*|__)[^*_]+\1:?$/.test(t)) heading = true;
    t = stripInlineMarkdown(t);
    if (!t) {
      blank = true;
      continue;
    }
    lines.push({ text: t, raw, marker, heading, blankBefore: blank });
    blank = false;
  }
  return lines;
}

// ---------- Igenkänning ----------

type Section = "pre" | "ing" | "steps" | "other";

const ING_HEAD = /^(ingredienser|ingrediens|ingredients|du behöver|det här behöver du|detta behöver du|det behöver du)(\s*\(.*\)|\s+(för|till)\s.*)?$/i;
const STEP_HEAD =
  /^(gör så här|gör såhär|så här gör du|så gör du|instruktioner|instruktion|tillagning|tillvägagångssätt|steg för steg|steg|metod|utförande|instructions|directions|method)(\s*\(.*\))?$/i;
const OTHER_HEAD =
  /^(tips|tips och tricks|servering|serveringsförslag|tillbehör|variationer|variation|förvaring|näringsvärde|näringsinnehåll|noteringar|anteckningar|notes|obs|kommentar|kommentarer)(\s*\(.*\))?$/i;

function sectionHeading(text: string): Section | null {
  const t = text.replace(/:\s*$/, "").trim();
  if (t.length > 60) return null;
  if (ING_HEAD.test(t)) return "ing";
  if (STEP_HEAD.test(t)) return "steps";
  if (OTHER_HEAD.test(t)) return "other";
  return null;
}

const INTRO_RE = /^(här (är|kommer|har du)|absolut|självklart|visst|gärna|klart|okej|ok|toppen|perfekt|javisst|vad roligt|god idé|bra val|here('s| is))(?![\p{L}])/iu;
/** Avslutningar som aldrig är en del av receptet. */
const CLOSING_RE = /(smaklig måltid|bon app[eé]tit|lycka till|hoppas (det|du|ni) (smakar|gillar|tycker|får)|trevlig (matlagning|bakning)|happy cooking|^enjoy!?$)/iu;
/** Assistenten som erbjuder mer hjälp – bara när det är en fråga eller assistenten talar om sig själv. */
const OFFER_RE = /^(vill du|säg till|låt mig veta|om du vill|jag kan)(?!\p{L})/iu;

/**
 * Pratrader: "intro" ("Här är ett gott recept!") räknas bara före receptets innehåll;
 * "outro" ("Smaklig måltid!", "Vill du ha förslag på tillbehör?") var som helst.
 * Instruktioner som "Vill du ha mer hetta, tillsätt chili." är inte prat.
 */
function chatterKind(text: string): "intro" | "outro" | null {
  if (text.length > 200) return null;
  if (INTRO_RE.test(text)) return "intro";
  if (CLOSING_RE.test(text)) return "outro";
  if (OFFER_RE.test(text) && (text.includes("?") || /(?<!\p{L})jag(?!\p{L})/iu.test(text))) return "outro";
  return null;
}

/** "Här är ett recept på klassisk kladdkaka:" → "Klassisk kladdkaka". */
function titleFromIntroText(text: string): string {
  const m = text.match(/recept(?:et)?\s+(?:på|för)\s+(.+?)\s*[:!.]*$/iu);
  if (!m) return "";
  const t = m[1].trim();
  return t.charAt(0).toLocaleUpperCase("sv") + t.slice(1);
}

const TAG_RE = /^(taggar|tags|kategori|kategorier|nyckelord)\s*:\s*(.+)$/i;
const HASHTAGS_RE = /^(#[\p{L}\d_-]+[\s,]*)+$/u;

function parseTags(text: string): string[] | null {
  const m = text.match(TAG_RE);
  const list = m ? m[2] : HASHTAGS_RE.test(text) ? text : null;
  if (list == null) return null;
  return list
    .split(/[,;•|·/]|\s+(?=#)/)
    .map((t) => t.replace(/^#/, "").trim())
    .filter((t) => t && t.length <= 40);
}

const DIFF_RE = /^(svårighetsgrad|svårighet|nivå|difficulty)\s*:\s*(\p{L}+)/iu;
const DIFF_MAP: Record<string, Difficulty> = {
  enkel: "Enkel",
  lätt: "Enkel",
  easy: "Enkel",
  medel: "Medel",
  medelsvår: "Medel",
  medium: "Medel",
  avancerad: "Avancerad",
  svår: "Avancerad",
  hard: "Avancerad",
};

const SERV_RE = /(\d+)(?:\s*[-–]\s*\d+)?\s*(?:portioner|portion|port\.?|personer|pers\.?|bitar|servings)(?!\p{L})/iu;
const SERV_LABEL_RE = /(?:portioner|antal portioner|räcker till|serverar|serves|servings)\s*:?\s*(?:ca\.?\s*)?(\d+)/i;

function servingsIn(text: string): number | null {
  const m = text.match(SERV_RE) ?? text.match(SERV_LABEL_RE);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 100 ? n : null;
}

const NUM = "\\d+(?:[.,]\\d+)?";
const HOURS_RE = new RegExp(`(${NUM})(?:\\s*[-–]\\s*(${NUM}))?\\s*(?:timmar|timme|timmer|tim|hours|hour|hrs|h)(?!\\p{L})`, "iu");
const MINS_RE = /(\d+)(?:\s*[-–]\s*(\d+))?\s*(?:minuter|minut|minutes|mins|min)(?!\p{L})/iu;

/** Minuter i ett textavsnitt ("1 tim 15 min" → 75, "15–20 min" → 20), eller null. */
function minutesIn(segment: string): number | null {
  const h = segment.match(HOURS_RE);
  const m = segment.match(MINS_RE);
  if (!h && !m) return null;
  const num = (s: string) => Number(s.replace(",", "."));
  let total = 0;
  if (h) total += num(h[2] ?? h[1]) * 60;
  if (m) total += num(m[2] ?? m[1]);
  return Math.round(total);
}

/** total: hela tiden · generic: "Tid: 45 min" · part: en del, t.ex. förberedelse eller ugnstid. */
type TimeCandidate = { minutes: number; kind: "total" | "generic" | "part" };

function timesIn(text: string): TimeCandidate[] {
  const found: TimeCandidate[] = [];
  // Dela vid avgränsare – men inte vid kommat i "1 timme, 15 minuter", bara före en ny etikett ("…, Total tid: 50 min").
  for (const seg of text.split(/[|·•;]|\s[-–—]\s|,\s(?=[\p{L} ]{2,30}:)/u)) {
    const minutes = minutesIn(seg);
    if (minutes == null) continue;
    const kind = /total|totalt|sammanlagt|allt som allt/i.test(seg)
      ? "total"
      : /förberedelse|tillagning|ugn|arbets|aktiv|vilo|grädd|koktid|stek|prep|cook/i.test(seg)
        ? "part"
        : "generic";
    found.push({ minutes, kind });
  }
  return found;
}

/** Total tid om den anges, annars en allmän tid ("Tid: 45 min"), annars summan av delarna. */
function chooseMinutes(times: TimeCandidate[]): number | null {
  const total = times.find((t) => t.kind === "total") ?? times.find((t) => t.kind === "generic");
  if (total) return total.minutes;
  const parts = times.filter((t) => t.kind === "part");
  return parts.length ? parts.reduce((sum, t) => sum + t.minutes, 0) : null;
}

const META_LABEL_RE =
  /^(tid|total tid|totaltid|tillagningstid|förberedelsetid|förberedelse|tillagning|ugnstid|arbetstid|aktiv tid|vilotid|portioner|antal portioner|antal|serverar|räcker till|time|total time|prep time|prep|cook time|cooking time|cook|servings|serves|yield)\s*:/iu;
const meta = (re: RegExp) => new RegExp(re.source, "giu");
const FILLER_RE = /(?<!\p{L})(ca|cirka|ungefär|tid|total|totalt|och|för|à|a|räcker till|serverar)(?!\p{L})/giu;

/**
 * Rad med bara portioner/tid: "Portioner: 4", "Tid: ca 30 minuter", "4 portioner | 45 min".
 * En rad med annat innehåll ("Pasta carbonara på 20 minuter", "8 bitar kyckling",
 * "1. Grädda i 20 minuter.") är inte metadata.
 */
function isMetaLine(line: Line): boolean {
  const { text } = line;
  if (servingsIn(text) == null && !timesIn(text).length) return false;
  if (META_LABEL_RE.test(text)) return true;
  if (line.marker === "number") return false;
  const rest = text.replace(meta(SERV_RE), " ").replace(meta(HOURS_RE), " ").replace(meta(MINS_RE), " ").replace(FILLER_RE, " ");
  return !/\p{L}{2,}/u.test(rest);
}

/** Underrubriker utan kolon i en ingredienslista: "Till såsen", "Fyllning". */
const PLAIN_SUBHEAD_RE =
  /^((till|för)\s+[\p{L} ]{2,30}|sås|såsen|deg|degen|botten|fyllning|fyllningen|topping|toppingen|garnering|marinad|marinaden|glasyr|glasyren|smet|smeten|kräm|krämen|dressing|dressingen)$/iu;

/** Delar ett för långt steg vid meningsgränser (inget tas bort). */
function splitLongStep(text: string, max = MAX_STEP): string[] {
  if (text.length <= max) return [text];
  // Bara skiljetecken FÖLJT AV mellanslag är meningsgräns – "1.5 dl" och "kl. 18" delas inte.
  const sentences = text.split(/(?<=[.!?])\s+/);
  const out: string[] = [];
  let current = "";
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    const candidate = current ? `${current} ${sentence}` : sentence;
    if (candidate.length <= max) {
      current = candidate;
      continue;
    }
    if (current) out.push(current);
    // En enskild mening längre än gränsen delas vid närmaste mellanslag.
    let rest = sentence;
    while (rest.length > max) {
      const cut = rest.lastIndexOf(" ", max) > 0 ? rest.lastIndexOf(" ", max) : max;
      out.push(rest.slice(0, cut).trim());
      rest = rest.slice(cut).trim();
    }
    current = rest;
  }
  if (current) out.push(current);
  return out;
}

const isSentence = (text: string) => text.length > 100 || (text.split(" ").length >= 8 && /[.!]$/.test(text));

function looksLikeIngredient(line: Line): boolean {
  if (line.marker === "number" || line.text.length > 80 || /[.!]$/.test(line.text)) return false;
  return line.marker === "bullet" || parseLeading(line.text) !== null;
}

const isSubheading = (line: Line) =>
  line.heading || (line.text.length <= 40 && /:$/.test(line.text)) || (line.marker === null && PLAIN_SUBHEAD_RE.test(line.text));

// ---------- Huvudfunktionen ----------

export function parseRecipeText(input: string): ParsedRecipe {
  const lines = toLines(String(input ?? "").slice(0, MAX_RECIPE_TEXT_LENGTH));
  const hasIngHeading = lines.some((l) => sectionHeading(l.text) === "ing");
  const hasStepHeading = lines.some((l) => sectionHeading(l.text) === "steps");

  let section: Section = "pre";
  let title = "";
  let titleLine = "";
  let titleFromIntro = "";
  const warnings: string[] = [];
  const description: string[] = [];
  let servings: number | null = null;
  const times: TimeCandidate[] = [];
  let difficulty: Difficulty | null = null;
  const categories: string[] = [];
  const ingredients: ParsedIngredient[] = [];
  const steps: string[] = [];
  let lastStepMarker: Line["marker"] = null;

  const applyMeta = (text: string) => {
    servings ??= servingsIn(text);
    times.push(...timesIn(text));
  };

  const addStep = (line: Line) => {
    const text = line.text;
    if (steps.length && line.marker === null && !line.blankBefore && lastStepMarker !== null) {
      steps[steps.length - 1] += ` ${text}`;
    } else {
      steps.push(text);
      lastStepMarker = line.marker;
    }
  };

  for (const [index, line] of lines.entries()) {
    const { text } = line;

    const chatter = chatterKind(text);
    if (chatter === "outro" || (chatter === "intro" && section === "pre")) {
      // "Här är ett recept på **Kladdkaka**:" – fetstilen (eller "recept på …") är troligen titeln.
      if (chatter === "intro" && !title) {
        const bold = line.raw.match(/\*\*(.+?)\*\*/);
        titleFromIntro ||= bold ? stripInlineMarkdown(bold[1]) : titleFromIntroText(text);
      }
      continue;
    }
    const tags = parseTags(text);
    if (tags) {
      categories.push(...tags);
      continue;
    }
    const diff = text.match(DIFF_RE);
    if (diff) {
      difficulty ??= DIFF_MAP[diff[2].toLocaleLowerCase("sv")] ?? null;
      continue;
    }
    const heading = sectionHeading(text);
    if (heading) {
      section = heading;
      servings ??= servingsIn(text); // "Ingredienser (4 portioner)"
      continue;
    }
    // Portioner och tid läses bara före receptets innehåll – inte ur stegen eller ur Tips.
    if (section === "pre" && isMetaLine(line)) {
      applyMeta(text);
      continue;
    }

    switch (section) {
      case "pre": {
        if (!title && text.length <= 100 && (line.heading || !looksLikeIngredient(line))) {
          let t = text.replace(/:\s*$/, "").replace(/^recept\s*:\s*/i, "");
          // "Lasagne (4 portioner)" – flytta uppgiften i parentesen till rätt fält.
          const paren = t.match(/\s*\(([^)]*)\)\s*$/);
          if (paren && (servingsIn(paren[1]) != null || timesIn(paren[1]).length)) {
            applyMeta(paren[1]);
            t = t.slice(0, paren.index);
          }
          title = t.trim();
          titleLine = title;
        } else if (!hasIngHeading && looksLikeIngredient(line)) {
          ingredients.push(parseIngredientLine(text));
        } else if (!hasStepHeading && (line.marker === "number" || (ingredients.length > 0 && isSentence(text)))) {
          addStep(line);
        } else if (!line.heading) {
          description.push(text);
        }
        break;
      }
      case "ing": {
        if (isSubheading(line) && parseLeading(text) === null) break; // "Till såsen:", "Till såsen"
        // Utan steg-rubrik: en instruktion ("Vispa äggen.") avslutar ingredienslistan. En kort rad
        // med punkt räknas bara som instruktion om den inte står i en punktlista och ingen senare
        // rad i listan börjar med en mängd – annars är det en ingrediens som "Salt och peppar.".
        const laterIngredient = () => {
          for (const next of lines.slice(index + 1)) {
            if (sectionHeading(next.text)) return false;
            if (parseLeading(next.text) !== null) return true;
          }
          return false;
        };
        const instruction = line.marker === "number" || isSentence(text) || (/[.!]$/.test(text) && line.marker !== "bullet" && !laterIngredient());
        if (!hasStepHeading && instruction && ingredients.length > 0 && parseLeading(text) === null) {
          section = "steps";
          addStep(line);
          break;
        }
        ingredients.push(parseIngredientLine(text));
        break;
      }
      case "steps": {
        if (isSubheading(line) && !/[.!]/.test(text)) break; // "Såsen:"
        addStep(line);
        break;
      }
      case "other":
        break;
    }
  }

  // Titeln kan bära uppgifter ("Kladdkaka för 8 personer", "Pasta på 20 minuter") – används bara om inget annat angavs.
  servings ??= servingsIn(titleLine);
  const minutes = chooseMinutes(times) ?? chooseMinutes(timesIn(titleLine));

  let finalTitle = title || titleFromIntro.replace(/:\s*$/, "");
  if (finalTitle.length > MAX_TITLE) {
    finalTitle = `${finalTitle.slice(0, MAX_TITLE - 1).trimEnd()}…`;
    warnings.push(`Titeln var längre än ${MAX_TITLE} tecken och har kortats.`);
  }
  let finalDescription = description.join("\n");
  if (finalDescription.length > MAX_DESCRIPTION) {
    finalDescription = `${finalDescription.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…`;
    warnings.push(`Beskrivningen var längre än ${MAX_DESCRIPTION} tecken och har kortats.`);
  }
  let shortened = 0;
  const finalIngredients = ingredients.map((i) => {
    if (i.name.length <= MAX_INGREDIENT_NAME) return i;
    shortened++;
    return { ...i, name: `${i.name.slice(0, MAX_INGREDIENT_NAME - 1).trimEnd()}…` };
  });
  if (shortened) warnings.push(`${shortened} ${shortened === 1 ? "ingrediens" : "ingredienser"} hade namn längre än ${MAX_INGREDIENT_NAME} tecken och har kortats.`);
  const finalSteps = steps.flatMap((s) => splitLongStep(s));
  if (finalSteps.length > steps.length) warnings.push(`Steg längre än ${MAX_STEP} tecken har delats upp i flera steg.`);

  const seen = new Set<string>();
  const uniqueCategories = categories.filter((c) => {
    const k = c.toLocaleLowerCase("sv");
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });

  return {
    title: finalTitle,
    description: finalDescription,
    servings,
    minutes: minutes != null && minutes <= 10000 ? minutes : null,
    difficulty: difficulty && (DIFFICULTIES as readonly string[]).includes(difficulty) ? difficulty : null,
    categories: uniqueCategories.slice(0, 10),
    ingredients: finalIngredients,
    steps: finalSteps,
    warnings,
  };
}
