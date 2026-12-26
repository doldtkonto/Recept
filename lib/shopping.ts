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

// ---- Atomisk sammanslagning i databasen ----
// Tidigare lästes listan först och skrevs sedan över med nya mängder. Två enheter som lade till
// samtidigt läste samma gamla mängd och skrev över varandras tillägg (förlorad uppdatering).
// Nu räknar databasen själv: "quantity = quantity + …" i samma sats som väljer raden, och allt
// körs i en D1-batch (en transaktion). Inget tillägg kan därför skrivas över av ett annat.
// Reglerna är desamma som i planShoppingAdditions: första ej avbockade rad med samma vara och enhet.

export type Statement = { sql: string; params: (string | number | null)[] };

// Varorna skickas som EN JSON-parameter, så att antalet satser är fast (3) oavsett hur många
// varor som läggs till. Gratisplanen tillåter högst 50 D1-frågor per anrop.
const ITEMS = `WITH a AS (
  SELECT json_extract(value, '$.k') AS k, json_extract(value, '$.u') AS u,
         json_extract(value, '$.q') AS q, json_extract(value, '$.n') AS n
  FROM json_each(?1))`;
// Första ej avbockade rad med samma vara och enhet (samma regel som planShoppingAdditions).
const FIRST_OPEN = `(SELECT x.id FROM shopping_items x WHERE x.name_key = a.k AND x.unit IS a.u AND x.checked = 0 ORDER BY x.id LIMIT 1)`;

/**
 * Engångsnyckel (se lib/idempotency.ts): satserna gör bara något om nyckeln i samma transaktion
 * registrerades av just detta anrop (claim). Ett omskickat anrop blir därmed helt utan verkan.
 */
export type AdditionGuard = { key: string; claim: string };

export function shoppingAdditionStatements(additions: NewItem[], guard?: AdditionGuard): Statement[] {
  // Slå först ihop dubbletter inom samma tillägg (t.ex. lök från två ingrediensrader).
  const { inserts: items } = planShoppingAdditions([], additions);
  if (!items.length) return [];
  const json = JSON.stringify(items.map((i) => ({ k: i.nameKey, u: i.unit, q: i.quantity, n: i.name })));
  if (guard) {
    const owns = ` AND EXISTS (SELECT 1 FROM shopping_requests r WHERE r.request_key = ?2 AND r.claim = ?3)`;
    return shoppingAdditionStatements(additions).map((s) => ({ sql: s.sql.trimEnd() + owns, params: [json, guard.key, guard.claim] }));
  }
  return [
    // 1. Lägg till mängden på befintlig rad – databasen räknar själv, inget kan skrivas över.
    {
      sql: `${ITEMS}
        UPDATE shopping_items SET quantity = ROUND(quantity + (
          SELECT a.q FROM a WHERE a.q IS NOT NULL AND ${FIRST_OPEN} = shopping_items.id), 9)
        WHERE quantity IS NOT NULL
          AND id IN (SELECT ${FIRST_OPEN} FROM a WHERE a.q IS NOT NULL)`,
      params: [json],
    },
    // 2. Ny rad för varor med mängd som inte kunde slås ihop.
    {
      sql: `${ITEMS}
        INSERT INTO shopping_items (name_key, unit, quantity, name)
        SELECT a.k, a.u, a.q, a.n FROM a
        WHERE a.q IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM shopping_items y WHERE y.id = ${FIRST_OPEN} AND y.quantity IS NOT NULL)`,
      params: [json],
    },
    // 3. Varor utan mängd ("salt och peppar") läggs bara till om de inte redan står på listan.
    {
      sql: `${ITEMS}
        INSERT INTO shopping_items (name_key, unit, quantity, name)
        SELECT a.k, a.u, NULL, a.n FROM a
        WHERE a.q IS NULL
          AND NOT EXISTS (SELECT 1 FROM shopping_items y WHERE y.id = ${FIRST_OPEN} AND y.quantity IS NULL)`,
      params: [json],
    },
  ];
}

// ---- Skydd mot att ändra eller radera något som ändrats på en annan enhet ----
// Klienten skickar med raden så som den visades (id + mängd + avbockad). En ändring görs bara om
// raden fortfarande har samma mängd och samma bock; har en annan enhet lagt till mer av varan
// eller bockat av/på den under tiden rörs den inte.

/** checked: om varan var avbockad när den visades (saknas = kontrolleras inte, äldre klienter). */
export type SeenItem = { id: number; quantity: number | null; checked?: boolean };

/** Validerar det klienten skickar (serverfunktioner tar emot godtycklig indata). */
export function parseSeen(input: unknown, max = 2000): SeenItem[] | null {
  if (!Array.isArray(input) || input.length > max) return null;
  const out: SeenItem[] = [];
  for (const x of input) {
    if (!x || typeof x !== "object") return null;
    const { id, quantity, checked } = x as Record<string, unknown>;
    if (!Number.isSafeInteger(id)) return null;
    if (quantity !== null && (typeof quantity !== "number" || !Number.isFinite(quantity))) return null;
    if (checked !== undefined && typeof checked !== "boolean") return null;
    out.push({ id: id as number, quantity: quantity as number | null, ...(checked === undefined ? {} : { checked }) });
  }
  return out;
}

/** SQL för att ta bort de visade varor som inte ändrats sedan de visades (en sats, valfritt antal varor). */
export function guardedDeleteStatement(items: SeenItem[], onlyChecked: boolean): Statement {
  return {
    sql: `DELETE FROM shopping_items WHERE EXISTS (
            SELECT 1 FROM json_each(?1) j
            WHERE json_extract(j.value, '$.id') = shopping_items.id
              AND json_extract(j.value, '$.q') IS shopping_items.quantity
              AND (json_extract(j.value, '$.c') IS NULL OR json_extract(j.value, '$.c') = shopping_items.checked))${onlyChecked ? " AND checked = 1" : ""}`,
    params: [JSON.stringify(items.map((i) => ({ id: i.id, q: i.quantity, c: seenChecked(i) })))],
  };
}

const seenChecked = (item: SeenItem) => (item.checked === undefined ? null : item.checked ? 1 : 0);

/** SQL för att bocka av/på en vara om den fortfarande har samma mängd och samma bock som när den visades. */
export function setCheckedStatement(item: SeenItem, checked: boolean): Statement {
  return {
    sql: `UPDATE shopping_items SET checked = ?1 WHERE id = ?2 AND quantity IS ?3 AND (?4 IS NULL OR checked = ?4)`,
    params: [checked ? 1 : 0, item.id, item.quantity, seenChecked(item)],
  };
}

/** SQL som räknar hur många av de visade varorna som fortfarande finns kvar. */
export function remainingStatement(items: SeenItem[]): Statement {
  return {
    sql: `SELECT COUNT(*) AS n FROM shopping_items WHERE id IN (SELECT json_extract(value, '$.id') FROM json_each(?1))`,
    params: [JSON.stringify(items.map((i) => ({ id: i.id })))],
  };
}
