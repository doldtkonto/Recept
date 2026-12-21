import type { Metadata } from "next";

export const metadata: Metadata = { title: "Logga in · Min kokbok" };

const messages: Record<string, string> = {
  "fel-losenord": "Fel lösenord. Försök igen.",
  "ej-installt": "Inget lösenord är inställt ännu. Kör npm run set-password.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ fel?: string; next?: string }> }) {
  const { fel, next } = await searchParams;
  const error = fel ? (messages[fel] ?? "Något gick fel. Försök igen.") : null;

  return (
    <main className="flex min-h-dvh items-center justify-center px-5">
      <form action="/api/auth/login" method="post" className="w-full max-w-sm rounded-3xl bg-white p-8 shadow-sm ring-1 ring-stone-200">
        <h1 className="font-serif text-3xl text-stone-900">Min kokbok</h1>
        <p className="mt-1 text-stone-500">Logga in för att fortsätta.</p>

        <label htmlFor="password" className="mt-8 block text-sm font-medium text-stone-700">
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
          className="mt-2 block w-full rounded-xl border border-stone-300 bg-stone-50 px-4 py-3 text-base text-stone-900 outline-none focus:border-tomato focus:ring-2 focus:ring-tomato/20"
        />
        {next ? <input type="hidden" name="next" value={next} /> : null}

        {error ? (
          <p id="login-error" role="alert" className="mt-3 text-sm text-tomato">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          className="mt-6 w-full rounded-xl bg-tomato px-4 py-3 text-base font-semibold text-white transition hover:bg-tomato-dark active:scale-[0.99]"
        >
          Logga in
        </button>
      </form>
    </main>
  );
}
