-- Migration number: 0006 	 Återkallbara sessioner.
-- En rad per inloggad session. Sessions-id:t lagras bara som SHA-256 (lib/auth.ts), så en
-- läckt databas ger inga giltiga cookies. Utloggning tar bort raden, så att cookien slutar
-- gälla på servern direkt – även om den har stulits. Utgångna rader rensas vid nästa
-- inloggning. Ny tabell – rör inga befintliga tabeller.
--
-- OBS vid driftsättning: befintliga inloggningar (från före denna migration) blir ogiltiga,
-- så alla enheter behöver logga in en gång till.

CREATE TABLE sessions (
  id_hash    TEXT    PRIMARY KEY,
  created_at INTEGER NOT NULL,   -- sekunder sedan 1970
  expires_at INTEGER NOT NULL    -- sekunder sedan 1970
);

CREATE INDEX idx_sessions_expires ON sessions (expires_at);
