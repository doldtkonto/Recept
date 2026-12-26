import Link from "next/link";
import { CategoryFilter } from "@/components/category-filter";
import { FeaturedRecipe } from "@/components/home/featured-recipe";
import { Hero } from "@/components/home/hero";
import { HomeClosing } from "@/components/home/home-closing";
import { BookIcon } from "@/components/icons";
import { EmptyState } from "@/components/page-header";
import { RecipeCard } from "@/components/recipe-card";
import { SearchField } from "@/components/search-field";
import { getRecipeSummaries, getUsedCategories } from "@/lib/db";
import { pickFeatured } from "@/lib/featured";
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
  // Dagens recept visas bara när man inte söker eller filtrerar: då kommer resultaten direkt.
  const featured = filtered ? null : pickFeatured(all, new Date());

  return (
    <>
      <Hero>
        {all.length ? (
          <>
            <SearchField initialQuery={query} category={category} />
            <CategoryFilter categories={categories} active={category} query={query} />
          </>
        ) : null}
      </Hero>

      {all.length === 0 ? (
        <div className="mt-14">
          <EmptyState icon={<BookIcon size={30} />} title="Inga recept ännu" text="Lägg till ditt första recept under Admin." />
        </div>
      ) : (
        <>
          {featured ? <FeaturedRecipe recipe={featured} /> : null}

          <section aria-labelledby="gallery-title" className={featured ? "mt-20 md:mt-28" : "mt-12 md:mt-16"}>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 md:mb-10">
              <div>
                <p className="flex items-center gap-4 text-[0.72rem] font-medium uppercase tracking-[0.32em] text-brass">
                  <span aria-hidden="true" className="h-px w-10 bg-brass/60" />
                  {filtered ? "Sökresultat" : "Receptsamlingen"}
                </p>
                <h2 id="gallery-title" className="mt-3 font-serif text-[2.2rem] font-medium leading-tight text-cream md:text-[2.75rem]">
                  {filtered ? "Det här hittade vi" : "Alla recept"}
                </h2>
              </div>
              <p className="text-xs uppercase tracking-[0.2em] text-muted" aria-live="polite">
                {filtered ? `${recipes.length} av ${all.length} recept` : `${all.length} recept`}
              </p>
            </div>

            {recipes.length ? (
              <ul className="grid grid-cols-1 gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-3 lg:gap-x-10 lg:gap-y-16">
                {recipes.map((recipe, i) => (
                  <li key={recipe.slug}>
                    <RecipeCard recipe={recipe} priority={!featured && i < 3} />
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-[var(--radius-card)] bg-panel px-6 py-14 text-center">
                <p className="font-serif text-2xl text-cream">Inga recept matchar</p>
                <p className="mt-2 text-sm text-muted">Prova ett annat sökord eller en annan kategori.</p>
                <Link href="/" className="mt-6 inline-block text-xs uppercase tracking-[0.2em] text-brass hover:text-brass-light">
                  Visa alla recept
                </Link>
              </div>
            )}
          </section>
        </>
      )}

      <HomeClosing />
    </>
  );
}
