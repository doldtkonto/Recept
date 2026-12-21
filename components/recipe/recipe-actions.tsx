"use client";

import { useState, useTransition } from "react";
import { deleteRecipe, toggleFavorite } from "@/app/(site)/recept/[slug]/actions";
import { HeartIcon, TrashIcon } from "../icons";

const pill =
  "inline-flex items-center gap-2.5 rounded-full border px-5 py-3 text-[0.78rem] font-medium uppercase tracking-[0.14em] transition-colors disabled:opacity-60";

export function RecipeActions({ slug, title, isFavorite }: { slug: string; title: string; isFavorite: boolean }) {
  const [favorite, setFavorite] = useState(isFavorite);
  const [confirming, setConfirming] = useState(false);
  const [favPending, startFav] = useTransition();
  const [deleting, startDelete] = useTransition();

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        aria-pressed={favorite}
        disabled={favPending}
        onClick={() =>
          startFav(async () => {
            setFavorite((f) => !f);
            await toggleFavorite(slug);
          })
        }
        className={`${pill} ${favorite ? "border-brass/70 bg-brass/10 text-cream" : "border-line text-cream hover:border-brass/60"}`}
      >
        <span className="text-brass">
          <HeartIcon size={18} filled={favorite} />
        </span>
        {favorite ? "Favorit" : "Spara som favorit"}
      </button>

      {!confirming ? (
        <button type="button" onClick={() => setConfirming(true)} className={`${pill} border-line text-muted hover:border-muted/60 hover:text-cream`}>
          <TrashIcon size={18} />
          Ta bort
        </button>
      ) : (
        <div role="alertdialog" aria-label={`Ta bort ${title}?`} className="flex flex-wrap items-center gap-3 rounded-full border border-line/70 py-1.5 pl-5 pr-1.5">
          <span className="text-sm text-cream">Ta bort receptet för gott?</span>
          <button type="button" onClick={() => setConfirming(false)} disabled={deleting} className="rounded-full px-4 py-2 text-xs uppercase tracking-[0.14em] text-muted hover:text-cream">
            Avbryt
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={() => startDelete(() => deleteRecipe(slug))}
            className="rounded-full bg-[#7a3b2e] px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-cream transition-colors hover:bg-[#8c4435] disabled:opacity-60"
          >
            {deleting ? "Tar bort …" : "Ja, ta bort"}
          </button>
        </div>
      )}
    </div>
  );
}
