"use client";

// Sista skyddsnätet om något oväntat går fel (t.ex. tappad anslutning mitt i en sidladdning).
// Menyn ligger kvar, och "Försök igen" laddar om innehållet.
export default function SiteError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="flex flex-col items-center py-20 text-center">
      <h1 className="font-serif text-4xl text-cream">Något gick fel</h1>
      <p className="mt-3 max-w-sm text-muted">
        Sidan kunde inte visas. Kontrollera att du har nät och försök igen.
      </p>
      <button
        type="button"
        onClick={() => reset()}
        className="mt-6 inline-flex min-h-11 items-center rounded-full border border-brass px-6 text-xs font-semibold uppercase tracking-[0.18em] text-brass-light hover:bg-brass/15"
      >
        Försök igen
      </button>
    </div>
  );
}
