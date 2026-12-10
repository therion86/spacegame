-- Phase 2, Schritt 2: Orbitalwerft, Schiffstypen und Hangar.
-- Schiffe entstehen in einer Kolonie und liegen dort im Hangar, bis Flotten (eigene Migration) sie aufnehmen.

CREATE TABLE ship_definitions (
    id          TEXT PRIMARY KEY,
    version     INTEGER NOT NULL,
    data_json   TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

-- Hangar: gebaute, nicht einer Flotte zugeordnete Schiffe je Kolonie.
CREATE TABLE ship_inventories (
    colony_id   INTEGER NOT NULL REFERENCES colonies(id) ON DELETE CASCADE,
    ship_id     TEXT NOT NULL REFERENCES ship_definitions(id),
    count       INTEGER NOT NULL CHECK (count >= 0),
    PRIMARY KEY (colony_id, ship_id)
);

-- Werftaufträge laufen je Kolonie nacheinander. Die Schiffe eines Auftrags werden einzeln fertig:
-- Schiff k (1-basiert) ist zum Zeitpunkt start_at + k × unit_ms im Hangar.
-- unit_cost_json: tatsächlich gebuchte Kosten je Schiff in Milli-Einheiten (Grundlage der Erstattung).
CREATE TABLE ship_build_orders (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    colony_id       INTEGER NOT NULL REFERENCES colonies(id) ON DELETE CASCADE,
    ship_id         TEXT NOT NULL REFERENCES ship_definitions(id),
    quantity        INTEGER NOT NULL CHECK (quantity >= 1),
    delivered       INTEGER NOT NULL DEFAULT 0,
    unit_ms         INTEGER NOT NULL CHECK (unit_ms > 0),
    unit_cost_json  TEXT NOT NULL,
    status          TEXT NOT NULL CHECK (status IN ('pending','completed','cancelled')),
    start_at        INTEGER NOT NULL,
    finish_at       INTEGER NOT NULL,
    event_id        INTEGER,
    created_at      INTEGER NOT NULL,
    completed_at    INTEGER,
    CHECK (delivered >= 0 AND delivered <= quantity),
    CHECK (finish_at = start_at + quantity * unit_ms)
);
CREATE INDEX idx_ship_build_orders_colony ON ship_build_orders(colony_id, status, start_at);
