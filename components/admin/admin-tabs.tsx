import Link from "next/link";

export function AdminTabs({ active }: { active: "recept" | "kategorier" }) {
  const tab = (href: string, text: string, on: boolean) => (
    <Link
      href={href}
      aria-current={on ? "page" : undefined}
      className={`relative inline-flex min-h-11 items-center text-xs uppercase tracking-[0.2em] transition-colors ${on ? "text-cream" : "text-muted hover:text-cream"}`}
    >
      {text}
      <span className={`absolute inset-x-0 bottom-0 h-px bg-brass ${on ? "opacity-100" : "opacity-0"}`} />
    </Link>
  );
  return (
    <nav aria-label="Admin" className="mb-8 flex gap-8 border-b border-line/60">
      {tab("/admin", "Recept", active === "recept")}
      {tab("/admin/kategorier", "Kategorier", active === "kategorier")}
    </nav>
  );
}
