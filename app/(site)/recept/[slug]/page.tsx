import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeftIcon, ClockIcon, LevelIcon, ServingsIcon } from "@/components/icons";
import { RecipeImagePlaceholder } from "@/components/recipe-card";
import { CookingMode } from "@/components/recipe/cooking-mode";
import { IngredientsPanel } from "@/components/recipe/ingredients-panel";
import { RecipeActions } from "@/components/recipe/recipe-actions";
import { getRecipe, imageUrl } from "@/lib/db";
import { formatMinutes } from "@/lib/format";

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const recipe = await getRecipe((await params).slug);
  return { title: recipe ? `${recipe.title} · Min matlagning` : "Receptet finns inte · Min matlagning" };
}

export default async function RecipePage({ params }: { params: Params }) {
  const recipe = await getRecipe((await params).slug);
  if (!recipe) notFound();

  const facts = [
    { label: "Tid", value: formatMinutes(recipe.minutes) ?? "–", Icon: ClockIcon },
    { label: "Portioner", value: String(recipe.servings), Icon: ServingsIcon },
    { label: "Svårighet", value: recipe.difficulty ?? "–", Icon: LevelIcon },
  ];

  return (
    <article>
      <Link href="/" className="-my-2 inline-flex min-h-11 items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted transition-colors hover:text-cream">
        <ArrowLeftIcon size={16} />
        Alla recept
      </Link>

      {/* 1. Stor receptbild */}
      <figure className="mt-5 aspect-[4/3] overflow-hidden rounded-[var(--radius-card)] border border-line/60 bg-panel sm:aspect-[16/9] lg:aspect-[21/9]">
        {recipe.imageKey ? (
          <img src={imageUrl(recipe.imageKey)} alt={recipe.title} className="h-full w-full object-cover" fetchPriority="high" />
        ) : (
          <RecipeImagePlaceholder title={recipe.title} />
        )}
      </figure>

      {/* 2. Namn och beskrivning */}
      <header className="mt-9 max-w-3xl md:mt-12">
        {recipe.categories.length ? (
          <p className="text-[0.7rem] uppercase tracking-[0.24em] text-brass">{recipe.categories.map((c) => c.name).join(" · ")}</p>
        ) : null}
        <h1 className="mt-3 font-serif text-[2.75rem] font-medium leading-[1.02] text-cream sm:text-6xl lg:text-7xl">{recipe.title}</h1>
        {recipe.description ? <p className="mt-5 text-[1.05rem] leading-relaxed text-muted md:text-lg">{recipe.description}</p> : null}
      </header>

      {/* 3. Tid, portioner och svårighetsgrad */}
      <dl className="mt-9 grid grid-cols-3 divide-x divide-line/60 rounded-[var(--radius-card)] border border-line/70 bg-panel md:mt-12 md:max-w-2xl">
        {facts.map(({ label, value, Icon }) => (
          <div key={label} className="flex flex-col items-center px-2 py-5 text-center sm:py-6">
            <span className="text-brass">
              <Icon size={21} />
            </span>
            <dt className="mt-2 text-[0.65rem] uppercase tracking-[0.2em] text-muted">{label}</dt>
            <dd className="mt-1 font-serif text-[1.45rem] leading-tight text-cream sm:text-2xl">{value}</dd>
          </div>
        ))}
      </dl>

      {/* Lagningsläge: ren helskärmsvy vid spisen */}
      <div className="mt-6 md:mt-8">
        <CookingMode slug={recipe.slug} title={recipe.title} baseServings={recipe.servings} ingredients={recipe.ingredients} steps={recipe.steps} />
      </div>

      {/* 4–6. Ingredienser (med portioner, kryssrutor, inköpslista) och tillagning */}
      <div className="mt-10 grid gap-8 md:mt-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-10">
        <div className="lg:sticky lg:top-8">
          <IngredientsPanel slug={recipe.slug} baseServings={recipe.servings} ingredients={recipe.ingredients} />
        </div>

        <section aria-labelledby="tillagning" className="rounded-[var(--radius-card)] border border-line/70 bg-panel px-5 py-6 sm:p-8">
          <h2 id="tillagning" className="font-serif text-[1.75rem] font-medium leading-none text-cream sm:text-[2rem]">
            Tillagning
          </h2>
          <ol className="mt-6">
            {recipe.steps.map((step, i) => (
              <li key={i} className="grid grid-cols-[2.25rem_1fr] gap-x-2 border-t border-line/60 py-6 last:pb-0 sm:grid-cols-[3.5rem_1fr]">
                <span aria-hidden="true" className="font-serif text-[2.4rem] leading-[0.9] text-brass">
                  {i + 1}
                </span>
                <p className="text-[1.05rem] leading-[1.75] text-cream/90">
                  <span className="sr-only">Steg {i + 1}: </span>
                  {step}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* 7. Åtgärder */}
      <div className="mt-8 border-t border-line/60 pt-8 md:mt-10">
        <RecipeActions id={recipe.id} slug={recipe.slug} title={recipe.title} version={recipe.version} />
      </div>
    </article>
  );
}
