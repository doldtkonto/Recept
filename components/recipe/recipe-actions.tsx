"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteRecipe } from "@/app/(site)/recept/[slug]/actions";
import { PenIcon, TrashIcon } from "../icons";

const pill =
  "inline-flex items-center gap-2.5 rounded-full border px-5 py-3 text-[0.78rem] font-medium uppercase tracking-[0.14em] transition-colors disabled:opacity-60";

export function RecipeActions({ id, slug, title, version }: { id: number; slug: string; title: string; version: string }) {
  const [confirming, setConfirming] = useState(false);
  const [deleting, startDelete] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Link href={`/admin/recept/${id}`} className={`${pill} border-line text-cream hover:border-brass/60`}>
        <span className="text-brass">
          <PenIcon size={18} />
        </span>
        Redigera
      </Link>
      {!confirming ? (
        <button type="button" onClick={() => setConfirming(true)} className={`${pill} border-line text-muted hover:border-muted/60 hover:text-cream`}>
          <TrashIcon size={18} />
          Ta bort
        </button>
      ) : (
        <div
          role="alertdialog"
          aria-label={`Ta bort ${title}?`}
          className="flex w-full flex-wrap items-center gap-3 rounded-[var(--radius-card)] border border-brass/40 bg-panel p-4 sm:w-auto sm:rounded-full sm:py-1.5 sm:pl-5 sm:pr-1.5"
        >
          <span className="text-sm text-cream">Ta bort receptet för gott?</span>
          <button type="button" onClick={() => setConfirming(false)} disabled={deleting} className="min-h-11 rounded-full px-4 text-xs uppercase tracking-[0.14em] text-muted hover:text-cream">
            Avbryt
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() =>
              startDelete(async () => {
                setError(null);
                const result = await deleteRecipe(slug, version).catch(() => ({ error: "Ingen anslutning – inget ändrades. Försök igen när du har nät." }));
                if (result?.error) setError(result.error);
              })
            }
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-brass px-4 text-xs font-semibold uppercase tracking-[0.14em] text-brass-light transition-colors hover:bg-brass/15 disabled:opacity-60"
          >
            <TrashIcon size={15} />
            {deleting ? "Tar bort …" : "Ja, ta bort"}
          </button>
        </div>
      )}
      {error ? (
        <p role="alert" className="w-full text-sm text-brass-light">
          {error}
        </p>
      ) : null}
    </div>
  );
}
