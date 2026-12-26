import type { Metadata } from "next";

export const metadata: Metadata = { title: "Logga in · Min matlagning" };

const messages: Record<string, string> = {
  "fel-losenord": "Fel lösenord. Försök igen.",
  "for-manga-forsok": "För många misslyckade försök. Vänta upp till 10 minuter och försök igen.",
  "ej-installt": "Inget lösenord är inställt ännu. Kör npm run set-password.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ fel?: string; next?: string }> }) {
  const { fel, next } = await searchParams;
  const error = fel ? (messages[fel] ?? "Något gick fel. Försök igen.") : null;

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm">
        <div className="text-center">
          <h1 className="font-serif text-5xl font-medium tracking-wide text-cream">Min matlagning</h1>
          <div className="mx-auto mt-5 h-px w-12 bg-brass/70" />
        </div>

        <form action={next ? `/api/auth/login?${new URLSearchParams({ next })}` : "/api/auth/login"} method="post" className="mt-10 rounded-[var(--radius-card)] border border-line/80 bg-panel p-7 sm:p-8">
          <label htmlFor="password" className="block text-[0.75rem] uppercase tracking-[0.18em] text-muted">
            Lösenord
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            autoFocus
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "login-error" : undefined}
            className="mt-3 block w-full rounded-xl border border-line bg-ink px-4 py-3.5 text-base text-cream outline-none transition-colors placeholder:text-muted/50 focus:border-brass/80"
          />
          {next ? <input type="hidden" name="next" value={next} /> : null}

          {error ? (
            <p id="login-error" role="alert" className="mt-3 text-sm text-brass-light">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            className="mt-6 w-full rounded-xl bg-brass px-4 py-3.5 text-[0.8rem] font-semibold uppercase tracking-[0.18em] text-ink transition-colors hover:bg-brass-light"
          >
            Logga in
          </button>
        </form>
      </div>
    </main>
  );
}
