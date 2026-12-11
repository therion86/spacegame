-- AETERNIS 0.6.0 – Raumstationen, Schritt 1 (docs/STATION_SYSTEM.md)
-- Tabellen stations und station_module_instances existieren seit 0001; hier kommen Fortschreibung,
-- Anbaudaten, Bauaufträge und die Flottenmission „construct“ (Stationsbau) hinzu.

ALTER TABLE stations ADD COLUMN last_settled_at INTEGER NOT NULL DEFAULT 0;
-- Höchstens eine Station je Himmelskörper
CREATE UNIQUE INDEX uq_stations_orbit ON stations(world_id, orbit_body_id) WHERE orbit_body_id IS NOT NULL;
CREATE INDEX idx_stations_empire ON stations(empire_id);

-- Welcher eigene Anschlusspunkt am Elternmodul sitzt und die Drehung (0–3 Vierteldrehungen) um die Anschlussachse
ALTER TABLE station_module_instances ADD COLUMN attach_point_id TEXT;
ALTER TABLE station_module_instances ADD COLUMN roll INTEGER NOT NULL DEFAULT 0;
ALTER TABLE station_module_instances ADD COLUMN built_at INTEGER;
CREATE INDEX idx_station_modules_station ON station_module_instances(station_id);

-- Bauaufträge je Station, nacheinander abgearbeitet:
--   build   neues Modul (Instanz existiert mit construction_status 'building')
--   upgrade Modulstufe +1
--   tier    Ausbaustufe der Station +1
--   core    Kern nach Ankunft des Konstruktionsschiffs (bereits bezahlt)
CREATE TABLE station_orders (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    station_id      INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    kind            TEXT NOT NULL CHECK (kind IN ('build','upgrade','tier','core')),
    module_instance_id INTEGER REFERENCES station_module_instances(id) ON DELETE CASCADE,
    target_level    INTEGER NOT NULL CHECK (target_level >= 1),
    payer_type      TEXT NOT NULL CHECK (payer_type IN ('station','colony','none')),
    payer_id        INTEGER,
    cost_json       TEXT NOT NULL DEFAULT '{}',
    status          TEXT NOT NULL CHECK (status IN ('pending','completed','cancelled')),
    start_at        INTEGER NOT NULL,
    finish_at       INTEGER NOT NULL,
    event_id        INTEGER,
    created_at      INTEGER NOT NULL,
    completed_at    INTEGER,
    CHECK (finish_at > start_at)
);
CREATE INDEX idx_station_orders_station ON station_orders(station_id, status, start_at);

-- Flottenmission „construct“: Tabelle neu anlegen (CHECK-Liste der Missionen), Daten übernehmen
CREATE TABLE fleet_missions_new (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    empire_id       INTEGER NOT NULL REFERENCES empires(id) ON DELETE CASCADE,
    fleet_id        INTEGER REFERENCES fleets(id) ON DELETE SET NULL,
    mission         TEXT NOT NULL CHECK (mission IN ('explore','transport','station','colonize','construct')),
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
