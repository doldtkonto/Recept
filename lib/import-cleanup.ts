// Städning efter en import som redan är sparad i databasen: ersatta bilder tas bort ur
// bildlagringen – men bara de som inget recept längre pekar på. Ett misslyckat
// borttagningsförsök gör inte importen misslyckad – recepten är sparade, och det enda som händer
// är att den gamla bilden blir kvar. Den rapporteras i stället.

/** De gamla nycklar som har ersatts av importen (receptet har fått en annan bild). */
export function replacedImageKeys(oldKeys: Map<string, string | null>, newKeys: Map<string, string>): string[] {
  const keys: string[] = [];
  for (const [slug, newKey] of newKeys) {
    const oldKey = oldKeys.get(slug);
    if (oldKey && oldKey !== newKey && !keys.includes(oldKey)) keys.push(oldKey);
  }
  return keys;
}

/**
 * Tar bort ersatta bilder som inget recept använder (34263f65).
 * stillUsed: nycklar som fortfarande används enligt databasen efter sparningen, eller null om
 * kontrollen misslyckades – då raderas ingenting (hellre en oanvänd bild kvar än en använd raderad).
 * deleteKey kastar vid fel.
 */
export function removeReplacedImages(
  replaced: string[],
  stillUsed: ReadonlySet<string> | null,
  deleteKey: (key: string) => void,
): { removed: string[]; stranded: string[]; inUse: string[]; unchecked: string[] } {
  const result = { removed: [] as string[], stranded: [] as string[], inUse: [] as string[], unchecked: [] as string[] };
  if (stillUsed === null) {
    result.unchecked.push(...replaced);
    return result;
  }
  for (const key of replaced) {
    if (stillUsed.has(key)) {
      result.inUse.push(key);
      continue;
    }
    try {
      deleteKey(key);
      result.removed.push(key);
    } catch {
      result.stranded.push(key);
    }
  }
  return result;
}
