-- Migration number: 0005 	 Engångsnycklar för tillägg i inköpslistan.
-- Varje tillägg har en nyckel som klienten skapar (UUID). Nyckeln registreras i samma
-- transaktion som tillägget, så ett omskickat anrop (t.ex. när svaret försvann i ett
-- nätverksavbrott) aldrig lägger till samma varor två gånger. Det sparade resultatet
-- skickas tillbaka vid nya försök. Nycklar äldre än 24 timmar rensas automatiskt vid
-- nästa tillägg (se lib/idempotency.ts). Ny tabell – rör inga befintliga tabeller.

CREATE TABLE shopping_requests (
  request_key TEXT    PRIMARY KEY,      -- klientens UUID
  fingerprint TEXT    NOT NULL,         -- SHA-256 av anropets innehåll; samma nyckel + annat innehåll nekas
  claim       TEXT    NOT NULL,         -- slumpvärde från det anrop som registrerade nyckeln
  result      TEXT    NOT NULL,         -- resultatet som JSON, skickas tillbaka vid nya försök
  created_at  INTEGER NOT NULL          -- millisekunder sedan 1970 (Date.now())
);

CREATE INDEX idx_shopping_requests_created ON shopping_requests (created_at);
