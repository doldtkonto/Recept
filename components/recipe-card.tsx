import Link from "next/link";
import { formatMinutes } from "@/lib/format";
import type { RecipeSummary } from "@/lib/search";
import { imageUrl } from "@/lib/db";
import { ClockIcon, CutleryIcon } from "./icons";

/** Diskret platshållare när receptet saknar bild: monogram i en tunn ram. */
export function RecipeImagePlaceholder({ title }: { title: string }) {
  return (
    <div aria-hidden="true" className="relative flex h-full w-full items-center justify-center bg-[radial-gradient(ellipse_at_30%_15%,#33271e_0%,transparent_65%),linear-gradient(160deg,#211a15,#14100d)]">
      <div className="absolute inset-3.5 rounded-[calc(var(--radius-card)-0.6rem)] border border-brass/15" />
      <span className="font-serif text-7xl italic text-brass/30">{title.trim().charAt(0).toLocaleUpperCase("sv")}</span>
    </div>
  );
}

export function RecipeCard({ recipe, priority = false }: { recipe: RecipeSummary; priority?: boolean }) {
  const time = formatMinutes(recipe.minutes);
  const categories = recipe.categories.map((c) => c.name).join(" · ");

  return (
    <Link href={`/recept/${recipe.slug}`} className="group block rounded-[var(--radius-card)]">
      <div className="relative aspect-[4/3] overflow-hidden rounded-[var(--radius-card)] bg-panel shadow-[0_18px_40px_-24px_rgba(0,0,0,0.9)]">
        {recipe.imageKey ? (
          <img
            src={imageUrl(recipe.imageKey)}
            alt=""
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
        ) : (
          <RecipeImagePlaceholder title={recipe.title} />
        )}
      </div>

      <div className="mt-5 px-0.5">
        <h3 className="font-serif text-[1.65rem] font-medium leading-[1.12] text-cream transition-colors group-hover:text-brass-light md:text-[1.75rem]">
          {recipe.title}
        </h3>
        {time || categories ? (
          <p className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
            {time ? (
              <span className="inline-flex items-center gap-1.5">
                <ClockIcon size={16} className="text-brass" />
                {time}
              </span>
            ) : null}
            {categories ? (
              <span className="inline-flex items-center gap-1.5">
                <CutleryIcon size={16} className="text-brass" />
                {categories}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
