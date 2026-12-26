import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { RecipeForm } from "@/components/admin/recipe-form";
import { ArrowLeftIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { getAllCategories, getRecipeById, imageUrl } from "@/lib/db";

export const metadata: Metadata = { title: "Redigera recept · Min matlagning" };

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [recipe, categories] = await Promise.all([getRecipeById(id), getAllCategories()]);
  if (!recipe) notFound();

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin" className="-my-2 inline-flex min-h-11 items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted hover:text-cream">
        <ArrowLeftIcon size={16} />
        Admin
      </Link>
      <div className="mt-5">
        <PageHeader title="Redigera recept" intro={recipe.title} />
      </div>
      <RecipeForm
        allCategories={categories.map((c) => c.name)}
        initial={{
          id: recipe.id,
          version: recipe.version,
          title: recipe.title,
          description: recipe.description,
          servings: recipe.servings,
          minutes: recipe.minutes,
          difficulty: recipe.difficulty,
          categories: recipe.categories.map((c) => c.name),
          imageUrl: recipe.imageKey ? imageUrl(recipe.imageKey) : null,
          ingredients: recipe.ingredients.map(({ quantity, unit, name }) => ({ quantity, unit, name })),
          steps: recipe.steps,
        }}
      />
    </div>
  );
}
