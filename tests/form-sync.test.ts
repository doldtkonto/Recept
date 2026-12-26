import { describe, expect, it } from "vitest";
import { SearchSync, linkClickSearchQuery, searchQueryAt, textAfterSubmit } from "../lib/form-sync.ts";

describe("inköpslistans fält efter sparning (526316e3)", () => {
  it("töms när det fortfarande innehåller den skickade texten", () => {
    expect(textAfterSubmit("mjölk", "mjölk")).toBe("");
  });
  it("behåller nästa vara som skrevs medan sparningen pågick", () => {
    expect(textAfterSubmit("ägg", "mjölk")).toBe("ägg");
    expect(textAfterSubmit("mjölk 2", "mjölk")).toBe("mjölk 2");
  });
});

// Modell av sökrutan (components/search-field.tsx) med samma regler: rutans text, väntande
// fördröjd sökning, och SearchSync. "url" = adressen uppdateras (ett svar kommer fram).
function searchBox(start = "") {
  const sync = new SearchSync();
  let value = start;
  let timerQuery: string | null = null; // sökning som väntar på 250 ms-fördröjningen
  sync.urlChanged(start); // första renderingen
  const box = {
    get value() { return value; },
    type(text: string) { value = text; timerQuery = text; return box; },
    /** Fördröjningen löper ut: rutan skickar. */
    send() { if (timerQuery !== null) sync.sent(timerQuery.trim()); timerQuery = null; return box; },
    typeAndSend(text: string) { return box.type(text).send(); },
    clear() { value = ""; timerQuery = null; sync.sent(""); return box; }, // knappen Rensa
    url(q: string) { if (sync.urlChanged(q)) { timerQuery = null; value = q; } return box; },
    /** Bakåt/Framåt eller länk: måladressens sökning visas direkt. */
    navigate(q: string) { sync.navigated(q); timerQuery = null; value = q; return box; },
    get waiting() { return timerQuery; },
  };
  return box;
}

describe("sökrutan och adressens sökning (878699ce, 22299642, 4a225ba9)", () => {
  it("rutans egen sökning som kommer tillbaka ändrar inte fältet (avslutande mellanslag kvar)", () => {
    expect(searchBox().typeAndSend("pasta ").url("pasta").value).toBe("pasta ");
  });

  it("ett äldre svar skriver inte över nyare inmatning, i vilken ordning svaren än kommer", () => {
    const inOrder = searchBox().typeAndSend("pa").typeAndSend("pasta").url("pa");
    expect(inOrder.value).toBe("pasta");
    expect(inOrder.url("pasta").value).toBe("pasta");
    const reversed = searchBox().typeAndSend("pa").typeAndSend("pasta").url("pasta").url("pa");
    expect(reversed.value).toBe("pasta");
  });

  it("text som ännu inte skickats skrivs inte över av ett sent svar", () => {
    const box = searchBox().typeAndSend("pa").type("past").url("pa");
    expect(box.value).toBe("past");
    expect(box.waiting).toBe("past"); // den väntande sökningen avbryts inte
  });

  it("a → b → a, med svaren i alla ordningar", () => {
    const orders = [["a", "b", "a"], ["a", "a", "b"], ["b", "a", "a"], ["b", "a"], ["a", "b"]];
    for (const order of orders) {
      const box = searchBox().typeAndSend("a").typeAndSend("b").typeAndSend("a");
      for (const q of order) box.url(q);
      expect(box.value, order.join(",")).toBe("a");
    }
  });

  it("flera identiska sökningar samtidigt", () => {
    const box = searchBox().typeAndSend("soppa").typeAndSend("soppa ").typeAndSend("soppa");
    box.url("soppa").url("soppa").url("soppa");
    expect(box.value).toBe("soppa");
  });

  it("Bakåt och Framåt visas direkt, och det senare svaret ändrar inget", () => {
    const box = searchBox().typeAndSend("xyz").url("xyz");
    box.navigate("").url("");            // länk till startsidan
    expect(box.value).toBe("");
    box.navigate("xyz").url("xyz");      // Bakåt till en egen, tidigare sökning
    expect(box.value).toBe("xyz");
    box.navigate("");                    // Framåt
    expect(box.value).toBe("");
  });

  it("Bakåt avbryter en sökning som väntar, och sena egna svar tar inte tillbaka navigeringen", () => {
    const box = searchBox("kyckling").typeAndSend("pa").type("pasta");
    box.navigate("kyckling");
    expect(box.waiting).toBeNull();
    box.url("pa").url("kyckling");
    expect(box.value).toBe("kyckling");
  });

  it("navigering via länk till samma sida, även till en sökning som rutan själv skickat", () => {
    const box = searchBox().typeAndSend("pa").typeAndSend("pasta").url("pasta");
    box.navigate("pa"); // t.ex. kategorilänk som bär med sig sökningen
    expect(box.value).toBe("pa");
  });

  it("tömning av sökrutan", () => {
    const box = searchBox("pasta").clear().url("");
    expect(box.value).toBe("");
    // Ett sent svar på den tidigare sökningen fyller inte rutan igen.
    expect(searchBox().typeAndSend("pasta").clear().url("pasta").url("").value).toBe("");
  });

  it("en okänd ändring av adressen tas över (reserv)", () => {
    expect(searchBox("kyckling").url("pasta").value).toBe("pasta");
    expect(searchBox("kyckling").url("").value).toBe("");
  });

  it("minnet är begränsat och glömmer de äldsta sökningarna", () => {
    const sync = new SearchSync(3);
    for (const q of ["a", "b", "c", "d"]) sync.sent(q);
    expect(sync.urlChanged("a")).toBe(true);
    expect(sync.urlChanged("d")).toBe(false);
  });
});

describe("sökning i måladressen vid navigering", () => {
  const here = "https://recept.skyddas.se/?q=pasta";
  const click = (href: string, extra: Record<string, unknown> = {}) => ({ href, target: "", download: false, button: 0, modified: false, ...extra });
  it("länkar som stannar på sidan ger sin sökning (trimmad som på sidan)", () => {
    expect(linkClickSearchQuery(click("https://recept.skyddas.se/"), here)).toBe("");
    expect(linkClickSearchQuery(click("/?kategori=middag&q=%20pa%20"), here)).toBe("pa");
  });
  it("andra sidor, ny flik, modifierade klick och nedladdning ignoreras", () => {
    expect(linkClickSearchQuery(click("/recept/pannkakor"), here)).toBeNull();
    expect(linkClickSearchQuery(click("https://annan.se/?q=x"), here)).toBeNull();
    expect(linkClickSearchQuery(click("/", { target: "_blank" }), here)).toBeNull();
    expect(linkClickSearchQuery(click("/", { modified: true }), here)).toBeNull();
    expect(linkClickSearchQuery(click("/", { button: 1 }), here)).toBeNull();
    expect(linkClickSearchQuery(click("/", { download: true }), here)).toBeNull();
  });
  it("Bakåt/Framåt: adressen efter popstate", () => {
    expect(searchQueryAt("https://recept.skyddas.se/?q=xyz", here)).toBe("xyz");
    expect(searchQueryAt("https://recept.skyddas.se/inkopslista", here)).toBeNull();
  });
});

import { shouldConfirmLeave, type LinkClick } from "../lib/form-sync.ts";

describe("varning för osparade ändringar vid länkklick (c1accba9)", () => {
  const here = "https://recept.skyddas.se/admin/recept/5";
  const click = (href: string, extra: Partial<LinkClick> = {}): LinkClick => ({ href, target: "", download: false, button: 0, modified: false, ...extra });
  it("menylänk till en annan sida inom kokboken frågar", () => {
    expect(shouldConfirmLeave(click("https://recept.skyddas.se/"), here)).toBe(true);
    expect(shouldConfirmLeave(click("https://recept.skyddas.se/inkopslista"), here)).toBe(true);
    expect(shouldConfirmLeave(click("https://recept.skyddas.se/admin/recept/5?x=1"), here)).toBe(true);
  });
  it("ny flik, nedladdning, annan webbplats och ankare frågar inte", () => {
    expect(shouldConfirmLeave(click("https://recept.skyddas.se/", { target: "_blank" }), here)).toBe(false);
    expect(shouldConfirmLeave(click("https://recept.skyddas.se/", { modified: true }), here)).toBe(false);
    expect(shouldConfirmLeave(click("https://recept.skyddas.se/", { button: 1 }), here)).toBe(false);
    expect(shouldConfirmLeave(click("https://recept.skyddas.se/bilder/x.jpg", { download: true }), here)).toBe(false);
    expect(shouldConfirmLeave(click("https://example.com/"), here)).toBe(false);
    expect(shouldConfirmLeave(click("https://recept.skyddas.se/admin/recept/5#steg"), here)).toBe(false);
  });
});
