"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { enterCookingEntry, isCookingEntry, leaveCookingEntry } from "@/lib/cooking-history";
import { EMPTY_PROGRESS, parseProgress, progressKey, recipeSignature, serializeProgress, type CookingProgress } from "@/lib/cooking-progress";
import { formatQuantity, scaleQuantity } from "@/lib/quantity";
import { createWakeLock, wakeLockMessage, type WakeLockStatus } from "@/lib/wake-lock";
import { CheckIcon, MinusIcon, PlusIcon } from "../icons";

type Ingredient = { id: number; quantity: number | null; unit: string | null; name: string };

type Props = { slug: string; title: string; baseServings: number; ingredients: Ingredient[]; steps: string[] };

function readProgress(slug: string, signature: string): CookingProgress {
  try {
    return parseProgress(window.sessionStorage.getItem(progressKey(slug)), signature);
  } catch {
    return EMPTY_PROGRESS; // t.ex. privat läge där lagringen är avstängd
  }
}

function writeProgress(slug: string, signature: string, progress: CookingProgress) {
  try {
    if (!progress.ingredients.length && !progress.steps.length) window.sessionStorage.removeItem(progressKey(slug));
    else window.sessionStorage.setItem(progressKey(slug), serializeProgress(progress, signature));
  } catch {
    // Går det inte att spara finns bockarna ändå kvar i minnet så länge sidan är öppen.
  }
}

/** Knappen "Lagningsläge" och själva läget: ren helskärmsvy med skärmlås och bockar. */
export function CookingMode({ slug, title, baseServings, ingredients, steps }: Props) {
  const [open, setOpen] = useState(false);
  const [servings, setServings] = useState(baseServings);
  const [progress, setProgress] = useState<CookingProgress>(EMPTY_PROGRESS);
  const [wakeStatus, setWakeStatus] = useState<WakeLockStatus>("av");
  const signature = recipeSignature(ingredients, steps);
  const trigger = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const headingId = useId();

  const dialogRef = useRef<HTMLDivElement>(null);
  /** Satt medan history.back() pågår, så att ett andra tryck på Avsluta/Escape inte backar en gång till. */
  const closing = useRef(false);

  // Sparade bockar läses först i webbläsaren (sessionStorage finns inte på servern).
  // Effekten bara LÄSER – den kan köras flera gånger (t.ex. Reacts dubbelkörning i utvecklingsläge)
  // utan att något skrivs över. Skrivning sker bara när du själv bockar av eller återställer.
  useEffect(() => {
    setProgress(readProgress(slug, signature));
  }, [slug, signature]);

  // Läget följer historiken: öppet exakt när det aktuella historiksteget är lagningslägets.
  // Bakåt stänger, Framåt öppnar igen. Lyssnaren finns kvar även när läget är stängt.
  useEffect(() => {
    const sync = () => setOpen(isCookingEntry(window.history.state));
    sync();
    window.addEventListener("popstate", sync);
    return () => window.removeEventListener("popstate", sync);
  }, []);

  const updateProgress = (update: (p: CookingProgress) => CookingProgress) =>
    setProgress((p) => {
      const next = update(p);
      writeProgress(slug, signature, next);
      return next;
    });

  // Skärmlås medan läget är öppet; släpps när läget stängs eller komponenten försvinner.
  useEffect(() => {
    if (!open) return;
    const lock = createWakeLock(navigator as unknown as Parameters<typeof createWakeLock>[0], document, setWakeStatus);
    void lock.start();
    return () => void lock.stop();
  }, [open]);

  // Medan läget är öppet: ingen scroll bakom, Escape och bakåtknappen stänger, fokus in och ut.
  useEffect(() => {
    if (!open) return;
    closing.current = false;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    // Allt utom läget görs overksamt (inert): Tab, klick och skärmläsare når inte sidan bakom.
    const background = [...document.body.children].filter((el): el is HTMLElement => el instanceof HTMLElement && el !== dialogRef.current && !el.inert);
    for (const el of background) el.inert = true;
    headingRef.current?.focus();

    // Ett eget historiksteg gör att mobilens bakåtknapp stänger läget i stället för att lämna sidan
    // (efter Framåt står vi redan på det och inget nytt läggs till).
    enterCookingEntry(window.history);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const triggerButton = trigger.current;
    return () => {
      window.removeEventListener("keydown", onKey);
      root.style.overflow = previousOverflow;
      for (const el of background) el.inert = false;
      triggerButton?.focus();
    };
  }, [open]);

  function close() {
    if (closing.current) return;
    // Gå tillbaka förbi det egna historiksteget; popstate stänger sedan läget.
    if (leaveCookingEntry(window.history)) closing.current = true;
    else setOpen(false);
  }

  const toggle = (list: "ingredients" | "steps", value: number) =>
    updateProgress((p) => ({ ...p, [list]: p[list].includes(value) ? p[list].filter((v) => v !== value) : [...p[list], value] }));

  const doneIngredients = ingredients.filter((i) => progress.ingredients.includes(i.id)).length;
  const doneSteps = steps.filter((_, i) => progress.steps.includes(i)).length;
  const anyChecked = doneIngredients + doneSteps > 0;
  const status = wakeLockMessage(wakeStatus);

  const row =
    "group flex w-full items-start gap-4 rounded-2xl border px-4 py-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brass sm:px-5 sm:py-5";
  const box = (on: boolean) =>
    `mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 transition-colors ${on ? "border-brass bg-brass text-ink" : "border-brass/60 text-transparent"}`;
  const servingsButton =
    "flex h-12 w-12 items-center justify-center rounded-full border border-line text-cream transition-colors hover:border-brass/70 disabled:opacity-35";

  return (
    <>
      <button
        ref={trigger}
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-12 items-center gap-2.5 rounded-xl bg-brass px-6 py-3 text-[0.8rem] font-semibold uppercase tracking-[0.16em] text-ink transition-colors hover:bg-brass-light"
      >
        <CheckIcon size={18} strokeWidth={2} />
        Lagningsläge
      </button>

      {open
        ? createPortal(
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={headingId} className="fixed inset-0 z-[60] flex flex-col bg-ink text-cream">
          {/* Fast rad överst: titel, status och knappar */}
          <div className="border-b border-line/70 bg-ink px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-8">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2">
              <h2 id={headingId} ref={headingRef} tabIndex={-1} className="min-w-0 basis-full truncate font-serif text-2xl leading-tight outline-none sm:basis-0 sm:flex-1 sm:text-3xl">
                {title}
              </h2>
              <button
                type="button"
                onClick={() => updateProgress(() => EMPTY_PROGRESS)}
                disabled={!anyChecked}
                className="min-h-12 flex-1 rounded-xl border border-line px-3 text-xs sm:flex-none uppercase tracking-[0.12em] text-cream transition-colors hover:border-brass/60 disabled:opacity-35 sm:px-4 sm:tracking-[0.16em]"
              >
                Återställ bockar
              </button>
              <button
                type="button"
                onClick={close}
                className="min-h-12 flex-1 rounded-xl bg-brass px-4 text-xs sm:flex-none font-semibold uppercase tracking-[0.12em] text-ink transition-colors hover:bg-brass-light sm:px-5 sm:tracking-[0.16em]"
              >
                Avsluta
              </button>
            </div>
            <p role="status" className="mx-auto mt-1.5 min-h-5 max-w-6xl text-xs text-muted">
              {status}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(2rem+env(safe-area-inset-bottom))] sm:px-8">
            <div className="mx-auto grid max-w-6xl gap-10 py-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start md:landscape:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:landscape:items-start">
              {/* Ingredienser */}
              <section aria-labelledby={`${headingId}-ing`}>
                <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
                  <h3 id={`${headingId}-ing`} className="font-serif text-3xl leading-none">
                    Ingredienser
                    <span className="ml-3 align-middle font-sans text-sm text-muted">
                      {doneIngredients} av {ingredients.length}
                    </span>
                  </h3>
                  <div role="group" aria-label="Antal portioner" className="flex items-center gap-3">
                    <button type="button" className={servingsButton} onClick={() => setServings((s) => Math.max(1, s - 1))} disabled={servings <= 1} aria-label="Färre portioner">
                      <MinusIcon size={20} />
                    </button>
                    <p className="min-w-[5.5rem] text-center text-sm text-muted" aria-live="polite">
                      <span className="font-serif text-3xl text-cream">{servings}</span> {servings === 1 ? "portion" : "portioner"}
                    </p>
                    <button type="button" className={servingsButton} onClick={() => setServings((s) => Math.min(100, s + 1))} disabled={servings >= 100} aria-label="Fler portioner">
                      <PlusIcon size={20} />
                    </button>
                  </div>
                </div>
                <ul className="mt-5 space-y-2.5">
                  {ingredients.map((ing) => {
                    const on = progress.ingredients.includes(ing.id);
                    const amount = formatQuantity(scaleQuantity(ing.quantity, baseServings, servings), ing.unit);
                    return (
                      <li key={ing.id}>
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggle("ingredients", ing.id)}
                          className={`${row} ${on ? "border-line/40 bg-transparent" : "border-line bg-panel hover:border-brass/50"}`}
                        >
                          <span aria-hidden="true" className={box(on)}>
                            <CheckIcon size={18} strokeWidth={2.4} />
                          </span>
                          <span className={`text-xl leading-relaxed sm:text-2xl ${on ? "text-muted line-through decoration-2" : ""}`}>
                            {amount || ing.unit ? (
                              <span className="font-semibold tabular-nums">
                                {amount}
                                {ing.unit ? `${amount ? " " : ""}${ing.unit}` : ""}{" "}
                              </span>
                            ) : null}
                            {ing.name}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              {/* Steg */}
              <section aria-labelledby={`${headingId}-steps`}>
                <h3 id={`${headingId}-steps`} className="font-serif text-3xl leading-none">
                  Tillagning
                  <span className="ml-3 align-middle font-sans text-sm text-muted">
                    {doneSteps} av {steps.length}
                  </span>
                </h3>
                <ol className="mt-5 space-y-3">
                  {steps.map((step, i) => {
                    const on = progress.steps.includes(i);
                    return (
                      <li key={i}>
                        <button
                          type="button"
                          aria-pressed={on}
                          onClick={() => toggle("steps", i)}
                          className={`${row} ${on ? "border-line/40 bg-transparent" : "border-line bg-panel hover:border-brass/50"}`}
                        >
                          <span aria-hidden="true" className={`w-9 shrink-0 font-serif text-4xl leading-none ${on ? "text-muted" : "text-brass"}`}>
                            {i + 1}
                          </span>
                          <span className={`flex-1 text-xl leading-[1.7] sm:text-2xl sm:leading-[1.65] ${on ? "text-muted line-through decoration-2" : ""}`}>
                            <span className="sr-only">Steg {i + 1}: </span>
                            {step}
                          </span>
                          <span aria-hidden="true" className={box(on)}>
                            <CheckIcon size={18} strokeWidth={2.4} />
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            </div>
          </div>
        </div>,
            document.body,
          )
        : null}
    </>
  );
}
