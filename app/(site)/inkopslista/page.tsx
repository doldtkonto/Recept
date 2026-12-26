import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ShoppingList } from "@/components/shopping/shopping-list";
import { getShoppingList } from "@/lib/db";

export const metadata: Metadata = { title: "Inköpslista · Min matlagning" };

export default async function ShoppingListPage() {
  const items = await getShoppingList();
  return (
    <>
      <PageHeader title="Inköpslista" />
      <ShoppingList items={items} />
    </>
  );
}
