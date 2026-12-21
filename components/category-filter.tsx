import Link from "next/link";

function href(category: string | undefined, query: string) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (category) params.set("kategori", category);
  const qs = params.toString();
  return qs ? `/?${qs}` : "/";
}

export function CategoryFilter({
  categories,
  active,
  query,
}: {
  categories: { name: string; slug: string }[];
  active?: string;
  query: string;
}) {
  if (!categories.length) return null;
  const chips = [{ name: "Alla", slug: undefined as string | undefined }, ...categories];

  return (
    <nav aria-label="Kategorier" className="-mx-5 sm:mx-0">
      <ul className="flex gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
        {chips.map((c) => {
          const isActive = c.slug === active;
          return (
            <li key={c.slug ?? "alla"} className="shrink-0">
              <Link
                href={href(c.slug, query)}
                scroll={false}
                aria-current={isActive ? "page" : undefined}
                className={`flex min-h-11 items-center rounded-full border px-4 text-sm transition-colors ${
                  isActive ? "border-brass/70 bg-brass/10 text-cream" : "border-line text-muted hover:border-muted/50 hover:text-cream"
                }`}
              >
                {c.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
