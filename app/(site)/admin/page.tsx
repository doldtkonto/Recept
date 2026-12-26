import type { Metadata } from "next";
import Link from "next/link";
import { AdminDeleteButton } from "@/components/admin/admin-delete-button";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { BookIcon, PenIcon, PlusIcon } from "@/components/icons";
import { EmptyState, PageHeader } from "@/components/page-header";
import { getAdminRecipes, imageUrl } from "@/lib/db";

export const metadata: Metadata = { title: "Admin · Min kokbok" };

export default async function AdminPage() {
  const recipes = await getAdminRecipes();

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <PageHeader title="Admin" intro="Lägg till, redigera och ta bort recept." />
        <div className="mb-10 flex flex-wrap gap-3 md:mb-14">
          <Link
            href="/admin/recept/snabbimport"
            className="inline-flex items-center gap-2 rounded-xl border border-line px-5 py-3 text-[0.78rem] uppercase tracking-[0.16em] text-cream transition-colors hover:border-brass/60"
          >
            <PenIcon size={17} />
            Snabbimport
          </Link>
          <Link
            href="/admin/recept/ny"
            className="inline-flex items-center gap-2 rounded-xl bg-brass px-5 py-3 text-[0.78rem] font-semibold uppercase tracking-[0.16em] text-ink transition-colors hover:bg-brass-light"
          >
            <PlusIcon size={17} />
            Nytt recept
          </Link>
        </div>
      </div>

      <AdminTabs active="recept" />

      {recipes.length === 0 ? (
        <EmptyState icon={<BookIcon size={30} />} title="Inga recept ännu" text="Börja med att lägga till ditt första recept." />
      ) : (
        <>
          <p className="mb-4 text-xs uppercase tracking-[0.2em] text-muted">{recipes.length} recept</p>
          <ul className="divide-y divide-line/60 rounded-[var(--radius-card)] border border-line/70 bg-panel">
            {recipes.map((r) => (
              <li key={r.id} className="flex items-center gap-4 px-4 py-3.5 sm:px-6">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-line/60 bg-ink sm:h-16 sm:w-20">
                  {r.imageKey ? (
                    <img src={imageUrl(r.imageKey)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span aria-hidden="true" className="flex h-full w-full items-center justify-center font-serif text-2xl italic text-brass/35">
                      {r.title.charAt(0).toLocaleUpperCase("sv")}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <Link href={`/recept/${r.slug}`} className="line-clamp-2 block py-2.5 font-serif text-xl leading-tight text-cream hover:text-brass-light sm:text-2xl">
                    {r.title}
                  </Link>
                  <p className="truncate text-xs uppercase tracking-[0.16em] text-muted">{r.categories.join(" · ") || "Ingen kategori"}</p>
                </div>
                <Link
                  href={`/admin/recept/${r.id}`}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full border border-line px-3.5 text-xs uppercase tracking-[0.14em] text-cream transition-colors hover:border-brass/60"
                >
                  <PenIcon size={15} />
                  <span className="hidden sm:inline">Redigera</span>
                  <span className="sr-only sm:hidden">Redigera {r.title}</span>
                </Link>
                <AdminDeleteButton id={r.id} title={r.title} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
