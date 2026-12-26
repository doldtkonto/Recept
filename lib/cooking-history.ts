// Lagningslägets eget historiksteg: mobilens bakåtknapp stänger läget i stället för att lämna
// sidan, och Framåt öppnar det igen. Läget är öppet exakt när det aktuella historiksteget är
// märkt – så Bakåt, Framåt och omladdning hålls i takt med webbläsarens historik.

export type HistoryLike = { state: unknown; pushState(data: unknown, unused: string): void; back(): void };

const MARK = "lagningslage";

export function isCookingEntry(state: unknown): boolean {
  return typeof state === "object" && state !== null && (state as Record<string, unknown>)[MARK] === true;
}

/** Vid öppning: lägg till det märkta steget, om vi inte redan står på det (t.ex. efter Framåt). Routerns tillstånd följer med. */
export function enterCookingEntry(history: HistoryLike) {
  if (isCookingEntry(history.state)) return;
  const current = typeof history.state === "object" && history.state !== null ? history.state : {};
  history.pushState({ ...current, [MARK]: true }, "");
}

/** Vid stängning: gå tillbaka förbi det märkta steget. true = history.back() anropades (popstate stänger sedan läget). */
export function leaveCookingEntry(history: HistoryLike): boolean {
  if (!isCookingEntry(history.state)) return false;
  history.back();
  return true;
}
