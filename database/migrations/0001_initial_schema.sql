-- AETERNIS – Initiales Schema (Phase 0/1)
-- Zeitstempel: INTEGER Millisekunden seit Unix-Epoche (UTC), Spielzeit der Welt.
-- Ressourcenmengen: INTEGER in Milli-Einheiten (1 Einheit = 1000).

-- ---------------------------------------------------------------------------
-- Statische Inhaltsdefinitionen (werden von bin/migrate.php aus config/ installiert)
-- ---------------------------------------------------------------------------
CREATE TABLE resource_definitions (
    id          TEXT PRIMARY KEY,
    version     INTEGER NOT NULL,
    data_json   TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

CREATE TABLE building_definitions (
    id          TEXT PRIMARY KEY,
    version     INTEGER NOT NULL,
    data_json   TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

CREATE TABLE species_definitions (
    id          TEXT PRIMARY KEY,
    version     INTEGER NOT NULL,
    data_json   TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

CREATE TABLE station_module_definitions (
    id          TEXT PRIMARY KEY,
    version     INTEGER NOT NULL,
    data_json   TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Benutzer, Welten (= Spielstände), Imperien
-- ---------------------------------------------------------------------------
CREATE TABLE users (
    id              INTEGER PRIMARY KEY,
    username        TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash   TEXT,
    is_local_default INTEGER NOT NULL DEFAULT 0,
    created_at      TEXT NOT NULL
);

CREATE TABLE worlds (
    id                  INTEGER PRIMARY KEY,
    user_id             INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name                TEXT NOT NULL,
    seed                INTEGER NOT NULL,
    generator_version   INTEGER NOT NULL,
    speed               INTEGER NOT NULL DEFAULT 1 CHECK (speed BETWEEN 1 AND 1000),
    ai_difficulty       TEXT NOT NULL DEFAULT 'normal',
    dev_mode            INTEGER NOT NULL DEFAULT 0,
    time_offset_ms      INTEGER NOT NULL DEFAULT 0 CHECK (time_offset_ms >= 0),
    status              TEXT NOT NULL DEFAULT 'setup' CHECK (status IN ('setup','active')),
    save_version        INTEGER NOT NULL DEFAULT 1,
    created_at          TEXT NOT NULL,
    last_played_at      TEXT
);
CREATE INDEX idx_worlds_user ON worlds(user_id);

CREATE TABLE game_settings (
    world_id    INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    key         TEXT NOT NULL,
    value       TEXT NOT NULL,
    PRIMARY KEY (world_id, key)
);

-- Markiert Welten, die als Ganzes vom Besitzer gelöscht werden (Spielstand löschen).
-- Nur in diesem Fall dürfen Heimatplaneten-Kolonien mitgelöscht werden.
-- Bewusst ohne Foreign Key, damit der Eintrag während der Kaskade bestehen bleibt.
CREATE TABLE world_purges (
    world_id    INTEGER PRIMARY KEY,
    purged_at   TEXT NOT NULL
);

CREATE TABLE empires (
    id                  INTEGER PRIMARY KEY,
    world_id            INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    user_id             INTEGER REFERENCES users(id) ON DELETE SET NULL,
    name                TEXT NOT NULL,
    species_id          TEXT NOT NULL REFERENCES species_definitions(id),
    color_primary       TEXT NOT NULL,
    color_secondary     TEXT NOT NULL,
    flag_json           TEXT NOT NULL DEFAULT '{}',
    is_ai               INTEGER NOT NULL DEFAULT 0,
    ai_personality      TEXT,
    homeworld_body_id   INTEGER REFERENCES celestial_bodies(id) DEFERRABLE INITIALLY DEFERRED,
    created_at          TEXT NOT NULL,
    UNIQUE (world_id, name)
);
CREATE INDEX idx_empires_world ON empires(world_id);

-- ---------------------------------------------------------------------------
-- Universum: nur entdeckte, besiedelte oder veränderte Objekte werden gespeichert.
-- Alle übrigen Himmelskörper werden aus Seed + Koordinate rekonstruiert.
-- ---------------------------------------------------------------------------
CREATE TABLE celestial_bodies (
    id                  INTEGER PRIMARY KEY,
    world_id            INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    coord               TEXT NOT NULL,
    galaxy              INTEGER NOT NULL,
    sector              INTEGER NOT NULL,
    system              INTEGER NOT NULL,
    planet              INTEGER NOT NULL,
    moon                INTEGER NOT NULL DEFAULT 0,
    seed                INTEGER NOT NULL,
    generator_version   INTEGER NOT NULL,
    body_type           TEXT NOT NULL,
    created_at          TEXT NOT NULL,
    UNIQUE (world_id, coord),
    UNIQUE (id, world_id)
);
CREATE INDEX idx_bodies_system ON celestial_bodies(world_id, galaxy, sector, system);

-- Versionierte Umweltveränderungen (Terraforming, Verschmutzung) – Planet-DNA bleibt unverändert.
CREATE TABLE planet_environment_history (
    id              INTEGER PRIMARY KEY,
    body_id         INTEGER NOT NULL REFERENCES celestial_bodies(id) ON DELETE CASCADE,
    version         INTEGER NOT NULL,
    changes_json    TEXT NOT NULL,
    game_time_ms    INTEGER NOT NULL,
    UNIQUE (body_id, version)
);

CREATE TABLE colonies (
    id                  INTEGER PRIMARY KEY,
    world_id            INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    body_id             INTEGER NOT NULL UNIQUE,
    empire_id           INTEGER NOT NULL,
    name                TEXT NOT NULL,
    is_homeworld        INTEGER NOT NULL DEFAULT 0 CHECK (is_homeworld IN (0,1)),
    founded_at          INTEGER NOT NULL,
    last_settled_at     INTEGER NOT NULL,
    last_raided_at      INTEGER,
    development_stage   INTEGER NOT NULL DEFAULT 1,
    -- Weltzugehörigkeit von Körper und Imperium wird über zusammengesetzte Schlüssel erzwungen.
    FOREIGN KEY (body_id, world_id) REFERENCES celestial_bodies(id, world_id) ON DELETE CASCADE,
    FOREIGN KEY (empire_id) REFERENCES empires(id) ON DELETE CASCADE
);
CREATE INDEX idx_colonies_empire ON colonies(empire_id);
CREATE UNIQUE INDEX uq_colonies_one_homeworld ON colonies(empire_id) WHERE is_homeworld = 1;

-- ---------------------------------------------------------------------------
-- Heimatplanetenschutz (Abschnitt 8) – zweite Verteidigungslinie auf Datenbankebene.
-- Die erste Linie ist Aeternis\Domain\Homeworld\HomeworldGuard.
-- ---------------------------------------------------------------------------
CREATE TRIGGER trg_homeworld_no_owner_change
BEFORE UPDATE OF empire_id ON colonies
WHEN OLD.is_homeworld = 1 AND NEW.empire_id IS NOT OLD.empire_id
BEGIN
    SELECT RAISE(ABORT, 'HOMEWORLD_PROTECTED: owner change forbidden');
END;

CREATE TRIGGER trg_homeworld_no_unflag
BEFORE UPDATE OF is_homeworld ON colonies
WHEN OLD.is_homeworld = 1 AND NEW.is_homeworld <> 1
BEGIN
    SELECT RAISE(ABORT, 'HOMEWORLD_PROTECTED: homeworld flag is immutable');
END;

CREATE TRIGGER trg_homeworld_no_body_change
BEFORE UPDATE OF body_id, world_id ON colonies
WHEN OLD.is_homeworld = 1 AND (NEW.body_id IS NOT OLD.body_id OR NEW.world_id IS NOT OLD.world_id)
BEGIN
    SELECT RAISE(ABORT, 'HOMEWORLD_PROTECTED: homeworld location is immutable');
END;

CREATE TRIGGER trg_homeworld_no_delete
BEFORE DELETE ON colonies
WHEN OLD.is_homeworld = 1
 AND NOT EXISTS (SELECT 1 FROM world_purges WHERE world_id = OLD.world_id)
BEGIN
    SELECT RAISE(ABORT, 'HOMEWORLD_PROTECTED: homeworld colony cannot be deleted');
END;

CREATE TRIGGER trg_homeworld_body_no_delete
BEFORE DELETE ON celestial_bodies
WHEN EXISTS (SELECT 1 FROM colonies c WHERE c.body_id = OLD.id AND c.is_homeworld = 1)
 AND NOT EXISTS (SELECT 1 FROM world_purges WHERE world_id = OLD.world_id)
BEGIN
    SELECT RAISE(ABORT, 'HOMEWORLD_PROTECTED: homeworld body cannot be deleted');
END;

CREATE TRIGGER trg_empire_homeworld_immutable
BEFORE UPDATE OF homeworld_body_id ON empires
WHEN OLD.homeworld_body_id IS NOT NULL AND NEW.homeworld_body_id IS NOT OLD.homeworld_body_id
BEGIN
    SELECT RAISE(ABORT, 'HOMEWORLD_PROTECTED: empire homeworld is immutable');
END;

CREATE TRIGGER trg_empire_homeworld_no_delete
BEFORE DELETE ON empires
WHEN OLD.homeworld_body_id IS NOT NULL
 AND NOT EXISTS (SELECT 1 FROM world_purges WHERE world_id = OLD.world_id)
BEGIN
    SELECT RAISE(ABORT, 'HOMEWORLD_PROTECTED: established empire cannot be removed');
END;

-- Homeworld muss bei Einfügen zur Kolonie des Imperiums passen.
CREATE TRIGGER trg_homeworld_insert_consistency
BEFORE INSERT ON colonies
WHEN NEW.is_homeworld = 1
 AND NOT EXISTS (SELECT 1 FROM empires e WHERE e.id = NEW.empire_id AND e.world_id = NEW.world_id)
BEGIN
    SELECT RAISE(ABORT, 'HOMEWORLD_PROTECTED: empire/world mismatch');
END;

CREATE TRIGGER trg_colony_empire_same_world
BEFORE INSERT ON colonies
WHEN NOT EXISTS (SELECT 1 FROM empires e WHERE e.id = NEW.empire_id AND e.world_id = NEW.world_id)
BEGIN
    SELECT RAISE(ABORT, 'WORLD_MISMATCH: empire belongs to another world');
END;

CREATE TRIGGER trg_colony_empire_same_world_upd
BEFORE UPDATE OF empire_id ON colonies
WHEN NOT EXISTS (SELECT 1 FROM empires e WHERE e.id = NEW.empire_id AND e.world_id = NEW.world_id)
BEGIN
    SELECT RAISE(ABORT, 'WORLD_MISMATCH: empire belongs to another world');
END;

-- ---------------------------------------------------------------------------
-- Entdeckungen (Fog of War)
-- ---------------------------------------------------------------------------
CREATE TABLE discovered_objects (
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    empire_id       INTEGER NOT NULL REFERENCES empires(id) ON DELETE CASCADE,
    object_type     TEXT NOT NULL CHECK (object_type IN ('system','body','sector')),
    coord           TEXT NOT NULL,
    detail_level    INTEGER NOT NULL DEFAULT 1,
    discovered_at   INTEGER NOT NULL,
    PRIMARY KEY (empire_id, object_type, coord)
);

-- ---------------------------------------------------------------------------
-- Wirtschaft
-- ---------------------------------------------------------------------------
CREATE TABLE resource_balances (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    holder_type     TEXT NOT NULL CHECK (holder_type IN ('colony','station','fleet','empire')),
    holder_id       INTEGER NOT NULL,
    resource_id     TEXT NOT NULL REFERENCES resource_definitions(id),
    amount          INTEGER NOT NULL CHECK (amount >= 0),
    UNIQUE (holder_type, holder_id, resource_id)
);
CREATE INDEX idx_balances_world ON resource_balances(world_id);

CREATE TABLE resource_transactions (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    holder_type     TEXT NOT NULL,
    holder_id       INTEGER NOT NULL,
    resource_id     TEXT NOT NULL,
    delta           INTEGER NOT NULL,
    reason          TEXT NOT NULL,
    ref_type        TEXT,
    ref_id          INTEGER,
    game_time_ms    INTEGER NOT NULL
);
CREATE INDEX idx_rtx_holder ON resource_transactions(holder_type, holder_id, game_time_ms);

CREATE TABLE building_instances (
    id              INTEGER PRIMARY KEY,
    colony_id       INTEGER NOT NULL REFERENCES colonies(id) ON DELETE CASCADE,
    building_id     TEXT NOT NULL REFERENCES building_definitions(id),
    level           INTEGER NOT NULL CHECK (level >= 0),
    enabled         INTEGER NOT NULL DEFAULT 1,
    UNIQUE (colony_id, building_id)
);

CREATE TABLE build_orders (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    colony_id       INTEGER NOT NULL REFERENCES colonies(id) ON DELETE CASCADE,
    building_id     TEXT NOT NULL REFERENCES building_definitions(id),
    target_level    INTEGER NOT NULL CHECK (target_level >= 1),
    status          TEXT NOT NULL CHECK (status IN ('pending','completed','cancelled')),
    start_at        INTEGER NOT NULL,
    finish_at       INTEGER NOT NULL,
    cost_json       TEXT NOT NULL,
    event_id        INTEGER,
    created_at      INTEGER NOT NULL,
    completed_at    INTEGER,
    CHECK (finish_at >= start_at)
);
CREATE INDEX idx_build_orders_colony ON build_orders(colony_id, status, finish_at);
CREATE UNIQUE INDEX uq_build_orders_pending_level ON build_orders(colony_id, building_id, target_level) WHERE status = 'pending';

CREATE TABLE production_priorities (
    colony_id       INTEGER NOT NULL REFERENCES colonies(id) ON DELETE CASCADE,
    building_id     TEXT NOT NULL,
    priority        INTEGER NOT NULL DEFAULT 50,
    PRIMARY KEY (colony_id, building_id)
);

-- ---------------------------------------------------------------------------
-- Simulation
-- ---------------------------------------------------------------------------
CREATE TABLE scheduled_events (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    event_type      TEXT NOT NULL,
    event_version   INTEGER NOT NULL DEFAULT 1,
    entity_type     TEXT NOT NULL,
    entity_id       INTEGER NOT NULL,
    run_at          INTEGER NOT NULL,
    priority        INTEGER NOT NULL DEFAULT 100,
    status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','cancelled','failed')),
    payload_json    TEXT NOT NULL DEFAULT '{}',
    attempts        INTEGER NOT NULL DEFAULT 0,
    last_error      TEXT,
    created_at      INTEGER NOT NULL,
    processed_at    INTEGER
);
CREATE INDEX idx_events_due ON scheduled_events(status, world_id, run_at, priority, id);

CREATE TABLE processed_events (
    event_id        INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL,
    processed_at    INTEGER NOT NULL,
    result_json     TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE simulation_state (
    world_id            INTEGER PRIMARY KEY REFERENCES worlds(id) ON DELETE CASCADE,
    last_processed_at   INTEGER NOT NULL,
    events_processed    INTEGER NOT NULL DEFAULT 0,
    updated_at          TEXT NOT NULL
);

CREATE TABLE worker_leases (
    name            TEXT PRIMARY KEY,
    holder          TEXT NOT NULL,
    acquired_at     INTEGER NOT NULL,
    expires_at      INTEGER NOT NULL,
    heartbeat_at    INTEGER NOT NULL
);

CREATE TABLE notifications (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    empire_id       INTEGER NOT NULL REFERENCES empires(id) ON DELETE CASCADE,
    category        TEXT NOT NULL,
    title           TEXT NOT NULL,
    body            TEXT NOT NULL DEFAULT '',
    data_json       TEXT NOT NULL DEFAULT '{}',
    game_time_ms    INTEGER NOT NULL,
    read_at         INTEGER
);
CREATE INDEX idx_notifications_empire ON notifications(empire_id, id);

CREATE TABLE idempotency_keys (
    user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    idem_key        TEXT NOT NULL,
    endpoint        TEXT NOT NULL,
    response_json   TEXT NOT NULL,
    status_code     INTEGER NOT NULL,
    created_at      INTEGER NOT NULL,
    PRIMARY KEY (user_id, idem_key)
);

CREATE TABLE generated_assets (
    id              INTEGER PRIMARY KEY,
    kind            TEXT NOT NULL,
    asset_key       TEXT NOT NULL UNIQUE,
    provider        TEXT NOT NULL,
    prompt          TEXT,
    seed            INTEGER,
    asset_version   INTEGER NOT NULL,
    path            TEXT NOT NULL,
    created_at      TEXT NOT NULL
);

-- ---------------------------------------------------------------------------
-- Raumstationen – Datenmodell bereits angelegt (Implementierung: Phase 3)
-- ---------------------------------------------------------------------------
CREATE TABLE stations (
    id                  INTEGER PRIMARY KEY,
    world_id            INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    empire_id           INTEGER NOT NULL REFERENCES empires(id) ON DELETE CASCADE,
    coord               TEXT NOT NULL,
    orbit_body_id       INTEGER REFERENCES celestial_bodies(id) ON DELETE SET NULL,
    name                TEXT NOT NULL,
    species_design      TEXT NOT NULL,
    tier                INTEGER NOT NULL DEFAULT 1 CHECK (tier BETWEEN 1 AND 7),
    core_definition_id  TEXT NOT NULL,
    structural_integrity INTEGER NOT NULL DEFAULT 1000,
    config_hash         TEXT,
    created_at          INTEGER NOT NULL
);

CREATE TABLE station_module_instances (
    id                      INTEGER PRIMARY KEY,
    station_id              INTEGER NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
    module_definition_id    TEXT NOT NULL REFERENCES station_module_definitions(id),
    parent_module_id        INTEGER REFERENCES station_module_instances(id) ON DELETE CASCADE,
    connection_point_id     TEXT,
    position_x              REAL NOT NULL DEFAULT 0,
    position_y              REAL NOT NULL DEFAULT 0,
    position_z              REAL NOT NULL DEFAULT 0,
    rotation_x              REAL NOT NULL DEFAULT 0,
    rotation_y              REAL NOT NULL DEFAULT 0,
    rotation_z              REAL NOT NULL DEFAULT 0,
    module_level            INTEGER NOT NULL DEFAULT 1,
    construction_status     TEXT NOT NULL DEFAULT 'planned',
    health                  INTEGER NOT NULL DEFAULT 1000,
    operational_status      TEXT NOT NULL DEFAULT 'offline',
    design_version          INTEGER NOT NULL DEFAULT 1,
    UNIQUE (parent_module_id, connection_point_id)
);
