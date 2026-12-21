"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { addToShoppingList } from "@/app/(site)/recept/[slug]/actions";
import { newRequestKey } from "@/lib/idempotency";
import { formatQuantity, scaleQuantity } from "@/lib/quantity";
import { CheckIcon, ListIcon, MinusIcon, PlusIcon } from "../icons";

type Ingredient = { id: number; quantity: number | null; unit: string | null; name: string };

export function IngredientsPanel({ slug, baseServings, ingredients }: { slug: string; baseServings: number; ingredients: Ingredient[] }) {
  const [servings, setServings] = useState(baseServings);
  const [checked, setChecked] = useState<Set<number>>(() => new Set());
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null);

  const toggle = (id: number) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // Engångsnyckel: ett nytt försök med samma val (t.ex. efter ett nätverksavbrott) skickar samma
  // nyckel, så att servern aldrig lägger till varorna två gånger även om första försöket gick fram.
  const pendingKey = useRef<{ request: string; key: string } | null>(null);

  const addToList = () =>
    startTransition(async () => {
      setMessage(null);
      const ids = checked.size ? [...checked] : null;
      const request = JSON.stringify([slug, servings, ids]);
      if (pendingKey.current?.request !== request) pendingKey.current = { request, key: newRequestKey() };
      const res = await addToShoppingList(slug, servings, ids, pendingKey.current.key).catch(() => ({
        added: 0,
        error: "Ingen anslutning – det är oklart om varorna lades till. Tryck igen när du har nät; de läggs aldrig till två gånger.",
      }));
      if (res.error) {
        setMessage({ text: res.error, error: true });
      } else {
        pendingKey.current = null;
        setMessage({ text: `${res.added} ${res.added === 1 ? "vara tillagd" : "varor tillagda"} i inköpslistan.` });
        setChecked(new Set());
      }
    });

  const stepButton =
    "flex h-11 w-11 items-center justify-center rounded-full border border-line text-cream transition-colors hover:border-brass/70 hover:text-brass disabled:opacity-35 disabled:hover:border-line disabled:hover:text-cream";

  return (
    <section aria-labelledby="ingredienser" className="rounded-[var(--radius-card)] border border-line/70 bg-panel px-5 py-6 sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <h2 id="ingredienser" className="font-serif text-[1.75rem] font-medium leading-none text-cream sm:text-[2rem]">
          Ingredienser
        </h2>
        <div role="group" aria-label="Antal portioner" className="flex items-center gap-3">
          <button type="button" className={stepButton} onClick={() => setServings((s) => Math.max(1, s - 1))} disabled={servings <= 1} aria-label="Färre portioner">
            <MinusIcon size={18} />
          </button>
          <p className="min-w-[5.5rem] text-center text-sm text-muted" aria-live="polite">
            <span className="font-serif text-2xl text-cream">{servings}</span> {servings === 1 ? "portion" : "portioner"}
          </p>
          <button type="button" className={stepButton} onClick={() => setServings((s) => Math.min(100, s + 1))} disabled={servings >= 100} aria-label="Fler portioner">
            <PlusIcon size={18} />
          </button>
        </div>
      </div>

      {servings !== baseServings ? (
        <p className="mt-3 text-xs text-muted">
          Omräknat från {baseServings} portioner ·{" "}
          <button type="button" onClick={() => setServings(baseServings)} className="text-brass underline-offset-4 hover:underline">
            Återställ
          </button>
        </p>
      ) : null}

      <ul className="mt-6 border-t border-line/60">
        {ingredients.map((ing) => {
          const isChecked = checked.has(ing.id);
          const amount = formatQuantity(scaleQuantity(ing.quantity, baseServings, servings), ing.unit);
          return (
            <li key={ing.id} className="border-b border-line/50">
              <label className="flex cursor-pointer items-center gap-4 py-3.5">
                <input type="checkbox" className="peer sr-only" checked={isChecked} onChange={() => toggle(ing.id)} />
                <span
                  aria-hidden="true"
                  className={`flex h-[1.35rem] w-[1.35rem] shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:outline peer-focus-visible:outline-1 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brass ${
                    isChecked ? "border-brass bg-brass text-ink" : "border-brass/45 text-transparent"
                  }`}
                >
                  <CheckIcon size={15} strokeWidth={2.2} />
                </span>
                <span className="w-[5.25rem] shrink-0 tabular-nums text-cream">
                  {amount}
                  {amount && ing.unit ? <span className="text-muted"> {ing.unit}</span> : null}
                  {!amount && ing.unit ? <span className="text-muted">{ing.unit}</span> : null}
                </span>
                <span className="text-cream/90">{ing.name}</span>
              </label>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={addToList}
        disabled={pending}
        className="mt-7 flex w-full items-center justify-center gap-2.5 rounded-xl border border-brass/60 px-4 py-3.5 text-[0.74rem] font-semibold uppercase tracking-[0.1em] text-brass-light sm:text-[0.78rem] sm:tracking-[0.16em] transition-colors hover:bg-brass/10 disabled:opacity-60"
      >
        <ListIcon size={18} />
        {pending ? "Lägger till …" : checked.size ? `Lägg ${checked.size} markerade i inköpslistan` : "Lägg alla i inköpslistan"}
      </button>

      <div aria-live="polite" className="min-h-6">
        {message ? (
          <p className={`mt-3 text-center text-sm ${message.error ? "text-brass-light" : "text-muted"}`}>
            {message.text}{" "}
            {!message.error ? (
              <Link href="/inkopslista" className="text-brass underline-offset-4 hover:underline">
                Visa listan
              </Link>
            ) : null}
          </p>
        ) : null}
      </div>
    </section>
  );
}
