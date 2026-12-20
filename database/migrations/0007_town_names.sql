-- AETERNIS 0.9.0 – Eigene Städtenamen.
-- Gespeichert werden nur Namen, die der Spieler vergeben hat. Ohne Eintrag gilt der aus dem
-- Planeten-Seed erzeugte Name (Aeternis\Species\TownNames). slot = Gründungsreihenfolge, 0 = Hauptstadt.

CREATE TABLE colony_towns (
    colony_id   INTEGER NOT NULL REFERENCES colonies(id) ON DELETE CASCADE,
    slot        INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 7),
    name        TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 40),
    PRIMARY KEY (colony_id, slot)
) WITHOUT ROWID;
