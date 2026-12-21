// Sammanslagning av varor till inköpslistan.
// Samma vara (normaliserat namn) med samma enhet slås ihop: 2 dl + 3 dl grädde = 5 dl.
// Olika enheter blir separata rader – vi gissar inte omräkningar.
// Avbockade varor rörs inte; behövs varan igen läggs en ny rad till.

export type ShoppingItem = { id: number; nameKey: string; quantity: number | null; unit: string | null; checked: boolean };
export type NewItem = { name: string; quantity: number | null; unit: string | null };

export function nameKey(name: string): string {
  return name.toLocaleLowerCase("sv").normalize("NFC").replace(/\s+/g, " ").trim();
}

export function normalizeUnit(unit: string | null | undefined): string | null {
  const u = unit?.trim().toLocaleLowerCase("sv");
  return u ? u : null;
}

// Tar bort flyttalsbrus utan att avrunda bort små mängder (samma som i quantity.ts).
const round = (n: number) => Number(n.toPrecision(10));

export type ShoppingPlan = {
  updates: { id: number; quantity: number }[];
  inserts: { name: string; nameKey: string; quantity: number | null; unit: string | null }[];
};

export function planShoppingAdditions(existing: ShoppingItem[], additions: NewItem[]): ShoppingPlan {
  // Arbetskopia av ej avbockade rader, plus nya rader som skapas under planeringen.
  type Row = { id?: number; name?: string; nameKey: string; quantity: number | null; unit: string | null; changed: boolean };
  const rows: Row[] = existing.filter((e) => !e.checked).map((e) => ({ ...e, changed: false }));

  for (const add of additions) {
    const key = nameKey(add.name);
    const unit = normalizeUnit(add.unit);
    if (!key) continue;
    const match = rows.find((r) => r.nameKey === key && r.unit === unit);

    if (match && match.quantity != null && add.quantity != null) {
      match.quantity = round(match.quantity + add.quantity);
      match.changed = true;
    } else if (match && match.quantity == null && add.quantity == null) {
      // t.ex. "salt och peppar" – finns redan på listan
    } else {
      rows.push({ name: add.name.trim().replace(/\s+/g, " "), nameKey: key, quantity: add.quantity == null ? null : round(add.quantity), unit, changed: true });
    }
  }

  return {
    updates: rows.filter((r) => r.id != null && r.changed).map((r) => ({ id: r.id!, quantity: r.quantity! })),
    inserts: rows.filter((r) => r.id == null).map((r) => ({ name: r.name!, nameKey: r.nameKey, quantity: r.quantity, unit: r.unit })),
  };
}
