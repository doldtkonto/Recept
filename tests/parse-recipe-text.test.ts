import { describe, expect, it } from "vitest";
import { parseIngredientLine, parseRecipeText } from "../lib/parse-recipe-text.ts";

const CHATGPT = `Här är ett enkelt och gott recept på krämig kycklinggryta! 🍗

### **Krämig kycklinggryta med soltorkade tomater**

En snabb vardagsrätt som hela familjen gillar.

**Portioner:** 4
**Tid:** ca 30 minuter

---

**Ingredienser:**

- 600 g kycklingfilé
- 1 gul lök
- 2 vitlöksklyftor
- 1 ½ dl soltorkade tomater
- 2,5 dl matlagningsgrädde
- 1 msk olivolja
- Salt och peppar

**Gör så här:**

1. Skär kycklingen i bitar och hacka löken.
2. Hetta upp oljan i en stekpanna och bryn kycklingen.
   Salta och peppra.
3. Tillsätt lök, vitlök och tomater och låt fräsa 2 minuter.
4. Häll i grädden och låt sjuda i 10 minuter.

Smaklig måltid! 😊 Säg till om du vill ha förslag på tillbehör.`;

const CLAUDE = `# Kladdkaka

## Ingredienser (8 bitar)

* 100 g smör
* 2 ägg
* 3 dl strösocker
* 1½ dl vetemjöl
* 4 msk kakao
* 2 tsk vaniljsocker
* 1 krm salt

## Instruktioner

1) Sätt ugnen på 175°.
2) Smält smöret och rör ner socker och ägg.
3) Rör ner de torra ingredienserna och häll smeten i en smord form.
4) Grädda mitt i ugnen ca 15–20 minuter.

Taggar: Fika, Bakning, choklad

Hoppas det smakar!`;

const BLOGG = `Mormors köttbullar

Det här är receptet jag alltid återkommer till. Köttbullarna blir saftiga och goda, precis som hos mormor.

4 portioner | Tid: 45 min

Ingredienser
500 g blandfärs
1/2 dl ströbröd
1 dl mjölk
1 ägg
1 tsk salt
2 krm vitpeppar
Smör till stekning

Så gör du
Blanda ströbröd och mjölk och låt svälla i 10 minuter.

Riv i löken och tillsätt färs, ägg och kryddor. Blanda ordentligt.

Rulla köttbullar och stek dem i smör tills de fått fin färg.

Smaklig måltid!`;

describe("parseRecipeText – ChatGPT-markdown", () => {
  const r = parseRecipeText(CHATGPT);

  it("titel utan markdown och utan inledande pratrad", () => {
    expect(r.title).toBe("Krämig kycklinggryta med soltorkade tomater");
  });
  it("beskrivning, portioner och tid", () => {
    expect(r.description).toBe("En snabb vardagsrätt som hela familjen gillar.");
    expect(r.servings).toBe(4);
    expect(r.minutes).toBe(30);
  });
  it("ingredienser med mängd, enhet och namn", () => {
    expect(r.ingredients).toEqual([
      { quantity: 600, unit: "g", name: "kycklingfilé" },
      { quantity: 1, unit: null, name: "gul lök" },
      { quantity: 2, unit: null, name: "vitlöksklyftor" },
      { quantity: 1.5, unit: "dl", name: "soltorkade tomater" },
      { quantity: 2.5, unit: "dl", name: "matlagningsgrädde" },
      { quantity: 1, unit: "msk", name: "olivolja" },
      { quantity: null, unit: null, name: "Salt och peppar" },
    ]);
  });
  it("numrerade steg, fortsättningsrad slås ihop, avslutande pratrad tas bort", () => {
    expect(r.steps).toEqual([
      "Skär kycklingen i bitar och hacka löken.",
      "Hetta upp oljan i en stekpanna och bryn kycklingen. Salta och peppra.",
      "Tillsätt lök, vitlök och tomater och låt fräsa 2 minuter.",
      "Häll i grädden och låt sjuda i 10 minuter.",
    ]);
  });
  it("tid i stegen påverkar inte receptets tid", () => {
    expect(r.minutes).toBe(30);
  });
});

describe("parseRecipeText – Claude-markdown", () => {
  const r = parseRecipeText(CLAUDE);

  it("titel, portioner från rubriken och taggar", () => {
    expect(r.title).toBe("Kladdkaka");
    expect(r.servings).toBe(8);
    expect(r.minutes).toBeNull();
    expect(r.categories).toEqual(["Fika", "Bakning", "choklad"]);
  });
  it("ingredienser med bråk och glyfer", () => {
    expect(r.ingredients).toHaveLength(7);
    expect(r.ingredients[3]).toEqual({ quantity: 1.5, unit: "dl", name: "vetemjöl" });
    expect(r.ingredients[6]).toEqual({ quantity: 1, unit: "krm", name: "salt" });
  });
  it("steg med 1)-numrering, utan avslutning", () => {
    expect(r.steps).toHaveLength(4);
    expect(r.steps[0]).toBe("Sätt ugnen på 175°.");
    expect(r.steps.at(-1)).toBe("Grädda mitt i ugnen ca 15–20 minuter.");
  });
});

describe("parseRecipeText – svensk receptblogg", () => {
  const r = parseRecipeText(BLOGG);

  it("titel, beskrivning och metarad", () => {
    expect(r.title).toBe("Mormors köttbullar");
    expect(r.description).toMatch(/^Det här är receptet/);
    expect(r.servings).toBe(4);
    expect(r.minutes).toBe(45);
  });
  it("ingredienser utan punktlista", () => {
    expect(r.ingredients).toEqual([
      { quantity: 500, unit: "g", name: "blandfärs" },
      { quantity: 0.5, unit: "dl", name: "ströbröd" },
      { quantity: 1, unit: "dl", name: "mjölk" },
      { quantity: 1, unit: null, name: "ägg" },
      { quantity: 1, unit: "tsk", name: "salt" },
      { quantity: 2, unit: "krm", name: "vitpeppar" },
      { quantity: null, unit: null, name: "Smör till stekning" },
    ]);
  });
  it("stycken blir steg", () => {
    expect(r.steps).toEqual([
      "Blanda ströbröd och mjölk och låt svälla i 10 minuter.",
      "Riv i löken och tillsätt färs, ägg och kryddor. Blanda ordentligt.",
      "Rulla köttbullar och stek dem i smör tills de fått fin färg.",
    ]);
  });
});

describe("parseRecipeText – utan rubriker", () => {
  it("känner igen ingredienser på mängd och enhet, och steg på numrering", () => {
    const r = parseRecipeText(`Pannkakor
3 dl vetemjöl
6 dl mjölk
3 ägg
1 krm salt
1. Vispa mjöl och hälften av mjölken till en slät smet.
2. Vispa i resten av mjölken, äggen och saltet.
3. Stek tunna pannkakor i smör.`);
    expect(r.title).toBe("Pannkakor");
    expect(r.ingredients.map((i) => i.name)).toEqual(["vetemjöl", "mjölk", "ägg", "salt"]);
    expect(r.steps).toHaveLength(3);
  });
  it("tom text ger tomt resultat", () => {
    expect(parseRecipeText("   \n\n ")).toEqual({ title: "", description: "", servings: null, minutes: null, difficulty: null, categories: [], ingredients: [], steps: [] });
  });
});

describe("parseRecipeText – tider", () => {
  it("timmar och minuter, och total tid före delsummor", () => {
    expect(parseRecipeText("Gryta\nTid: 1 tim 15 min\nIngredienser\n1 lök").minutes).toBe(75);
    expect(parseRecipeText("Gryta\nFörberedelse: 15 min · Tillagning: 30 min\nIngredienser\n1 lök").minutes).toBe(45);
    expect(parseRecipeText("Gryta\nFörberedelse: 15 min, Total tid: 50 min\nIngredienser\n1 lök").minutes).toBe(50);
    expect(parseRecipeText("Gryta\nTillagningstid: 1,5 timmar\nIngredienser\n1 lök").minutes).toBe(90);
  });
});

describe("parseIngredientLine", () => {
  it("vanliga format", () => {
    expect(parseIngredientLine("2 dl grädde")).toEqual({ quantity: 2, unit: "dl", name: "grädde" });
    expect(parseIngredientLine("500g färs")).toEqual({ quantity: 500, unit: "g", name: "färs" });
    expect(parseIngredientLine("1 1/2 msk socker")).toEqual({ quantity: 1.5, unit: "msk", name: "socker" });
    expect(parseIngredientLine("ca 2 tsk salt")).toEqual({ quantity: 2, unit: "tsk", name: "salt" });
    expect(parseIngredientLine("3 matskedar olja")).toEqual({ quantity: 3, unit: "msk", name: "olja" });
    expect(parseIngredientLine("1 burk krossade tomater (400 g)")).toEqual({ quantity: 1, unit: "burk", name: "krossade tomater (400 g)" });
  });
  it("namn först, mängd efter (vanligt hos ChatGPT)", () => {
    expect(parseIngredientLine("Smör: 100 g")).toEqual({ quantity: 100, unit: "g", name: "Smör" });
    expect(parseIngredientLine("Mjölk – 3 dl, ljummen")).toEqual({ quantity: 3, unit: "dl", name: "Mjölk, ljummen" });
  });
  it("intervall behålls som text i stället för att gissa", () => {
    expect(parseIngredientLine("2-3 msk olja")).toEqual({ quantity: null, unit: null, name: "2-3 msk olja" });
  });
  it("utan mängd", () => {
    expect(parseIngredientLine("Färsk basilika")).toEqual({ quantity: null, unit: null, name: "Färsk basilika" });
  });
});
