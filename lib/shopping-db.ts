// Lägger till varor i inköpslistan i D1 med samma sammanslagning för
// recept och egna varor (se lib/shopping.ts för reglerna).
import { env } from "cloudflare:workers";
import { planShoppingAdditions, type NewItem, type ShoppingItem } from "./shopping";

export async function addShoppingItems(additions: NewItem[]): Promise<void> {
  const { results } = await env.DB.prepare(`SELECT id, name_key, quantity, unit FROM shopping_items WHERE checked = 0`).all<{
    id: number;
    name_key: string;
    quantity: number | null;
    unit: string | null;
  }>();
  const existing: ShoppingItem[] = results.map((r) => ({ id: r.id, nameKey: r.name_key, quantity: r.quantity, unit: r.unit, checked: false }));
  const plan = planShoppingAdditions(existing, additions);

  const statements = [
    ...plan.updates.map((u) => env.DB.prepare(`UPDATE shopping_items SET quantity = ? WHERE id = ?`).bind(u.quantity, u.id)),
    ...plan.inserts.map((i) =>
      env.DB.prepare(`INSERT INTO shopping_items (name, name_key, quantity, unit) VALUES (?, ?, ?, ?)`).bind(i.name, i.nameKey, i.quantity, i.unit),
    ),
  ];
  if (statements.length) await env.DB.batch(statements);
}
