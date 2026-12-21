-- Migration number: 0003 	 Tar bort favoriter och egna anteckningar (beslut 2026-12-21).
-- Kokboken ska inte ha favoriter eller anteckningar. Svårighetsgrad (0002) behålls.

ALTER TABLE recipes DROP COLUMN notes;
ALTER TABLE recipes DROP COLUMN is_favorite;
