// Jämför bildlagringen med databasen. Bara läsning och jämförelse – inget raderas eller ändras.

export type RecipeImageRow = { slug: string; image_key: string };

export type ImageAuditReport = {
  /** Bilder i bildlagringen som inget recept pekar på. */
  unused: string[];
  /** Recept vars registrerade bild saknas i bildlagringen. */
  missing: RecipeImageRow[];
};

export function auditImages(rows: RecipeImageRow[], storedKeys: string[]): ImageAuditReport {
  const stored = new Set(storedKeys);
  const referenced = new Set(rows.map((r) => r.image_key));
  return {
    unused: [...stored].filter((k) => !referenced.has(k)).sort(),
    missing: rows.filter((r) => !stored.has(r.image_key)).sort((a, b) => a.slug.localeCompare(b.slug)),
  };
}

/** Det enda verktyget får fråga databasen. En ren SELECT. */
export const AUDIT_SQL = "SELECT slug, image_key FROM recipes WHERE image_key IS NOT NULL";

/**
 * Spärr: verktyget får bara köra dessa wrangler-kommandon, som enbart läser.
 * Allt annat (t.ex. "kv key delete", "kv key put" eller annan SQL) avvisas innan det körs.
 */
export function isReadOnlyWranglerCommand(args: string[]): boolean {
  const [a, b, c] = args;
  if (a === "kv" && b === "key" && c === "list") return true;
  if (a === "d1" && b === "execute") {
    const i = args.indexOf("--command");
    return i >= 0 && args[i + 1] === AUDIT_SQL && !args.includes("--file");
  }
  return false;
}
