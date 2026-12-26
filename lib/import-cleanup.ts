// Städning efter en import som redan är sparad i databasen: ersatta bilder tas bort ur
// bildlagringen. Ett misslyckat borttagningsförsök gör inte importen misslyckad – recepten är
// sparade, och det enda som händer är att den gamla bilden blir kvar. Den rapporteras i stället.

/**
 * oldKeys: receptets bild före importen (slug → nyckel eller null). newKeys: bilden efter.
 * deleteKey kastar vid fel.
 */
export function removeReplacedImages(
  oldKeys: Map<string, string | null>,
  newKeys: Map<string, string>,
  deleteKey: (key: string) => void,
): { removed: string[]; stranded: string[] } {
  const removed: string[] = [];
  const stranded: string[] = [];
  for (const [slug, newKey] of newKeys) {
    const oldKey = oldKeys.get(slug);
    if (!oldKey || oldKey === newKey) continue;
    try {
      deleteKey(oldKey);
      removed.push(oldKey);
    } catch {
      stranded.push(oldKey);
    }
  }
  return { removed, stranded };
}
