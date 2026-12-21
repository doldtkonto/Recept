"use client";

import { useState, useTransition } from "react";
import { deleteRecipeFromAdmin } from "@/app/(site)/admin/actions";
import { TrashIcon } from "../icons";

export function AdminDeleteButton({ id, title }: { id: number; title: string }) {
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="flex h-10 w-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-ink hover:text-cream"
        aria-label={`Ta bort ${title}`}
        title="Ta bort"
      >
        <TrashIcon size={19} />
      </button>
    );
  }
  return (
    <div role="alertdialog" aria-label={`Ta bort ${title}?`} className="flex items-center gap-1">
      <button type="button" onClick={() => setConfirming(false)} disabled={pending} className="rounded-full px-3 py-2 text-xs uppercase tracking-[0.14em] text-muted hover:text-cream">
        Avbryt
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(() => deleteRecipeFromAdmin(id))}
        className="inline-flex items-center gap-1.5 rounded-full border border-brass px-3 py-2 text-xs font-semibold uppercase tracking-[0.12em] text-brass-light hover:bg-brass/15 disabled:opacity-60"
      >
        <TrashIcon size={14} />
        {pending ? "Tar bort …" : "Ta bort"}
      </button>
    </div>
  );
}
