import type { Metadata } from "next";
import { AdminTabs } from "@/components/admin/admin-tabs";
import { CategoryManager } from "@/components/admin/category-manager";
import { PageHeader } from "@/components/page-header";
import { getAllCategories } from "@/lib/db";

export const metadata: Metadata = { title: "Kategorier · Min matlagning" };

export default async function CategoriesPage() {
  const categories = await getAllCategories();
  return (
    <>
      <PageHeader title="Admin" intro="Lägg till, byt namn på och ta bort kategorier." />
      <AdminTabs active="kategorier" />
      <CategoryManager categories={categories} />
    </>
  );
}
