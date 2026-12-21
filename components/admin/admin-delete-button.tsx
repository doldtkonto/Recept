"use client";

import { useState, useTransition } from "react";
import { deleteRecipeFromAdmin } from "@/app/(site)/admin/actions";
import { TrashIcon } from "../icons";

export function AdminDeleteButton({ id, title }: { id: number; title: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink hover:text-cream"
        aria-label={`Ta bort ${title}`}
        title="Ta bort"
      >
        <TrashIcon size={19} />
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label={`Ta bort ${title}?`} className="flex items-center gap-1">
      <button type="button" onClick={() => setConfirming(false)} disabled={pending} className="min-h-11 rounded-full px-3 text-xs uppercase tracking-[0.14em] text-muted hover:text-cream">
        Avbryt
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            setFailed(false);
            await deleteRecipeFromAdmin(id).catch(() => setFailed(true));
          })
        }
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-brass px-3 text-xs font-semibold uppercase tracking-[0.12em] text-brass-light hover:bg-brass/15 disabled:opacity-60"
      >
        <TrashIcon size={14} />
        {pending ? "Tar bort …" : "Ta bort"}
      </button>
      {failed ? (
        <span role="alert" className="text-xs text-brass-light">
          Ingen anslutning
        </span>
      ) : null}
    </div>
  );
}
