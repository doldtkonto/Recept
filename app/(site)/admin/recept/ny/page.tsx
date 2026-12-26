import type { Metadata } from "next";
import Link from "next/link";
import { RecipeForm } from "@/components/admin/recipe-form";
import { ArrowLeftIcon } from "@/components/icons";
import { PageHeader } from "@/components/page-header";
import { getAllCategories } from "@/lib/db";

export const metadata: Metadata = { title: "Nytt recept · Min matlagning" };

export default async function NewRecipePage() {
  const categories = await getAllCategories();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin" className="-my-2 inline-flex min-h-11 items-center gap-2 text-xs uppercase tracking-[0.18em] text-muted hover:text-cream">
        <ArrowLeftIcon size={16} />
        Admin
      </Link>
      <div className="mt-5">
        <PageHeader title="Nytt recept" />
      </div>
      <RecipeForm
        allCategories={categories.map((c) => c.name)}
        initial={{ title: "", description: "", servings: 4, minutes: null, difficulty: null, categories: [], imageUrl: null, ingredients: [], steps: [] }}
      />
    </div>
  );
}
