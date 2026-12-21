import type { Metadata } from "next";
import { ListIcon } from "@/components/icons";
import { EmptyState, PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Inköpslista · Min kokbok" };

export default function ShoppingListPage() {
  return (
    <>
      <PageHeader title="Inköpslista" />
      <EmptyState icon={<ListIcon size={30} />} title="Listan är tom" text="Lägg till ingredienser från ett recept eller skriv in egna varor." />
    </>
  );
}
