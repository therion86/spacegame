-- Phase 2, Schritt 3: Flotten und Flottenmissionen (Spezifikation Abschnitt 17, docs/FLEETS.md).
--
-- Schiffe wechseln beim Bilden einer Flotte vollständig aus dem Hangar (ship_inventories) in die Flotte
-- (fleet_units) und beim Auflösen zurück. Ein Schiff existiert damit immer genau einmal: im Hangar
-- oder in genau einer Flotte. Ladung liegt im Ressourcenbuch (resource_balances, holder_type 'fleet').

CREATE TABLE fleets (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    empire_id       INTEGER NOT NULL REFERENCES empires(id) ON DELETE CASCADE,
    name            TEXT NOT NULL,
    -- docked: im Orbit von location_coord (an einer eigenen Kolonie, falls colony_id gesetzt)
    -- in_flight: genau eine aktive Mission (fleet_missions.state outbound/returning)
    status          TEXT NOT NULL CHECK (status IN ('docked','in_flight')),
    location_coord  TEXT,
    colony_id       INTEGER REFERENCES colonies(id) ON DELETE SET NULL,
    created_at      INTEGER NOT NULL,
    CHECK ((status = 'docked' AND location_coord IS NOT NULL) OR (status = 'in_flight' AND colony_id IS NULL))
);
CREATE INDEX idx_fleets_empire ON fleets(empire_id, status);
CREATE INDEX idx_fleets_colony ON fleets(colony_id);

CREATE TABLE fleet_units (
    fleet_id    INTEGER NOT NULL REFERENCES fleets(id) ON DELETE CASCADE,
    ship_id     TEXT NOT NULL REFERENCES ship_definitions(id),
    count       INTEGER NOT NULL CHECK (count >= 1),
    PRIMARY KEY (fleet_id, ship_id)
);

-- Persistente Zustandsmaschine einer Mission:
--   outbound → (Ankunft, Missionswirkung) → returning → completed
--   outbound → completed                     (Stationieren, Kolonisieren: Flotte bleibt am Ziel)
--   outbound → returning                     (Rückruf: Umkehr auf halbem Weg)
-- Je Flotte ist höchstens eine Mission aktiv (Teilindex unten).
CREATE TABLE fleet_missions (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    empire_id       INTEGER NOT NULL REFERENCES empires(id) ON DELETE CASCADE,
    fleet_id        INTEGER NOT NULL REFERENCES fleets(id) ON DELETE CASCADE,
    mission         TEXT NOT NULL CHECK (mission IN ('explore','transport','station','colonize')),
    state           TEXT NOT NULL CHECK (state IN ('outbound','returning','completed','failed')),
    origin_coord    TEXT NOT NULL,
    origin_colony_id INTEGER REFERENCES colonies(id) ON DELETE SET NULL,
    target_coord    TEXT NOT NULL,
    distance_ly     REAL NOT NULL CHECK (distance_ly >= 0),
    depart_at       INTEGER NOT NULL,
    arrive_at       INTEGER NOT NULL,
    return_at       INTEGER,
    fuel_json       TEXT NOT NULL,
    cargo_json      TEXT NOT NULL DEFAULT '{}',   -- beim Start geladene Fracht (Milli-Einheiten)
    params_json     TEXT NOT NULL DEFAULT '{}',   -- z. B. Name der neuen Kolonie
    result_json     TEXT,
    event_id        INTEGER,
    created_at      INTEGER NOT NULL,
    completed_at    INTEGER,
    CHECK (arrive_at >= depart_at),
    CHECK (return_at IS NULL OR return_at >= depart_at)
);
CREATE INDEX idx_fleet_missions_empire ON fleet_missions(empire_id, state);
CREATE UNIQUE INDEX uq_fleet_missions_active ON fleet_missions(fleet_id) WHERE state IN ('outbound','returning');
