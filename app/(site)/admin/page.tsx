import type { Metadata } from "next";
import { PenIcon } from "@/components/icons";
import { EmptyState, PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Admin · Min kokbok" };

export default function AdminPage() {
  return (
    <>
      <PageHeader title="Admin" intro="Lägg till, redigera och ta bort recept." />
      <EmptyState icon={<PenIcon size={30} />} title="Kommer snart" text="Här kommer du att kunna hantera dina recept och bilder." />
    </>
  );
}
