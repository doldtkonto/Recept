-- Migration number: 0004 	 Skydd mot lösenordsgissning (beslut 2026-12-21).
-- En rad per misslyckat inloggningsförsök. IP-adressen lagras aldrig i klartext,
-- bara som HMAC-SHA256 med SESSION_SECRET. Rader äldre än 10 minuter räknas inte
-- och rensas automatiskt vid nästa inloggningsförsök. Rör inga befintliga tabeller.

CREATE TABLE login_attempts (
  id           INTEGER PRIMARY KEY,
  ip_hash      TEXT    NOT NULL,
  attempted_at INTEGER NOT NULL  -- millisekunder sedan 1970 (Date.now())
);

CREATE INDEX idx_login_attempts_ip_time ON login_attempts (ip_hash, attempted_at);
