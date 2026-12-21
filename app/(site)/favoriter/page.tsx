import type { Metadata } from "next";
import { HeartIcon } from "@/components/icons";
import { EmptyState, PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Favoriter · Min kokbok" };

export default function FavoritesPage() {
  return (
    <>
      <PageHeader title="Favoriter" intro="Recepten du återkommer till." />
      <EmptyState icon={<HeartIcon size={30} />} title="Inga favoriter ännu" text="Markera ett recept med hjärtat så samlas det här." />
    </>
  );
}
