"use client";

import { useState, useTransition } from "react";
import { saveNotes } from "@/app/(site)/recept/[slug]/actions";
import { NoteIcon } from "../icons";

export function NotesPanel({ slug, initialNotes }: { slug: string; initialNotes: string }) {
  const [notes, setNotes] = useState(initialNotes);
  const [draft, setDraft] = useState(initialNotes);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const save = () =>
    startTransition(async () => {
      const res = await saveNotes(slug, draft);
      if (res.error) {
        setError(res.error);
        return;
      }
      setNotes(draft.trim());
      setError(null);
      setEditing(false);
    });

  const textButton = "text-xs uppercase tracking-[0.18em] transition-colors";

  return (
    <section aria-labelledby="anteckningar" className="rounded-[var(--radius-card)] border border-line/70 bg-panel px-5 py-6 sm:p-8">
      <div className="flex items-center justify-between gap-4">
        <h2 id="anteckningar" className="flex items-center gap-2.5 whitespace-nowrap font-serif text-[1.6rem] font-medium leading-none text-cream sm:text-[2rem]">
          <span className="text-brass">
            <NoteIcon size={20} />
          </span>
          Egna anteckningar
        </h2>
        {!editing ? (
          <button
            type="button"
            onClick={() => {
              setDraft(notes);
              setEditing(true);
            }}
            className={`${textButton} text-brass hover:text-brass-light`}
          >
            {notes ? "Redigera" : "Skriv"}
          </button>
        ) : null}
      </div>

      {editing ? (
        <div className="mt-5">
          <label htmlFor="notes" className="sr-only">
            Anteckningar
          </label>
          <textarea
            id="notes"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={5}
            maxLength={5000}
            autoFocus
            placeholder="T.ex. mer vitlök nästa gång, passar med ett rött vin …"
            className="block w-full resize-y rounded-xl border border-line bg-ink px-4 py-3 text-base leading-relaxed text-cream outline-none transition-colors placeholder:text-muted/60 focus:border-brass/70"
          />
          {error ? <p className="mt-2 text-sm text-brass-light">{error}</p> : null}
          <div className="mt-4 flex items-center justify-end gap-6">
            <button type="button" onClick={() => setEditing(false)} disabled={pending} className={`${textButton} text-muted hover:text-cream`}>
              Avbryt
            </button>
            <button
              type="button"
              onClick={save}
              disabled={pending}
              className="rounded-xl bg-brass px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.16em] text-ink transition-colors hover:bg-brass-light disabled:opacity-60"
            >
              {pending ? "Sparar …" : "Spara"}
            </button>
          </div>
        </div>
      ) : notes ? (
        <p className="mt-5 whitespace-pre-line text-[1.02rem] leading-relaxed text-cream/90">{notes}</p>
      ) : (
        <p className="mt-5 font-serif text-xl italic text-muted">Inga anteckningar ännu.</p>
      )}
    </section>
  );
}
