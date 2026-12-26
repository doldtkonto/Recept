"use client";

import { useRouter } from "next/navigation";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { addOwnItem, clearAll, clearChecked, deleteItem, setItemChecked, type ListResult } from "@/app/(site)/inkopslista/actions";
import type { ShoppingRow } from "@/lib/db";
import { textAfterSubmit } from "@/lib/form-sync";
import { newRequestKey } from "@/lib/idempotency";
import { formatQuantity } from "@/lib/quantity";
import { CheckIcon, CloseIcon, ListIcon, PlusIcon, TrashIcon } from "../icons";

type Change = { type: "toggle"; id: number; checked: boolean } | { type: "delete"; id: number } | { type: "clearChecked" } | { type: "clearAll" };

function reduce(items: ShoppingRow[], change: Change): ShoppingRow[] {
  switch (change.type) {
    case "toggle":
      return items.map((i) => (i.id === change.id ? { ...i, checked: change.checked } : i));
    case "delete":
      return items.filter((i) => i.id !== change.id);
    case "clearChecked":
      return items.filter((i) => !i.checked);
    case "clearAll":
      return [];
  }
}

const OFFLINE = "Ingen anslutning – ändringen sparades inte. Försök igen när du har nät.";
// Hur ofta listan hämtas på nytt medan den visas, så att ändringar från andra enheter syns.
const REFRESH_MS = 30_000;

/** Varan så som den visas – servern ändrar bara varor som fortfarande ser likadana ut. */
const seen = (item: ShoppingRow) => ({ id: item.id, quantity: item.quantity, checked: item.checked });

function keptMessage(kept: number) {
  return `${kept} ${kept === 1 ? "vara behölls eftersom den" : "varor behölls eftersom de"} ändrats på en annan enhet.`;
}

function amount(item: ShoppingRow) {
  return [formatQuantity(item.quantity, item.unit), item.unit].filter(Boolean).join(" ");
}

function Row({ item, onToggle, onDelete }: { item: ShoppingRow; onToggle: () => void; onDelete: () => void }) {
  return (
    <li className="flex items-center gap-1 border-b border-line/50 last:border-b-0">
      <label className="flex min-h-[3.75rem] flex-1 cursor-pointer items-center gap-4 py-3 pl-5 sm:pl-6">
        <input type="checkbox" checked={item.checked} onChange={onToggle} className="peer sr-only" />
        <span
          aria-hidden="true"
          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors peer-focus-visible:outline peer-focus-visible:outline-1 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brass ${
            item.checked ? "border-olive bg-olive text-cream" : "border-brass/60 text-transparent"
          }`}
        >
          <CheckIcon size={15} strokeWidth={2.2} />
        </span>
        <span className={`min-w-0 flex-1 text-[1.05rem] leading-snug transition-colors ${item.checked ? "text-muted/70 line-through decoration-muted/50" : "text-cream"}`}>
          {item.name}
        </span>
        <span className={`shrink-0 tabular-nums ${item.checked ? "text-muted/50" : "text-muted"}`}>{amount(item)}</span>
      </label>
      <button
        type="button"
        onClick={onDelete}
        className="mr-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted/70 transition-colors hover:bg-ink hover:text-cream"
        aria-label={`Ta bort ${item.name}`}
      >
        <CloseIcon size={18} />
      </button>
    </li>
  );
}

export function ShoppingList({ items }: { items: ShoppingRow[] }) {
  const [optimistic, apply] = useOptimistic(items, reduce);
  const [, startTransition] = useTransition();
  const [adding, startAdding] = useTransition();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingKey = useRef<{ text: string; key: string } | null>(null);
  const router = useRouter();

  // Hämta listan på nytt regelbundet medan den är öppen, så att ändringar från andra enheter
  // syns. (Vid fokus, återanslutning och bakåt/framåt sköts det av LiveRefresh i layouten.)
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
    };
    const offline = () => setNotice("Du är offline. Ändringar sparas inte förrän du har nät igen.");
    const online = () => setNotice(null);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
    const timer = window.setInterval(refresh, REFRESH_MS);
    return () => {
      window.removeEventListener("online", online);
      window.removeEventListener("offline", offline);
      window.clearInterval(timer);
    };
  }, [router]);

  // Visar ändringen direkt; misslyckas den (t.ex. utan nät) återgår listan automatiskt.
  const run = (change: Change, action: () => Promise<ListResult>) =>
    startTransition(async () => {
      setNotice(null);
      apply(change);
      try {
        const res = await action();
        if (res.error) setNotice(res.error);
        else if (res.kept) setNotice(keptMessage(res.kept));
      } catch {
        setNotice(OFFLINE);
      }
    });

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    // Engångsnyckel: skickas samma text igen (t.ex. efter ett nätverksavbrott) används samma
    // nyckel, så varan läggs aldrig till två gånger även om första försöket gick fram.
    if (pendingKey.current?.text !== text) pendingKey.current = { text, key: newRequestKey() };
    const submitted = pendingKey.current;
    startAdding(async () => {
      try {
        const res = await addOwnItem(submitted.text, submitted.key);
        if (res.error) setError(res.error);
        else {
          // Bara den här sparningens nyckel och text släpps – en vara du hunnit börja skriva behålls.
          if (pendingKey.current === submitted) pendingKey.current = null;
          setError(null);
          setText((current) => textAfterSubmit(current, submitted.text));
        }
      } catch {
        // Texten ligger kvar i fältet så att den kan skickas igen.
        setError("Ingen anslutning – det är oklart om varan sparades. Tryck igen när du har nät; den läggs aldrig till två gånger.");
      }
      inputRef.current?.focus();
    });
  };

  const open = optimistic.filter((i) => !i.checked);
  const checked = optimistic.filter((i) => i.checked);

  return (
    <div className="max-w-2xl">
      <form onSubmit={add} className="relative">
        <label htmlFor="new-item" className="sr-only">
          Lägg till vara
        </label>
        <input
          ref={inputRef}
          id="new-item"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Lägg till, t.ex. 2 dl grädde"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={140}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "new-item-error" : undefined}
          className="block w-full rounded-full border border-line bg-panel py-4 pl-5 pr-16 text-base text-cream outline-none transition-colors placeholder:text-muted/60 focus:border-brass/70"
        />
        <button
          type="submit"
          disabled={adding || !text.trim()}
          className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-brass text-ink transition-colors hover:bg-brass-light disabled:bg-line disabled:text-muted"
          aria-label="Lägg till"
        >
          <PlusIcon size={20} strokeWidth={1.8} />
        </button>
      </form>
      {error ? (
        <p id="new-item-error" role="alert" className="mt-2 pl-5 text-sm text-brass-light">
          {error}
        </p>
      ) : null}

      {notice ? (
        <p role="status" className="mt-4 rounded-[var(--radius-card)] border border-brass/40 bg-panel px-5 py-3 text-sm text-brass-light">
          {notice}
        </p>
      ) : null}

      {optimistic.length === 0 ? (
        <div className="mt-8 flex flex-col items-center rounded-[var(--radius-card)] border border-line/70 bg-panel px-6 py-14 text-center">
          <span className="text-brass">
            <ListIcon size={30} />
          </span>
          <p className="mt-4 font-serif text-2xl text-cream">Listan är tom</p>
          <p className="mt-2 max-w-sm text-sm text-muted">Lägg till ingredienser från ett recept, eller skriv in egna varor ovan.</p>
        </div>
      ) : (
        <>
          <p className="mb-3 mt-8 text-xs uppercase tracking-[0.2em] text-muted" aria-live="polite">
            {open.length ? `${open.length} kvar att handla` : "Allt är handlat"}
          </p>

          {open.length ? (
            <ul className="rounded-[var(--radius-card)] border border-line/70 bg-panel">
              {open.map((item) => (
                <Row
                  key={item.id}
                  item={item}
                  onToggle={() => run({ type: "toggle", id: item.id, checked: true }, () => setItemChecked(seen(item), true))}
                  onDelete={() => run({ type: "delete", id: item.id }, () => deleteItem(seen(item)))}
                />
              ))}
            </ul>
          ) : null}

          {checked.length ? (
            <section aria-labelledby="avbockat" className="mt-8">
              <h2 id="avbockat" className="mb-3 text-xs uppercase tracking-[0.2em] text-muted">
                Avbockat · {checked.length}
              </h2>
              <ul className="rounded-[var(--radius-card)] border border-line/50 bg-panel/60">
                {checked.map((item) => (
                  <Row
                    key={item.id}
                    item={item}
                    onToggle={() => run({ type: "toggle", id: item.id, checked: false }, () => setItemChecked(seen(item), false))}
                    onDelete={() => run({ type: "delete", id: item.id }, () => deleteItem(seen(item)))}
                  />
                ))}
              </ul>
            </section>
          ) : null}

          <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-line/60 pt-6">
            {checked.length ? (
              <button
                type="button"
                onClick={() => {
                  const shown = checked.map(seen);
                  run({ type: "clearChecked" }, () => clearChecked(shown));
                }}
                className="inline-flex items-center gap-2 rounded-full border border-line px-5 py-3 text-xs uppercase tracking-[0.14em] text-cream transition-colors hover:border-brass/60"
              >
                <CheckIcon size={16} />
                Rensa avbockade
              </button>
            ) : null}
            {!confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-2 rounded-full border border-line px-5 py-3 text-xs uppercase tracking-[0.14em] text-muted transition-colors hover:border-muted/60 hover:text-cream"
              >
                <TrashIcon size={16} />
                Töm listan
              </button>
            ) : (
              <div
                role="alertdialog"
                aria-label="Töm hela listan?"
                className="flex w-full flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-brass/40 bg-panel p-4 sm:w-auto sm:rounded-full sm:py-1.5 sm:pl-5 sm:pr-1.5"
              >
                <span className="text-sm text-cream">Ta bort alla {optimistic.length} varor?</span>
                <button type="button" onClick={() => setConfirmClear(false)} className="min-h-11 rounded-full px-4 text-xs uppercase tracking-[0.14em] text-muted hover:text-cream">
                  Avbryt
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmClear(false);
                    // Bara de varor som visas tas bort – inte sådant som en annan enhet nyss lagt till.
                    const shown = optimistic.map(seen);
                    run({ type: "clearAll" }, () => clearAll(shown));
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-brass px-4 text-xs font-semibold uppercase tracking-[0.14em] text-brass-light transition-colors hover:bg-brass/15"
                >
                  <TrashIcon size={15} />
                  Ja, töm listan
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
