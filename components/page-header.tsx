export function PageHeader({ title, intro }: { title: string; intro?: string }) {
  return (
    <div className="mb-10 md:mb-14">
      <h1 className="font-serif text-[2.6rem] font-medium leading-[1.05] text-cream md:text-6xl">{title}</h1>
      {intro ? <p className="mt-3 max-w-xl text-[0.95rem] text-muted md:text-base">{intro}</p> : null}
    </div>
  );
}

/** Lugnt tomläge för sidor som ännu saknar innehåll. */
export function EmptyState({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius-card)] border border-line/70 bg-panel px-6 py-16 text-center">
      <span className="text-brass">{icon}</span>
      <p className="mt-4 font-serif text-2xl text-cream">{title}</p>
      <p className="mt-2 max-w-sm text-sm text-muted">{text}</p>
    </div>
  );
}
