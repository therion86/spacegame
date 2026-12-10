-- Phase 2, Schritt 1: Forschung und Technologiebaum.
-- Technologien sind imperiumsweit; die Warteschlange gehört dem Imperium.

CREATE TABLE technology_definitions (
    id          TEXT PRIMARY KEY,
    version     INTEGER NOT NULL,
    data_json   TEXT NOT NULL,
    updated_at  TEXT NOT NULL
);

CREATE TABLE empire_technologies (
    empire_id       INTEGER NOT NULL REFERENCES empires(id) ON DELETE CASCADE,
    technology_id   TEXT NOT NULL REFERENCES technology_definitions(id),
    level           INTEGER NOT NULL CHECK (level >= 1),
    researched_at   INTEGER NOT NULL,
    PRIMARY KEY (empire_id, technology_id)
);

-- debits_json: tatsächliche Buchungen je Kolonie {"<colony_id>": {"<ressource>": milli}},
-- damit Stornierungen exakt dorthin erstatten, woher die Kosten stammen.
CREATE TABLE research_orders (
    id              INTEGER PRIMARY KEY,
    world_id        INTEGER NOT NULL REFERENCES worlds(id) ON DELETE CASCADE,
    empire_id       INTEGER NOT NULL REFERENCES empires(id) ON DELETE CASCADE,
    colony_id       INTEGER REFERENCES colonies(id) ON DELETE SET NULL,
    technology_id   TEXT NOT NULL REFERENCES technology_definitions(id),
    target_level    INTEGER NOT NULL CHECK (target_level >= 1),
    status          TEXT NOT NULL CHECK (status IN ('pending','completed','cancelled')),
    start_at        INTEGER NOT NULL,
    finish_at       INTEGER NOT NULL,
    cost_json       TEXT NOT NULL,
    debits_json     TEXT NOT NULL,
    event_id        INTEGER,
    created_at      INTEGER NOT NULL,
    completed_at    INTEGER,
    CHECK (finish_at >= start_at)
);
CREATE INDEX idx_research_orders_empire ON research_orders(empire_id, status, finish_at);
CREATE UNIQUE INDEX uq_research_orders_pending_level ON research_orders(empire_id, technology_id, target_level) WHERE status = 'pending';
