// Små regler för fält som synkas med servern eller adressen. Rena funktioner, så att de kan testas.

/**
 * Inköpslistans fält efter att en vara sparats: töms bara om det fortfarande innehåller texten
 * som skickades. Har du hunnit skriva nästa vara medan sparningen pågick behålls den.
 */
export function textAfterSubmit(current: string, submitted: string): string {
  return current === submitted ? "" : current;
}

/**
 * Sökrutans synk med adressen (878699ce, 22299642, 4a225ba9).
 *
 * Svaren på rutans egna sökningar kan komma fram sent, i omvänd ordning eller flera gånger för
 * samma text. De känns därför igen på texten, inte på ordningen: en sökning som rutan har skickat
 * (eller redan har visat efter en navigering) skriver aldrig över det man skriver.
 *
 * Verklig navigering – Bakåt/Framåt och länkar som stannar på sidan – synkas direkt när den sker,
 * med sökningen i måladressen (navigated). När adressen sedan uppdateras känns den igen.
 *
 * Ändras adressen av något annat (urlChanged med en okänd sökning) tas den över som en reserv.
 */
export class SearchSync {
  /** Sökningar som rutan har skickat eller visat, senast använda sist. */
  private known: string[] = [];

  constructor(private readonly max = 100) {}

  /** Rutan skickar en sökning till adressen. */
  sent(query: string): void {
    this.remember(query);
  }

  /** Verklig navigering till en adress med denna sökning: rutan visar den direkt. */
  navigated(query: string): void {
    this.remember(query);
  }

  /** Adressens sökning har ändrats. true = rutan ska ta över den. */
  urlChanged(query: string): boolean {
    if (this.known.includes(query)) return false;
    this.remember(query);
    return true;
  }

  private remember(query: string) {
    const i = this.known.indexOf(query);
    if (i >= 0) this.known.splice(i, 1);
    this.known.push(query);
    if (this.known.length > this.max) this.known.shift();
  }
}

/** Sökningen (q, trimmad som på sidan) i en adress, eller null om adressen leder till en annan sida. */
export function searchQueryAt(href: string, currentHref: string): string | null {
  const from = new URL(currentHref);
  let to: URL;
  try {
    to = new URL(href, from);
  } catch {
    return null;
  }
  if (to.origin !== from.origin || to.pathname !== from.pathname) return null;
  return (to.searchParams.get("q") ?? "").trim();
}

/** Sökningen som ett länkklick navigerar till på samma sida, eller null (ny flik, annan sida osv.). */
export function linkClickSearchQuery(click: LinkClick, currentHref: string): string | null {
  if (click.button !== 0 || click.modified || click.download) return null;
  if (click.target && click.target !== "_self") return null;
  return searchQueryAt(click.href, currentHref);
}

export type LinkClick = {
  /** Länkens fullständiga adress (a.href). */
  href: string;
  target: string;
  download: boolean;
  button: number;
  modified: boolean;
};

/**
 * Ska ett klick på en länk fråga först, när ett formulär har osparade ändringar? Gäller länkar
 * som byter sida inom kokboken (klientnavigering, där beforeunload inte körs). Ny flik,
 * nedladdning, länkar till andra webbplatser (beforeunload frågar) och hopp inom sidan
 * (#ankare) frågar inte.
 */
export function shouldConfirmLeave(click: LinkClick, currentHref: string): boolean {
  if (click.button !== 0 || click.modified || click.download) return false;
  if (click.target && click.target !== "_self") return false;
  let to: URL;
  const from = new URL(currentHref);
  try {
    to = new URL(click.href, from);
  } catch {
    return false;
  }
  if (to.origin !== from.origin) return false;
  return to.pathname !== from.pathname || to.search !== from.search;
}

export const LEAVE_MESSAGE = "Du har osparade ändringar i receptet. Vill du lämna sidan ändå?";
