import Link from "next/link";
import { CategoryFilter } from "@/components/category-filter";
import { BookIcon } from "@/components/icons";
import { EmptyState, PageHeader } from "@/components/page-header";
import { RecipeCard } from "@/components/recipe-card";
import { SearchField } from "@/components/search-field";
import { getRecipeSummaries, getUsedCategories } from "@/lib/db";
import { filterRecipes, sortByTitle } from "@/lib/search";

type SearchParams = Promise<{ q?: string | string[]; kategori?: string | string[] }>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function RecipesPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const query = first(params.q).trim();
  const category = first(params.kategori) || undefined;

  const [all, categories] = await Promise.all([getRecipeSummaries(), getUsedCategories()]);
  const recipes = sortByTitle(filterRecipes(all, query, category));
  const filtered = Boolean(query || category);

  return (
    <>
      <PageHeader title="Recept" intro="Mina utvalda recept – att laga, dela och återvända till." />

      {all.length === 0 ? (
        <EmptyState icon={<BookIcon size={30} />} title="Inga recept ännu" text="Lägg till ditt första recept under Admin." />
      ) : (
        <>
          <div className="space-y-5 md:space-y-6">
            <div className="max-w-2xl">
              <SearchField initialQuery={query} category={category} />
            </div>
            <CategoryFilter categories={categories} active={category} query={query} />
          </div>

          <p className="mb-6 mt-8 text-xs uppercase tracking-[0.2em] text-muted md:mb-8 md:mt-10" aria-live="polite">
            {filtered ? `${recipes.length} av ${all.length} recept` : `${all.length} recept`}
          </p>

          {recipes.length ? (
            <ul className="grid grid-cols-1 gap-x-7 gap-y-11 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-9 lg:gap-y-14">
              {recipes.map((recipe, i) => (
                <li key={recipe.slug}>
                  <RecipeCard recipe={recipe} priority={i < 3} />
                </li>
              ))}
            </ul>
          ) : (
            <div className="rounded-[var(--radius-card)] border border-line/70 bg-panel px-6 py-14 text-center">
              <p className="font-serif text-2xl text-cream">Inga recept matchar</p>
              <p className="mt-2 text-sm text-muted">Prova ett annat sökord eller en annan kategori.</p>
              <Link href="/" className="mt-6 inline-block text-xs uppercase tracking-[0.2em] text-brass hover:text-brass-light">
                Visa alla recept
              </Link>
            </div>
          )}
        </>
      )}
    </>
  );
}
