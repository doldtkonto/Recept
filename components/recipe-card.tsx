import Link from "next/link";
import { formatMinutes } from "@/lib/format";
import type { RecipeSummary } from "@/lib/search";
import { imageUrl } from "@/lib/db";
import { ClockIcon, HeartIcon } from "./icons";

/** Diskret platshållare när receptet saknar bild: monogram i en tunn ram. */
export function RecipeImagePlaceholder({ title }: { title: string }) {
  return (
    <div aria-hidden="true" className="relative flex h-full w-full items-center justify-center bg-[radial-gradient(ellipse_at_30%_15%,#302e28_0%,transparent_65%),linear-gradient(160deg,#25241f,#1b1a17)]">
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
      <div className="relative aspect-[4/3] overflow-hidden rounded-[var(--radius-card)] border border-line/60 bg-panel">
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
        {recipe.isFavorite ? (
          <span className="absolute right-3 top-3 rounded-full bg-ink/70 p-2 text-brass backdrop-blur-sm" title="Favorit">
            <HeartIcon filled size={15} />
            <span className="sr-only">Favorit</span>
          </span>
        ) : null}
      </div>

      <div className="mt-4 px-1">
        {categories ? <p className="text-[0.68rem] uppercase tracking-[0.22em] text-brass">{categories}</p> : null}
        <h2 className="mt-1.5 font-serif text-[1.7rem] font-medium leading-[1.1] text-cream transition-colors group-hover:text-brass-light">
          {recipe.title}
        </h2>
        {time ? (
          <p className="mt-2.5 flex items-center gap-1.5 text-sm text-muted">
            <ClockIcon size={15} />
            {time}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
