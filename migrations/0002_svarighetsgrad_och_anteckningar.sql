-- Migration number: 0002 	 Svårighetsgrad och egna anteckningar (godkänd 2026-12-21).
-- Lägger endast till kolumner; befintlig data och struktur bevaras.

ALTER TABLE recipes ADD COLUMN difficulty TEXT
  CHECK (difficulty IS NULL OR difficulty IN ('Enkel', 'Medel', 'Avancerad'));

ALTER TABLE recipes ADD COLUMN notes TEXT NOT NULL DEFAULT '';
