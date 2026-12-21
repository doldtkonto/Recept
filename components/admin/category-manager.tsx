"use client";

import { useState, useTransition } from "react";
import { createCategory, deleteCategory, renameCategory } from "@/app/(site)/admin/actions";
import type { CategoryRow } from "@/lib/db";
import { PenIcon, PlusIcon, TrashIcon } from "../icons";

const input =
  "block w-full rounded-xl border border-line bg-ink px-3.5 py-2.5 text-base text-cream outline-none transition-colors placeholder:text-muted/50 focus:border-brass/70";
const OFFLINE = "Ingen anslutning – inget ändrades. Försök igen när du har nät.";

const small = "min-h-11 rounded-full px-3 text-xs uppercase tracking-[0.14em] transition-colors disabled:opacity-60";

function CategoryItem({ category }: { category: CategoryRow }) {
  const [mode, setMode] = useState<"view" | "edit" | "delete">("view");
  const [name, setName] = useState(category.name);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      const res = await renameCategory(category.id, name).catch(() => ({ error: OFFLINE }));
      if (res.error) setError(res.error);
      else {
        setError(null);
        setMode("view");
      }
    });

  return (
    <li className="px-4 py-3.5 sm:px-6">
      {mode === "edit" ? (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`cat-${category.id}`} className="sr-only">
            Nytt namn för {category.name}
          </label>
          <input
            id={`cat-${category.id}`}
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), save())}
            maxLength={40}
            autoFocus
            className={`${input} min-w-0 flex-1 basis-48`}
          />
          <button type="button" onClick={() => { setMode("view"); setName(category.name); setError(null); }} disabled={pending} className={`${small} text-muted hover:text-cream`}>
            Avbryt
          </button>
          <button type="button" onClick={save} disabled={pending} className={`${small} bg-brass font-semibold text-ink hover:bg-brass-light`}>
            {pending ? "Sparar …" : "Spara"}
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate font-serif text-xl text-cream">{category.name}</p>
            <p className="text-xs text-muted">{category.recipeCount === 1 ? "1 recept" : `${category.recipeCount} recept`}</p>
          </div>
          {mode === "delete" ? (
            <div role="alertdialog" aria-label={`Ta bort kategorin ${category.name}?`} className="flex flex-wrap items-center justify-end gap-1">
              <span className="mr-1 hidden text-xs text-muted sm:inline">{category.recipeCount ? "Recepten finns kvar." : "Ta bort?"}</span>
              <button type="button" onClick={() => setMode("view")} disabled={pending} className={`${small} text-muted hover:text-cream`}>
                Avbryt
              </button>
              <button
                type="button"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const res = await deleteCategory(category.id).catch(() => ({ error: OFFLINE }));
                    if (res.error) setError(res.error);
                  })
                }
                className={`${small} inline-flex items-center gap-1.5 border border-brass font-semibold text-brass-light hover:bg-brass/15`}
              >
                <TrashIcon size={14} />
                Ta bort
              </button>
            </div>
          ) : (
            <>
              <button type="button" onClick={() => setMode("edit")} className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-ink hover:text-cream" aria-label={`Byt namn på ${category.name}`} title="Byt namn">
                <PenIcon size={18} />
              </button>
              <button type="button" onClick={() => setMode("delete")} className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-ink hover:text-cream" aria-label={`Ta bort ${category.name}`} title="Ta bort">
                <TrashIcon size={18} />
              </button>
            </>
          )}
        </div>
      )}
      {error ? <p className="mt-2 text-sm text-brass-light">{error}</p> : null}
    </li>
  );
}

export function CategoryManager({ categories }: { categories: CategoryRow[] }) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const add = () =>
    startTransition(async () => {
      const res = await createCategory(name).catch(() => ({ error: OFFLINE }));
      if (res.error) setError(res.error);
      else {
        setError(null);
        setName("");
      }
    });

  return (
    <div className="max-w-2xl space-y-6">
      <div className="rounded-[var(--radius-card)] border border-line/70 bg-panel px-5 py-5 sm:px-6">
        <label htmlFor="new-cat" className="block text-[0.7rem] uppercase tracking-[0.18em] text-muted">
          Ny kategori
        </label>
        <div className="mt-2 flex gap-2.5">
          <input
            id="new-cat"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), add())}
            maxLength={40}
            placeholder="T.ex. Grillat"
            className={input}
          />
          <button
            type="button"
            onClick={add}
            disabled={pending}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brass px-4 text-xs font-semibold uppercase tracking-[0.14em] text-ink hover:bg-brass-light disabled:opacity-60"
          >
            <PlusIcon size={15} />
            Lägg till
          </button>
        </div>
        {error ? <p className="mt-2 text-sm text-brass-light">{error}</p> : null}
      </div>

      {categories.length ? (
        <ul className="divide-y divide-line/60 rounded-[var(--radius-card)] border border-line/70 bg-panel">
          {categories.map((c) => (
            <CategoryItem key={`${c.id}-${c.name}`} category={c} />
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Inga kategorier ännu.</p>
      )}
      <p className="text-xs text-muted">Tar du bort en kategori finns recepten kvar – de tappar bara kategorin.</p>
    </div>
  );
}
