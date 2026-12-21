import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex flex-col items-center py-20 text-center">
      <p className="font-serif text-6xl text-brass/60">404</p>
      <h1 className="mt-4 font-serif text-4xl text-cream">Sidan finns inte</h1>
      <p className="mt-3 text-muted">Receptet kan ha tagits bort eller bytt namn.</p>
      <Link href="/" className="mt-6 inline-flex min-h-11 items-center px-2 text-xs uppercase tracking-[0.2em] text-brass hover:text-brass-light">
        Till alla recept
      </Link>
    </div>
  );
}
