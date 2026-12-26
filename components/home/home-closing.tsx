/** Diskret avslutning på startsidan. */
export function HomeClosing() {
  return (
    <footer className="mt-24 md:mt-32">
      <div className="flex items-center gap-6">
        <span aria-hidden="true" className="hidden h-px flex-1 bg-gradient-to-r from-transparent to-brass/50 sm:block" />
        <p className="flex-1 text-center text-[0.7rem] font-medium uppercase tracking-[0.34em] text-brass sm:flex-none">God mat. Enkelt och inspirerande.</p>
        <span aria-hidden="true" className="hidden h-px flex-1 bg-gradient-to-l from-transparent to-brass/50 sm:block" />
      </div>
      <p className="mt-5 text-center font-serif text-2xl text-cream/90">Min matlagning</p>
    </footer>
  );
}
