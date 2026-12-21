// Tillfällig startsida – ersätts av receptlistan i steg 3.
export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-2xl flex-col justify-center gap-6 px-5">
      <h1 className="font-serif text-4xl text-stone-900">Min kokbok</h1>
      <p className="text-stone-600">Du är inloggad. Receptlistan byggs i nästa steg.</p>
      <form action="/api/auth/logout" method="post">
        <button type="submit" className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-100">
          Logga ut
        </button>
      </form>
    </main>
  );
}
