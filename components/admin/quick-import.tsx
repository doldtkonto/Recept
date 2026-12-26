"use client";

import { useRef, useState } from "react";
import { MAX_RECIPE_TEXT_LENGTH, parseRecipeText } from "@/lib/parse-recipe-text";
import { slugify } from "@/lib/recipe-basics";
import { RecipeForm, type RecipeFormInitial } from "./recipe-form";

const panel = "rounded-[var(--radius-card)] border border-line/70 bg-panel px-5 py-6 sm:p-8";

/** Snabbimport: klistra in recepttext → tolka → granska i det vanliga formuläret → spara. */
export function QuickImport({ allCategories }: { allCategories: string[] }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ initial: RecipeFormInitial; summary: string; missing: string[]; warnings: string[] } | null>(null);
  // Ny nyckel vid varje tolkning, så att formuläret startar om med det nya resultatet.
  const [round, setRound] = useState(0);
  const formTop = useRef<HTMLDivElement>(null);

  function interpret() {
    // En ny tolkning ersätter förhandsgranskningen – och allt du rättat i den.
    if (result && !window.confirm("Tolka texten på nytt? Ändringar du gjort i formuläret nedan ersätts.")) return;
    const parsed = parseRecipeText(text);
    // Taggar blir kategorier; använd befintlig stavning om kategorin redan finns.
    const categories = parsed.categories.map((tag) => {
      const existing = allCategories.find((c) => slugify(c) === slugify(tag));
      return existing ?? tag.charAt(0).toLocaleUpperCase("sv") + tag.slice(1);
    });
    const missing = [
      !parsed.title && "titel",
      !parsed.ingredients.length && "ingredienser",
      !parsed.steps.length && "steg",
    ].filter((m): m is string => Boolean(m));
    setResult({
      initial: {
        title: parsed.title,
        description: parsed.description,
        servings: parsed.servings ?? 4,
        minutes: parsed.minutes,
        difficulty: parsed.difficulty,
        categories,
        imageUrl: null,
        ingredients: parsed.ingredients,
        steps: parsed.steps,
      },
      summary: `Hittade ${parsed.ingredients.length} ${parsed.ingredients.length === 1 ? "ingrediens" : "ingredienser"} och ${parsed.steps.length} steg.`,
      missing,
      warnings: parsed.warnings,
    });
    setRound((r) => r + 1);
    requestAnimationFrame(() => formTop.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  function clear() {
    if (result && !window.confirm("Rensa texten och förhandsgranskningen? Ändringar du gjort i formuläret försvinner.")) return;
    setText("");
    setResult(null);
  }

  return (
    <div className="space-y-6 md:space-y-8">
      <section aria-labelledby="sec-text" className={panel}>
        <label id="sec-text" htmlFor="recipe-text" className="font-serif text-[1.75rem] font-medium leading-none text-cream sm:text-[2rem]">
          Recepttext
        </label>
        <p id="recipe-text-hint" className="mt-2 text-sm text-muted">
          Klistra in ett recept från t.ex. ChatGPT, Claude eller en receptblogg. Titel, portioner, tid, ingredienser och steg plockas ut automatiskt – du granskar och rättar innan
          något sparas.
        </p>
        <textarea
          id="recipe-text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={14}
          maxLength={MAX_RECIPE_TEXT_LENGTH}
          aria-describedby="recipe-text-hint"
          placeholder="Klistra in recepttext här"
          className="mt-5 block w-full resize-y rounded-xl border border-line bg-ink px-3.5 py-3 font-mono text-sm leading-relaxed text-cream outline-none transition-colors placeholder:text-muted/50 focus:border-brass/70"
        />
        <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={clear}
            disabled={!text && !result}
            className="rounded-xl px-5 py-3.5 text-xs uppercase tracking-[0.16em] text-muted hover:text-cream disabled:opacity-40"
          >
            Rensa
          </button>
          <button
            type="button"
            onClick={interpret}
            disabled={!text.trim()}
            className="rounded-xl bg-brass px-8 py-3.5 text-[0.8rem] font-semibold uppercase tracking-[0.16em] text-ink transition-colors hover:bg-brass-light disabled:opacity-60"
          >
            Tolka recept
          </button>
        </div>
      </section>

      <div ref={formTop} className="scroll-mt-6">
        {result ? (
          <>
            <div role="status" className="mb-6 rounded-[var(--radius-card)] border border-brass/50 bg-brass/10 px-5 py-4 text-sm text-cream">
              <p className="font-semibold">Förhandsgranskning – inget är sparat ännu.</p>
              <p className="mt-1">
                {result.summary}
                {result.missing.length ? ` Hittade ingen ${result.missing.join(" eller ")} – fyll i det nedan.` : " Kontrollera fälten och spara."}
              </p>
              {result.warnings.length ? (
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {result.warnings.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              ) : null}
            </div>
            <RecipeForm key={round} initial={result.initial} allCategories={allCategories} />
          </>
        ) : null}
      </div>
    </div>
  );
}
