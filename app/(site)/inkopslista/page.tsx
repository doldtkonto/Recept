import type { Metadata } from "next";
import { ListIcon } from "@/components/icons";
import { EmptyState, PageHeader } from "@/components/page-header";
import { getShoppingList } from "@/lib/db";
import { formatQuantity } from "@/lib/quantity";

export const metadata: Metadata = { title: "Inköpslista · Min kokbok" };

// Enkel visning. Avbockning, egna varor och rensning byggs i inköpslistans steg.
export default async function ShoppingListPage() {
  const items = await getShoppingList();

  return (
    <>
      <PageHeader title="Inköpslista" />
      {items.length === 0 ? (
        <EmptyState icon={<ListIcon size={30} />} title="Listan är tom" text="Lägg till ingredienser från ett recept." />
      ) : (
        <ul className="max-w-2xl rounded-[var(--radius-card)] border border-line/70 bg-panel px-6 sm:px-8">
          {items.map((item) => {
            const q = formatQuantity(item.quantity, item.unit);
            return (
              <li key={item.id} className="flex items-baseline justify-between gap-6 border-b border-line/50 py-4 last:border-b-0">
                <span className={item.checked ? "text-muted line-through" : "text-cream"}>{item.name}</span>
                <span className="shrink-0 tabular-nums text-muted">{[q, item.unit].filter(Boolean).join(" ")}</span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
