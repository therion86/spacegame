-- AETERNIS 0.5.0 – Missionsprotokoll überdauert die Flotte.
-- Eine Kolonisierung verbraucht das Kolonieschiff; besteht die Flotte nur daraus, wird sie gelöscht.
-- Auch aufgelöste Flotten verschwinden. Ihr Missionsprotokoll soll erhalten bleiben, daher
-- fleet_id: NOT NULL + ON DELETE CASCADE (0004) → nullable + ON DELETE SET NULL.
-- SQLite kann Fremdschlüssel nicht ändern: Tabelle neu anlegen, Daten kopieren, umbenennen.

CREATE TABLE fleet_missions_new (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    empire_id       INTEGER NOT NULL REFERENCES empires(id) ON DELETE CASCADE,
    fleet_id        INTEGER REFERENCES fleets(id) ON DELETE SET NULL,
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
    cargo_json      TEXT NOT NULL DEFAULT '{}',
    params_json     TEXT NOT NULL DEFAULT '{}',
    result_json     TEXT,
    event_id        INTEGER,
    created_at      INTEGER NOT NULL,
    completed_at    INTEGER,
    CHECK (arrive_at >= depart_at),
    CHECK (return_at IS NULL OR return_at >= depart_at),
    -- Eine laufende Mission gehört immer zu einer Flotte
    CHECK (state IN ('completed','failed') OR fleet_id IS NOT NULL)
);

INSERT INTO fleet_missions_new
    (id, world_id, empire_id, fleet_id, mission, state, origin_coord, origin_colony_id, target_coord, distance_ly,
     depart_at, arrive_at, return_at, fuel_json, cargo_json, params_json, result_json, event_id, created_at, completed_at)
SELECT id, world_id, empire_id, fleet_id, mission, state, origin_coord, origin_colony_id, target_coord, distance_ly,
       depart_at, arrive_at, return_at, fuel_json, cargo_json, params_json, result_json, event_id, created_at, completed_at
FROM fleet_missions;

DROP TABLE fleet_missions;
ALTER TABLE fleet_missions_new RENAME TO fleet_missions;

CREATE INDEX idx_fleet_missions_empire ON fleet_missions(empire_id, state);
CREATE UNIQUE INDEX uq_fleet_missions_active ON fleet_missions(fleet_id) WHERE state IN ('outbound','returning');
