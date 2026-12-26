// Ska en nyuppladdad bild tas bort när admins sparning av ett recept misslyckades?
//
// Bara när felet bevisligen är versionskontrollen. Versionskontrollen är den FÖRSTA satsen i
// sparningens transaktion (buildRecipeWrites) och avbryter med SQLites fel "malformed JSON" –
// ett svar från databasen, inte ett avbrott – så ingen av transaktionens skrivningar har körts.
// Vid alla andra fel (nätverk, timeout, okänt databasfel, nytt recept utan versionskontroll) kan
// skrivningen ha genomförts eller pågå: då behålls bilden. En kontrollfråga används aldrig som
// ensam grund för att radera, bara som extra spärr som kan stoppa en radering.

/** Receptets rad efter det misslyckade anropet: null = finns inte, undefined = kunde inte läsas. */
export type RowAfterFailure = { updated_at: string; image_key: string | null } | null | undefined;

export type CleanupDecision = { action: "delete" } | { action: "keep"; reason: string };

/** Felet kommer från versionskontrollen (json() på ogiltig text i första satsen). */
export function isVersionConflictError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return message.includes("malformed JSON");
}

export function cleanupAfterFailedSave(input: {
  error: unknown;
  /** Uppdatering med versionskontroll (false = nytt recept, där ingen versionskontroll finns). */
  versionChecked: boolean;
  expectedVersion: string;
  newImageKey: string;
  row: RowAfterFailure;
}): CleanupDecision {
  const { error, versionChecked, expectedVersion, newImageKey, row } = input;
  if (!versionChecked) return { action: "keep", reason: "nytt recept – sparningens resultat kan inte fastställas" };
  if (!isVersionConflictError(error)) return { action: "keep", reason: "okänt databasfel – sparningen kan ha genomförts" };
  if (row === undefined) return { action: "keep", reason: "receptet kunde inte läsas efter felet" };
  // Extra spärrar: tyder något på att sparningen ändå gick igenom behålls bilden.
  if (row?.image_key === newImageKey) return { action: "keep", reason: "receptet pekar på den nya bilden" };
  if (row && row.updated_at === expectedVersion) return { action: "keep", reason: "versionen är oförändrad – felet stämmer inte med en versionskonflikt" };
  return { action: "delete" };
}
