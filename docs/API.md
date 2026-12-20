# HTTP-API `/api/v1`

JSON über HTTP. Implementiert in `src/Http/Kernel.php`.

## Allgemeines

- **Sitzung:** Cookie-basierte PHP-Session. Im Singleplayer-Modus (`AETERNIS_SINGLEPLAYER_AUTOLOGIN=true`, Standard) wird automatisch der lokale Benutzer „kommandant“ verwendet.
- **CSRF:** Alle `POST`/`DELETE`-Aufrufe benötigen den Kopf `X-CSRF-Token` mit dem Wert aus `GET /session`.
- **Idempotenz:** `POST /worlds`, `POST /worlds/{id}/found`, `POST /build-orders`, `POST /research-orders` und `POST /ship-orders` akzeptieren `Idempotency-Key`; eine Wiederholung liefert die gespeicherte Antwort statt einer zweiten Ausführung.
- **Ratenbegrenzung:** Token-Bucket je Sitzung (lesend 240/40 s⁻¹, schreibend 40/4 s⁻¹) → `429 RATE_LIMITED`.
- **Nachholen:** Vor welt- oder koloniebezogenen Abfragen verarbeitet der Server bis zu 200 überfällige Ereignisse der Welt. Antworten enthalten dann `simulation: {catching_up, processed, remaining}`.
- **Fehlerformat:** `{"error": {"code": "...", "message": "...", "details": {...}}}`

| Code | HTTP | Bedeutung |
|---|---|---|
| `VALIDATION` | 422 | Eingabe ungültig (`details.field`) |
| `CSRF_INVALID` | 403 | Token fehlt/falsch |
| `NOT_FOUND` | 404 | Ressource existiert nicht oder gehört nicht dem Benutzer |
| `HOMEWORLD_PROTECTED` | 403 | Aktion würde den Heimatplaneten verletzen |
| `UNSUITABLE_PLANET`, `ALREADY_FOUNDED`, `ALREADY_COLONIZED` | 422/409 | Gründung nicht möglich |
| `INSUFFICIENT_RESOURCES` | 422 | `details.missing` je Ressource |
| `QUEUE_FULL`, `MAX_LEVEL`, `NO_FIELDS`, `REQUIREMENTS_NOT_MET` | 422 | Bauregeln |
| `CANCEL_ORDER`, `ALREADY_DONE` | 422/409 | Stornierung nicht möglich |
| `DEV_MODE_REQUIRED` | 403 | Zeitsprung nur in Entwicklungswelten |
| `INVALID_SAVE` | 422 | Import abgelehnt |
| `IDEMPOTENCY_CONFLICT` | 409 | Idempotency-Key bereits für eine andere Aktion verwendet |
| `RATE_LIMITED` | 429 | |
| `DATABASE_ERROR` | 503 | vorübergehender Datenbankfehler |

## Endpunkte

### System und Konto
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/health` | Status, Version, Schemaversion, Serverzeit |
| GET | `/session` | Benutzer, `csrf_token`, Serverzeit |
| GET | `/meta` | Spezies (mit `architecture`), Ressourcen, Gebäude-Metadaten (mit `max_level`), Geschwindigkeiten, Schwierigkeiten, Gründungsgrenzwerte, Namen der Entwicklungsstufen (`development_stages`) |
| POST | `/auth/register`, `/auth/login`, `/auth/logout` | Passwortkonten (Mehrspieler-Vorbereitung) |

### Spielstände
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/worlds` | Spielstände des Benutzers |
| POST | `/worlds` | Neu anlegen: `name`, `empire_name`, `species_id`, `color_primary`, `color_secondary`, `flag{symbol,pattern}`, `ai_difficulty`, `speed`, `seed` → 201 |
| GET | `/worlds/{id}` | Welt, Imperium, Kolonien, Zeitinformationen |
| DELETE | `/worlds/{id}` | Spielstand vollständig löschen |
| POST | `/worlds/{id}/found` | Heimatplanet gründen: `coord`, `colony_name` → 201 `{colony_id}` |
| GET | `/worlds/{id}/export` | Export (`format: aeternis-save`, Version 1) |
| POST | `/worlds/import` | Import eines Exports → 201 `{world_id}` |
| POST | `/worlds/{id}/dev/advance` | Nur Entwicklungswelten: `hours` vorspulen, fällige Ereignisse verarbeiten |

### Universum
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/worlds/{id}/galaxies` | 16 Galaxien mit Typ, Position, Systemschätzung |
| GET | `/worlds/{id}/galaxies/{g}` | Dichtekarte (4096 Sektoren), eigene und erkundete Sektoren |
| GET | `/worlds/{id}/galaxies/{g}/sectors/{s}` | Systeme eines Sektors; während der Einrichtung mit `suitable_count` |
| GET | `/worlds/{id}/system?coord=G-…/SEC-…/SYS-…` | Stern, Körper mit Planeten-DNA, Bewohnbarkeit, Besitzer (`owner`: Imperium, `species_id`, Farbe, Kolonie, Heimatplanet, Entwicklungsstufe, `orbital`: `{satellites, air_traffic}` aus den Forschungsstufen), `homeworld_eligible`; unbekannte Systeme ohne Körper (`known: false`) |

### Kolonien und Gebäude
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/colonies/{id}` (Alias `/planets/{id}`) | Bestände (projiziert auf jetzt), Raten, Lager, Energie, Stufen, Warteschlange, Planet, Entwicklung (`development`: `stage`, stetiger `value` 1,0–8,0, `name`, `total_levels`, `next_stage`, `next_stage_levels`), sichtbare Infrastruktur (`orbital`: `satellites`, `air_traffic`) |
| GET | `/colonies/{id}/buildings` | Katalog mit Kosten, Dauer, Wirkung der nächsten Stufe, Voraussetzungen |
| POST | `/build-orders` | `colony_id`, `building_id` → 201 Auftrag |
| DELETE | `/build-orders/{id}` | Letzten Auftrag stornieren (100 % bzw. 75 % Erstattung) |
| GET | `/worlds/{id}/research` | Technologiebaum (Stufe, Kosten, Dauer, Voraussetzungen, `unmet`, Wirkung, Freischaltungen), Warteschlange, imperiumsweiter Forschungspunktevorrat mit Rate, Laborstufen, aktive Boni |
| POST | `/research-orders` | `colony_id` (zahlt das Material), `technology_id` → 201 Auftrag. Fehler: `REQUIREMENTS_NOT_MET`, `INSUFFICIENT_RESOURCES` (`missing`), `QUEUE_FULL`, `MAX_LEVEL` |
| DELETE | `/research-orders/{id}` | Letztes Projekt abbrechen; Erstattung an die zahlenden Kolonien |
| GET | `/colonies/{id}/shipyard` | Orbitalwerft: Stufe, Schiffstypen (Kosten und Bauzeit je Schiff, Kennwerte, `unmet`), Warteschlange, Hangar, Modifikatoren (siehe `SHIPS.md`) |
| POST | `/ship-orders` | `colony_id`, `ship_id`, `quantity` (Ganzzahl 1–50) → 201 Auftrag. Fehler: `NO_SHIPYARD`, `REQUIREMENTS_NOT_MET`, `INVALID_QUANTITY`, `UNKNOWN_SHIP`, `QUEUE_FULL`, `INSUFFICIENT_RESOURCES` |
| DELETE | `/ship-orders/{id}` | Letzten Werftauftrag stornieren: fertige Schiffe bleiben, begonnenes 75 %, übrige 100 % Erstattung |
| POST | `/colonies/{id}/rename` | `name` (2–40 Zeichen): benennt den Planeten bzw. die Kolonie um. Antwort `{name}` |
| POST | `/colonies/{id}/towns/{slot}/rename` | `name`: benennt die Stadt `slot` (0 = Hauptstadt … 7) um, leer = erzeugter Name. Antwort `{towns}` wie in der Kolonieansicht: `slot`, `name`, `custom` |
| POST | `/colonies/{id}/abandon` | Kolonie aufgeben – für Heimatplaneten immer `403 HOMEWORLD_PROTECTED` |

### Flotten und Missionen (siehe `FLEETS.md`)
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/worlds/{id}/fleets` | Flotten des Imperiums (Schiffe, Tempo, Reichweite, Frachtraum, Fracht, laufende Mission), Hangars je Kolonie, letzte 10 abgeschlossene Missionen, `missions`, `transportable` |
| POST | `/fleets` | `colony_id`, `name`, `ships` (`{ship_id: Anzahl}`) → 201 `fleet_id`. Fehler: `NOT_ENOUGH_SHIPS`, `NO_SHIPS`, `INVALID_QUANTITY`, `UNKNOWN_SHIP` |
| POST | `/fleets/{id}/rename` | `name` |
| POST | `/fleets/{id}/split` | `ships`, `name` → 201 `fleet_id` der neuen Flotte (nur angedockt) |
| POST | `/fleets/{id}/merge` | `fleet_id` der aufzunehmenden Flotte (beide angedockt am selben Ort, sonst `NOT_SAME_LOCATION`) |
| DELETE | `/fleets/{id}` | Auflösen: Schiffe in den Hangar, Fracht ins Lager (nur bei eigener Kolonie, sonst `NOT_AT_COLONY`) |
| POST | `/fleets/{id}/mission-plan` | `mission` (`explore`/`transport`/`station`/`colonize`/`construct`), `target` (Koordinate), optional `cargo`, `colony_name` bzw. `station_name` → Vorschau ohne Wirkung (`plan`: Flugzeit, Ankunft, Rückkehr, Treibstoff, Fracht, `missing`, `risks`, `can_launch`) |
| POST | `/fleets/{id}/missions` | wie Vorschau, startet die Mission → 201. Fehler: `FLEET_BUSY`, `INVALID_TARGET`, `UNKNOWN_TARGET`, `OUT_OF_RANGE`, `NO_COLONY_SHIP`, `UNSUITABLE_PLANET`, `ALREADY_COLONIZED`, `CARGO_EXCEEDS_CAPACITY`, `NOT_AT_COLONY`, `INSUFFICIENT_RESOURCES` |
| POST | `/fleets/{id}/recall` | Rückruf auf dem Hinflug → `return_at`; sonst `409 NOT_RECALLABLE` |

Fremde Flotten liefern wie fremde Kolonien `404`. Für `construct` kommen hinzu: `NO_CONSTRUCTION_SHIP`, `REQUIREMENTS_NOT_MET` (Raumstationstechnik fehlt), `STATION_EXISTS`; der Bausatz (`target.kit`) wird beim Start bezahlt.

### Raumstationen (siehe `STATION_SYSTEM.md`)
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/worlds/{id}/stations` | Stationen des Imperiums (Kurzform ohne Katalog) |
| GET | `/stations/{id}` | Vollansicht für den Editor: Module mit Lage, Stufe, Zustand, Energie, Kennwerten, Ausbaukosten; `free_points`, `stats`, `stocks`, `queue`, `payers`, `catalog` (mit `unmet`), `next_tier`, `config_hash` |
| POST | `/stations/{id}/rename` | `name` |
| POST | `/stations/{id}/module-plan` | `module_id`, `parent_id`, `point_id`, `roll` (0–3), `payer` (`station` oder Kolonie-ID) → Vorschau: Lage, Kosten, Dauer, Werte vorher/nachher, Warnungen, `missing`, `can_build` |
| POST | `/stations/{id}/modules` | wie Vorschau, erteilt den Bauauftrag → 201 (idempotent). Fehler: `UNKNOWN_MODULE`, `CORE_UNIQUE`, `INVALID_PARENT`, `UNKNOWN_POINT`, `POINT_OCCUPIED` (409), `INCOMPATIBLE_CONNECTION`, `COLLISION`, `SLOTS_EXCEEDED`, `REQUIREMENTS_NOT_MET`, `INVALID_PAYER`, `INSUFFICIENT_RESOURCES`, `QUEUE_FULL` (409) |
| POST | `/stations/{id}/modules/{module}/upgrade` | `payer` → 201. Fehler zusätzlich `MODULE_BUSY`, `MAX_LEVEL` |
| POST | `/stations/{id}/modules/{module}/toggle` | `enabled` (bool). Fehler: `CORE_REQUIRED` (Kern lässt sich nicht abschalten), `MODULE_BUSY` (Modul im Bau) |
| DELETE | `/stations/{id}/modules/{module}` | Abriss, 50 % der Kosten ins Stationslager. Fehler: `CORE_REQUIRED`, `MODULE_BUSY`, `HAS_CHILDREN` (409) |
| POST | `/stations/{id}/tier` | Ausbaustufe +1 (`payer`) → 201. Fehler `MAX_TIER`, `REQUIREMENTS_NOT_MET` |
| DELETE | `/stations/{id}/orders/{order}` | letzten Auftrag stornieren (100 % vor Beginn, 75 % danach); sonst `CANCEL_ORDER` |

Fremde Stationen liefern `404`. Vor jeder Antwort wird die Simulation der Welt nachgeholt.

### Meldungen
| Methode | Pfad | Beschreibung |
|---|---|---|
| GET | `/worlds/{id}/notifications` | neueste Meldungen, Anzahl ungelesen |
| POST | `/worlds/{id}/notifications/read` | alle als gelesen markieren |
