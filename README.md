# Min matlagning

En privat digital kokbok för mina utvalda recept – med sökning, kategorier,
portionsomräkning och en inköpslista som fungerar bra i mobilen.

Hela webbplatsen är skyddad med lösenord. Recepten hanteras helt via
**Admin** på webbplatsen – ingen kod, JSON eller SQL behövs.

---

## Del 1 – Använda kokboken

### Logga in

Öppna webbplatsen och skriv ditt lösenord. Du förblir inloggad i **2 timmar**,
därefter får du logga in igen. Logga ut med ikonen uppe till höger.

### Hitta recept

- **Recept** (startsidan) visar alla recept med bild, kategori och tid.
- Skriv i **sökfältet** för att söka på namn, beskrivning, kategori eller
  ingrediens. Listan uppdateras medan du skriver. *Rensa* tar bort sökningen.
- Tryck på en **kategori** (t.ex. *Middag*) för att bara visa de recepten.
  *Alla* visar allt igen. Sökning och kategori kan kombineras.

### Laga mat från ett recept

- Receptsidan visar bild, beskrivning, tid, portioner och svårighetsgrad,
  följt av **Ingredienser** och **Tillagning**.
- Ändra **antal portioner** med − och +. Alla mängder räknas om direkt.
  *Återställ* går tillbaka till receptets ursprungliga antal.
- **Kryssrutorna** vid ingredienserna kan användas för att markera vad du vill
  handla (eller vad du redan har plockat fram).

### Inköpslistan

- På receptsidan: **Lägg alla i inköpslistan** – eller markera några
  ingredienser först och välj **Lägg N markerade i inköpslistan**.
  Mängderna följer det antal portioner du har valt.
- Lägger du till flera recept samlas allt i **en gemensam lista**. Samma vara
  med samma enhet slås ihop (2 dl + 3 dl grädde = 5 dl). Olika enheter
  (t.ex. *g* och *msk*) blir separata rader.
- Under **Inköpslista** kan du skriva in **egna varor** i fältet överst, t.ex.
  `2 dl grädde`, `1 1/2 l mjölk`, `3 ägg` eller bara `tandkräm`.
- **Tryck på en vara** för att bocka av den – den flyttas ner under
  *Avbockat*. Tryck igen för att ångra.
- **×** tar bort en vara. **Rensa avbockade** tar bort allt du har handlat.
  **Töm listan** tar bort allt (du får bekräfta först).
- Är en vara redan avbockad och du lägger till ett nytt recept med samma vara,
  blir det en ny rad – det du redan köpt räknas inte med.

---

## Del 2 – Hantera recept i Admin

Välj **Admin** i menyn. Där finns två flikar: **Recept** och **Kategorier**.

### Lägga till ett recept

1. Gå till **Admin** och tryck **+ Nytt recept**.
2. **Bild** – tryck *Välj bild* och välj ett foto (eller ta ett med mobilen).
   Bilden förminskas automatiskt innan den laddas upp.
3. **Grunduppgifter**
   - **Titel** (obligatorisk), t.ex. *Mormors köttbullar*.
   - **Beskrivning** – en eller ett par meningar om rätten.
   - **Tid (minuter)** – total tid, t.ex. `45`. Visas som *45 min* eller *1 h 30 min*.
   - **Portioner** – hur många portioner mängderna gäller för. Viktigt för att
     portionsomräkningen ska bli rätt.
   - **Svårighetsgrad** – *Ej angiven*, *Enkel*, *Medel* eller *Avancerad*.
4. **Kategorier** – tryck på de kategorier som passar (flera går bra). Saknas
   en kategori: skriv namnet i *Ny kategori* och tryck *Lägg till*.
5. **Ingredienser** – en rad per ingrediens med *Mängd*, *Enhet* och
   *Ingrediens*.
   - Mängd kan skrivas som `2`, `1,5`, `1.5`, `1/2`, `1 1/2` eller `½`.
   - Lämna mängd och enhet tomma för t.ex. *salt och peppar*.
   - Enheten kan väljas ur förslagen (g, kg, dl, msk, tsk, krm, st …) eller
     skrivas fritt.
   - Tryck **Enter** i ingrediensfältet för att få en ny rad direkt.
   - Pilarna flyttar en rad upp eller ner, **×** tar bort raden.
6. **Tillagning** – ett fält per steg. *Lägg till steg* ger ett nytt.
   Stegen numreras automatiskt och kan flyttas med pilarna.
7. Tryck **Spara recept**. Du kommer direkt till det färdiga receptet.

Saknas något (t.ex. titel eller ett steg) markeras fältet och inget sparas
förrän det är rättat. Det du redan skrivit finns kvar.

### Redigera ett recept

- Öppna receptet och tryck **Redigera** längst ner – eller gå till **Admin**
  och tryck på pennan vid receptet.
- Ändra det du vill och tryck **Spara ändringar**.
- Receptets adress ändras inte när du byter titel, så gamla länkar fungerar.
- Stänger du fliken eller laddar om sidan med osparade ändringar frågar
  webbläsaren först. Tryck alltid **Spara** innan du går vidare till en annan
  sida i kokboken.

### Ta bort ett recept

- På receptsidan: **Ta bort** → **Ja, ta bort**. Eller i **Admin**:
  papperskorgen vid receptet → **Ta bort**.
- Receptet, dess ingredienser, steg och bild tas bort för gott.

### Bilder

- Format: **JPEG, PNG eller WebP** (mobilens kamera fungerar). Max 8 MB efter
  förminskning – i praktiken räcker alla vanliga foton.
- **Byta bild**: *Redigera* → *Byt bild* → *Spara ändringar*. Den gamla bilden
  tas bort automatiskt.
- **Ta bort bild**: *Redigera* → *Ta bort bild* → *Spara ändringar*.
  Receptet visar då en diskret platshållare med receptets initial.
- Bilder kontrolleras på servern: filer som inte är riktiga bilder avvisas.

### Kategorier

Under **Admin → Kategorier** kan du:

- **Lägga till** en kategori (även innan något recept använder den).
- **Byta namn** med pennan. Namnet ändras på alla recept som använder den.
- **Ta bort** med papperskorgen. Recepten finns kvar – de tappar bara kategorin.

På startsidan visas bara kategorier som används av minst ett recept.

---

## Del 3 – Teknisk information

*Behövs inte för vardagligt bruk av kokboken.*

### Teknik

| Del | Val |
|---|---|
| Ramverk | Next.js-API via [vinext](https://github.com/cloudflare/vinext) (Vite), React, TypeScript |
| Utseende | Tailwind CSS, Cormorant Garamond (lokalt typsnitt, inga externa anrop) |
| Drift | Cloudflare Workers |
| Databas | Cloudflare D1 (`DB`, databas `kokbok-db`) |
| Bilder | Cloudflare Workers KV (`IMAGES`, namnrymd `kokbok-bilder`) |
| Verktyg | Wrangler (`wrangler.jsonc`) |

### Köra lokalt

```bash
npm install
npm run set-password    # välj lösenord (sparas bara som hash i .dev.vars)
npm run db:migrate      # skapar tabellerna i den lokala databasen
npm run dev             # http://localhost:5173
```

Lokal databas och lokala bilder sparas i `.wrangler/state/` (ingår inte i git).

### Kommandon

| Kommando | Gör |
|---|---|
| `npm run dev` | Utvecklingsserver |
| `npm run build` | Produktionsbygge till `dist/` |
| `npm run start` | Kör produktionsbygget lokalt |
| `npm test` | Alla tester (Vitest) |
| `npm run typecheck` | Typkontroll |
| `npm run set-password` | Sätt lösenord lokalt |
| `npm run db:migrate` | Kör databasmigreringar lokalt |
| `npm run types` | Uppdatera typer för bindningar efter ändring i `wrangler.jsonc` |
| `npm run screenshots -- / /inkopslista` | Skärmbilder i mobil-, surfplatte- och datorstorlek (kräver `npm run dev`) |
| `npm run import -- <fil.json> --local` | Valfri massimport (se nedan) |
| `npm run image-audit -- --local` | Granska receptbilderna (bara läsning, se *Bildstädning*) |
| `npm run deploy` | Bygg och deploya till Cloudflare (se *Driftsättning*) |

### Projektstruktur

```
app/(site)/            sidor bakom inloggningen (recept, inköpslista, admin)
app/logga-in/          inloggningssidan
app/api/auth/          in- och utloggning
app/bilder/            visar receptbilder från bildlagringen (KV)
app/images/            startsidans hero-bild i flera storlekar (WebP)
components/            gränssnittskomponenter (startsidans delar i components/home/)
lib/                   logik: databas, sökning, mängder, bilder, inloggning
migrations/            databasmigreringar (D1)
scripts/               set-password, import, screenshots
tests/                 tester och testdata (tests/fixtures/)
proxy.ts               kräver inloggning för hela webbplatsen
```

### Design

Mörk och varm: kolsvart, espresso, gräddvit text och champagnefärgade accenter.
Färgerna finns som variabler i `app/globals.css` och gäller hela webbplatsen;
`tests/design-contrast.test.ts` kontrollerar att text och bakgrund klarar WCAG AA.

Startsidan består av en hero med sökning och kategorier, dagens recept
(`lib/featured.ts` – ett av recepten med bild, byts vid midnatt svensk tid och visas
inte när man söker), receptgalleriet och en avslutning.

**Hero-bilden** (`app/images/hero-*.webp`) är dekorativ och paketeras av Vite som
typsnitten. Den levereras därför **utan inloggning** under `/_next/static/media/`
– lägg aldrig receptbilder eller annat privat innehåll där. Ägaren har bekräftat
rätten att använda bilden. Bilderna är skapade från originalet med Pillow i
bredderna 960–2560 px, plus en tätare beskärning för mobil (480–1080 px).

### Databas

Tabeller: `recipes`, `categories`, `recipe_categories`, `ingredients`, `steps`,
`shopping_items`, `login_attempts`, `shopping_requests`, `sessions`. Migreringar i `migrations/` (0001 grundschema,
0002 svårighetsgrad, 0003 tar bort kolumner som inte längre används,
0004 misslyckade inloggningsförsök, 0005 engångsnycklar för tillägg i inköpslistan,
0006 återkallbara sessioner).

### Säkerhet

- Lösenordet lagras bara som PBKDF2-hash (`PASSWORD_HASH`). Inloggningen sparas
  i en signerad cookie (`__Host-`, `HttpOnly`, `SameSite=Lax`, `Secure`) som
  gäller i 2 timmar.
- Sessioner på servern (`lib/session.ts`, migration 0006): cookien gäller bara om
  signaturen stämmer, den inte gått ut, den är bunden till nuvarande lösenord och
  sessionen finns i tabellen `sessions` (bara som SHA-256). **Logga ut** avslutar
  sessionen på servern – en kopierad cookie slutar gälla direkt. **Byte av
  lösenord** eller `SESSION_SECRET` loggar ut alla enheter.
- Inloggning krävs i två lager: `proxy.ts` för alla sidor och API:er, och
  `requireSession()` (`lib/require-session.ts`) först i **varje** serverfunktion
  samt `hasSession()` i bildvägen. Serverfunktioner kan nämligen anropas via vilken
  sökväg som helst, även `/logga-in`. `tests/server-actions-auth.test.ts` går igenom
  hela kodbasen och misslyckas om någon serverfunktion saknar kontrollen.
- All indata till serverfunktioner valideras på servern (typer, id:n, längder);
  kontroller i webbläsaren räknas aldrig som skydd.
- Inloggning och utloggning nekas från andra sajter (Origin-kontroll, CSRF).
  Adressen man skickas till efter inloggningen (`next`) måste vara en sökväg på
  samma sajt; kontrolltecken och snedstreckstrick nekas.
- Skydd mot lösenordsgissning (`lib/login-limit.ts`): högst 3 misslyckade
  försök per IP-adress (IPv6: per /64-nät) under rullande 10 minuter. Lyckade
  inloggningar räknas inte. Dessutom högst 100 misslyckade försök per 10 minuter
  från alla adresser tillsammans (mot gissning från botnät; kan tillfälligt spärra
  inloggningen vid ett stort angrepp, men aldrig ge åtkomst). Cloudflares
  anropsbegränsning (`ratelimits` i `wrangler.jsonc`) stoppar dessutom flöden per IP
  innan databasen används. IP-adressen sparas bara som HMAC-hash med
  `SESSION_SECRET`. Lokalt delar alla försök samma adress; spärrar du dig själv
  under utveckling, töm med
  `npx wrangler d1 execute kokbok-db --local --command "DELETE FROM login_attempts"`.
- Säkerhetsrubriker på alla svar (`next.config.ts`): ingen inbäddning i andra
  sajter, ingen typgissning, ingen indexering av sökmotorer, https-krav.
- Flera enheter samtidigt: tillägg i inköpslistan räknas av databasen
  (`quantity = quantity + …` i en transaktion), så inget tillägg skrivs över.
  Bocka av, ta bort, Rensa avbockade och Töm listan gäller bara de varor som
  visades och som inte ändrats sedan dess. Recept sparas bara om ingen annan
  enhet har ändrat dem sedan formuläret öppnades (versionskontroll med
  `updated_at`). Listan hämtas på nytt när appen visas igen, när nätet kommer
  tillbaka och var 30:e sekund. Utan nät sparas inget, och ett meddelande visas.
- Engångsnycklar (`lib/idempotency.ts`, migration 0005): varje tillägg i inköpslistan
  får en nyckel (UUID) från klienten, som skickas igen vid nya försök. Nyckeln
  registreras i samma transaktion som tillägget, så ett omskickat anrop – t.ex. när
  svaret försvann i ett nätverksavbrott – lägger aldrig till varorna igen utan får
  samma svar som första gången. Samma nyckel med annat innehåll nekas. Nycklar
  äldre än 24 timmar rensas automatiskt vid nästa tillägg.
- Bilder: filtypen kontrolleras från filens innehåll (JPEG/PNG/WebP, max 8 MB)
  och serveras med strikta rubriker. Bara nycklar i serverns eget format kan
  hämtas (`isImageKey` i `lib/image.ts`).
- Säkerhetstest mot en lokal körning av produktionsbygget:
  `npm run security-check` (instruktioner i `scripts/security-check.ts`; vägrar
  köras mot annat än localhost).

### Bildstädning

Receptbilder ligger i bildlagringen (Workers KV) och receptet pekar på sin bild med
en nyckel i databasen (`recipes.image_key`). Regeln är: **hellre en oanvänd bild
kvar än en bild som ett recept pekar på raderad.**

**Så fungerar det**

- Varje uppladdning, både i admin och vid import, får en ny, slumpad nyckel
  (`recipes/<slug>-<12 hex>.<ext>`). En nyckel används bara av ett recept och skrivs
  aldrig över.
- Bilden laddas upp först och kopplas till receptet i den versionskontrollerade
  databassparningen. Den gamla bilden tas bort först när sparningen är bekräftad.
- **Admin, misslyckad sparning** (`lib/save-image-cleanup.ts`): den nya bilden tas
  bara bort när felet bevisligen är versionskontrollen – den första satsen i
  sparningens transaktion, så ingen skrivning har körts – och receptet varken pekar
  på den nya bilden eller har kvar sin gamla version. Vid alla andra fel
  (nätverksfel, tidsgräns, okänt databasfel, nytt recept) behålls bilden och en
  varning loggas: `saveRecipe: behåller uppladdad bild <nyckel> (<orsak>)`.
- **Import** (`lib/import-run.ts`): misslyckas databasskrivningen raderas inga
  uppladdade bilder; nycklarna skrivs ut. Bara om databasen aldrig anropades
  (uppladdningen misslyckades) tas körningens egna, nya bilder bort. En ersatt bild
  raderas först efter bekräftad sparning, och bara om inget recept längre pekar på
  den; misslyckas den kontrollen behålls bilden och nyckeln skrivs ut.
- **Ta bort recept**: bilden raderas först efter bekräftad borttagning, och bara om
  inget annat recept pekar på den.

**Säkerhetsgarantier** (visade med tester och kod)

- En misslyckad eller parallell import, eller en misslyckad sparning i admin, raderar
  aldrig en bild som ett annat recept eller en annan lyckad sparning använder
  (`tests/import-run.test.ts`, `tests/save-image-cleanup.test.ts`).
- Vid okänt databasresultat – även när skrivningen faktiskt gick igenom men svaret
  försvann – raderas ingen uppladdad bild.
- Versionen (`updated_at`) ökar vid varje skrivning, så en inaktuell sparning kan
  inte genomföras senare.

**Produktionsantaganden som inte är verifierade mot Cloudflare**

- D1 formulerar versionskontrollens fel som `malformed JSON`. Stämmer det inte känns
  konflikten inte igen och bilden **behålls** (säkert, men en oanvänd bild blir kvar).
- En D1-batch avbryts vid första fel och rullas tillbaka, och D1 gör inte egna nya
  försök vid skrivningar. Ett nytt försök efter en lyckad skrivning fångas ändå av
  kontrollen att receptet pekar på den nya bilden.
- Läsningar går till databasens primära instans (koden använder inte D1:s Sessions
  API). Börjar Sessions API användas måste städningen granskas på nytt.
- Att importen till produktion (`--remote --file`) är allt-eller-inget är bara visat
  lokalt. En delvis import kan inte leda till saknade bilder, men recepttexter kan då
  bli delvis sparade.

**Kvarstående risk: oanvända bilder**

Oanvända bilder kan bli kvar efter osäkra fel, efter en begäran som avbryts mellan
uppladdning och sparning, eller när en uppladdning rapporterades som misslyckad men
ändå sparades. Varningar från admin loggas bara med `console.warn` och sparas inte
(Workers Logs är inte påslaget), så de kan missas. De kostar lite lagring men syns
aldrig för användaren.

**Upptäcka dem: `npm run image-audit`**

```bash
npm run image-audit -- --local     # lokala data
npm run image-audit -- --remote    # produktion (läser bara)
```

Verktyget jämför bildlagringen med databasen och rapporterar bilder som inget recept
använder och recept vars bild saknas. Det **raderar, flyttar eller ändrar aldrig
något** – det kör bara en SELECT och listar nycklar, och vägrar köra något annat
wrangler-kommando. Det kan köras hur ofta som helst. Slutkod 0 = inga avvikelser,
2 = avvikelser, 1 = fel.

En bild kan visas som oanvänd medan en sparning eller import pågår (bilden laddas upp
före databasskrivningen). Ta därför aldrig bort något utifrån en enda körning: kör
igen senare, kontrollera att ingen import pågår, och ta sedan bort en bild som
fortfarande är oanvänd manuellt med
`npx wrangler kv key delete <nyckel> --binding IMAGES --remote`.
Saknade bilder åtgärdas genom att välja en ny bild för receptet i admin.

### Testdata

`tests/fixtures/exempelrecept.json` innehåller sex påhittade exempelrecept som
**endast** används för utveckling och tester. De finns i den lokala
databasen men importeras **aldrig** till produktion. Produktionsdatabasen
startar tom.

### Valfritt: massimport

För att lägga in många recept på en gång finns `npm run import`. Det behövs
inte för vanlig användning – recept läggs normalt in via Admin. Importen läser
en JSON-fil i samma format som admin-formuläret och uppdaterar recept med
samma titel i stället för att skapa dubbletter. Mot produktion krävs
`--remote --yes`.

### Dependency-säkerhet

`fflate` används indirekt av `@vercel/og` via vinext. Projektet låser den
transitiva dependency-versionen till den korrigerade `0.7.5` i `package.json`,
eftersom äldre versioner kan fastna vid tolkning av felaktiga ZIP64-arkiv.
Ta inte bort låsningen förrän vinexts dependency-kedja använder en korrigerad
version. Kontrollera med `npm audit` efter dependency-uppdateringar.

---

## Del 4 – Driftsättning (förberedd, inte genomförd)

Varje steg mot Cloudflare görs först efter uttryckligt beslut.
Steg 1–5 är utförda (se nedan). Kokboken körs på
**https://kokbok.doldakonton.workers.dev**. Steg 6–7 är inte utförda.

> **Före nästa deploy:** `wrangler.jsonc` har nu `"workers_dev": false`, så
> adressen ovan stängs av vid nästa `npm run deploy` och kokboken nås bara via
> **https://recept.skyddas.se**. Kontrollera först i din egen webbläsare att den
> adressen fungerar och att du kan logga in där – annars blir kokboken onåbar.

### 1. Logga in hos Cloudflare ✅ utfört

```bash
npx wrangler login --device
```

`--device` visar en kod som godkänns på Cloudflares webbplats. Det fungerar
även när kommandot körs från Claude Code (vanlig `wrangler login` kräver att
webbläsaren når en tillfällig adress på datorn, vilket inte fungerar därifrån).

### 2. Skapa databas och bildlagring ✅ utfört

```bash
npx wrangler d1 create kokbok-db --location weur
npx wrangler kv namespace create kokbok-bilder
```

- D1-databasen `kokbok-db` ligger i Västeuropa (WEUR), id
  `2d087ce1-9658-4cb9-9688-503fe2475112`.
- Bilderna lagras i Workers KV (namnrymd `kokbok-bilder`, id
  `152a29b86c454e27a901829c69c54fc5`). KV ingår i Workers gratisplan utan
  betalkort: 1 GB lagring, 1 000 skrivningar och 100 000 läsningar per dygn.
  (R2 användes inte eftersom det kräver ett betalkort även för gratisnivån.)
- Båda id:na finns i `wrangler.jsonc`.

**Obs:** Wrangler-kommandon som anger databasen med namn (`kokbok-db`) använder
id:t i `wrangler.jsonc`. Kontot har även andra databaser och KV-namnrymder som
inte hör till kokboken – rör inte dem.

### 3. Skapa tabellerna i produktion ✅ utfört

```bash
npx wrangler d1 migrations apply kokbok-db --remote
```

### 4. Lösenord och sessionshemlighet ✅ utfört

Produktion använder samma lösenord som du satt lokalt. Byt lösenord genom att
köra `npm run set-password` och sedan skicka den nya hashen med
`npx wrangler secret put PASSWORD_HASH`.

```bash
npx wrangler secret put PASSWORD_HASH --name kokbok
npx wrangler secret put SESSION_SECRET --name kokbok
```

- `PASSWORD_HASH`: kör `npm run set-password` med det lösenord du vill ha i
  produktion och klistra in värdet efter `PASSWORD_HASH=` i `.dev.vars`
  (utan citattecken).
- `SESSION_SECRET`: ett nytt slumpvärde, t.ex. från `openssl rand -base64 32`.
  Använd inte samma som lokalt.

### 5. Deploya ✅ utfört

```bash
npm run deploy
```

Bygger och laddar upp. Webbplatsen nås först på `https://kokbok.<konto>.workers.dev`.

### 6. Egen domän

Domänen måste vara en aktiv zon i Cloudflare. I Cloudflare-panelen:
**Workers & Pages → kokbok → Settings → Domains & Routes → Add → Custom Domain**.

### 7. Skydd mot lösenordsgissning och nästa deploy

Gränsen på 3 misslyckade försök per 10 minuter finns i koden och använder
tabellen `login_attempts` (migration 0004). Engångsnycklarna använder tabellen
`shopping_requests` (migration 0005) och sessionerna tabellen `sessions`
(migration 0006). **Kör migrationerna mot produktionen före deployen**, annars
misslyckas varje inloggning och varje tillägg i inköpslistan. Efter deployen
behöver alla enheter logga in en gång till (gamla cookies har ett äldre format):

```bash
npx wrangler d1 migrations apply kokbok-db --remote
```

Valfritt komplement, som stoppar anrop redan innan Workern körs, så att de inte
räknas mot gratisplanens 100 000 anrop per dygn: skapa en regel för begränsning av anrop i Cloudflare-panelen:
**Security → Security rules → Create rule → Rate limiting rules**.

| Inställning | Värde |
|---|---|
| Namn | Inloggning |
| Om inkommande begäran matchar | *URI Path* **equals** `/api/auth/login` |
| Räkna per | IP |
| När antal begäranden överstiger | `5` per `10 seconds` |
| Åtgärd | *Block* |
| Varaktighet | `10 seconds` |

Gratisplanen tillåter en sådan regel, bara sökväg som villkor, räkning per IP
och perioden 10 sekunder. Inloggningen skickas alltid som POST till
`/api/auth/login`, så regeln påverkar inget annat.

**Obs:** zonens regler gäller bara `recept.skyddas.se`. Adressen
`kokbok.doldakonton.workers.dev` är därför avstängd (`"workers_dev": false` i
`wrangler.jsonc`, beslut 2026-12-26), så att regeln inte kan kringgås. Ändringen
gäller från nästa deploy.

Anropsbegränsningen i Workern (`ratelimits` i `wrangler.jsonc`, namnrymderna
`1001` och `1002`) följer med vid nästa deploy och gäller båda adresserna. Den
kräver ingen inställning i panelen, men namnrymds-id:na får inte krocka med
andra Workers i kontot.

### 8. Säkerhetskopior

- **D1 Time Travel** är alltid påslaget: databasen kan återställas till valfri
  minut de senaste **7 dagarna** (Workers Free) eller **30 dagarna**
  (Workers Paid):
  ```bash
  npx wrangler d1 time-travel info kokbok-db
  npx wrangler d1 time-travel restore kokbok-db --timestamp <tidpunkt>
  ```
- **Bilderna i KV** omfattas inte av Time Travel. En borttagen bild kan inte
  återställas – behåll gärna originalfotona i mobilen.
