import Link from "next/link";
import { imageUrl } from "@/lib/db";
import { formatMinutes } from "@/lib/format";
import type { RecipeSummary } from "@/lib/search";
import { ArrowRightIcon, ClockIcon, CutleryIcon } from "../icons";

/** Startsidans utvalda recept (dagens recept, se lib/featured.ts). */
export function FeaturedRecipe({ recipe }: { recipe: RecipeSummary }) {
  const href = `/recept/${recipe.slug}`;
  const time = formatMinutes(recipe.minutes);
  const categories = recipe.categories.map((c) => c.name).join(" · ");

  return (
    <section aria-labelledby="featured-title" className="mt-16 md:mt-24">
      <p className="flex items-center gap-4 text-[0.72rem] font-medium uppercase tracking-[0.32em] text-brass">
        <span aria-hidden="true" className="h-px w-10 bg-brass/60" />
        Utvalt recept
      </p>

      <div className="mt-7 grid gap-8 md:grid-cols-2 md:items-center md:gap-12 lg:grid-cols-12 lg:gap-14">
        {/* Bilden är en extra väg till samma recept: dold för skärmläsare och tangentbord. */}
        <Link href={href} tabIndex={-1} aria-hidden="true" className="group block lg:col-span-7">
          <div className="aspect-[16/10] overflow-hidden rounded-[var(--radius-card)] bg-panel shadow-[0_24px_60px_-30px_rgba(0,0,0,0.95)]">
            {recipe.imageKey ? (
              <img
                src={imageUrl(recipe.imageKey)}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
              />
            ) : null}
          </div>
        </Link>

        <div className="lg:col-span-5">
          <h2 id="featured-title" className="font-serif text-[2.4rem] font-medium leading-[1.05] text-cream md:text-5xl">
            {recipe.title}
          </h2>
          {recipe.description ? <p className="mt-4 line-clamp-4 max-w-md text-base leading-relaxed text-muted">{recipe.description}</p> : null}
          {time || categories ? (
            <p className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-muted">
              {time ? (
                <span className="inline-flex items-center gap-2">
                  <ClockIcon size={17} className="text-brass" />
                  {time}
                </span>
              ) : null}
              {categories ? (
                <span className="inline-flex items-center gap-2">
                  <CutleryIcon size={17} className="text-brass" />
                  {categories}
                </span>
              ) : null}
            </p>
          ) : null}
          <Link
            href={href}
            className="mt-8 inline-flex min-h-11 items-center gap-2.5 border-b border-brass/60 font-serif text-xl text-brass-light transition-colors hover:border-brass-light hover:text-cream"
          >
            Se receptet
            <span className="sr-only">: {recipe.title}</span>
            <ArrowRightIcon size={18} />
          </Link>
        </div>
      </div>
    </section>
  );
}
