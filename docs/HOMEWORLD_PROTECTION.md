# Heimatplanetenschutz (verbindlich)

Der bei Spielbeginn frei gewählte Heimatplanet eines Imperiums bleibt dauerhaft in dessen Besitz. Er kann weder erobert, übertragen, verkauft, aufgegeben, zerstört noch gelöscht werden – durch niemanden, auch nicht durch KI, Diplomatie, Superwaffen, Import oder direkten Datenbankzugriff. Einzige Ausnahme: Der Besitzer löscht den **gesamten Spielstand**.

## Zwei Verteidigungslinien

### 1. Spiellogik

`Aeternis\Domain\Homeworld\HomeworldGuard` ist die einzige fachliche Instanz für diese Entscheidungen. Alle Systeme rufen sie über `ColonyOwnershipService` auf:

| Methode | Regel |
|---|---|
| `assertOwnershipChangeAllowed($colony, $reason)` | Heimatplanet → `HOMEWORLD_PROTECTED` (403) für jeden Grund: `conquest`, `treaty`, `sale`, `abandon`, `sabotage`, `superweapon`, `ai_action`, `import`, `admin`. Unbekannte Gründe sind ein Programmierfehler. |
| `assertRemovalAllowed($colony, $reason)` | Heimatplanet kann nicht aufgegeben/zerstört/entfernt werden. |
| `lootable($stock, $isHomeworld)` | Geschützte Reserve: max(35 % des Bestands, 2000 Einheiten) ist nie plünderbar; vom Rest höchstens 25 % je Angriff. |
| `canBeRaided($colony, $now)` | 12 h Schutzzeit nach einem Überfall. |
| `applyInfrastructureDamage($levels, $damage, $isHomeworld)` | Kolonieverwaltung, Metall-/Kristallmine, Solarkraftwerk, Wasserförderung fallen nie unter Stufe 1 → Produktionsfähigkeit bleibt erhalten. |
| `clampDisruptionMs($ms, $isHomeworld)` | Blockaden/Sabotage höchstens 6 h. |

Parameter: `config/balance/balance.php` → `homeworld`. Plünderung, Raids, Infrastrukturschäden und Störungen werden erst ab Phase 5 ausgelöst; die Regeln existieren und sind getestet, damit Kampf und Spionage sie nur noch aufrufen müssen.

### 2. Datenbank (Migration 0001)

| Trigger / Index | Verhindert |
|---|---|
| `trg_homeworld_no_owner_change` | `UPDATE colonies SET empire_id` bei Heimatplaneten |
| `trg_homeworld_no_unflag` | Entfernen von `is_homeworld` |
| `trg_homeworld_no_body_change` | Verlegen auf anderen Körper/andere Welt |
| `trg_homeworld_no_delete` | Löschen der Kolonie (außer Welt steht in `world_purges`) |
| `trg_homeworld_body_no_delete` | Löschen des Himmelskörpers |
| `trg_empire_homeworld_immutable` | Ändern/Entfernen von `empires.homeworld_body_id` |
| `trg_empire_homeworld_no_delete` | Löschen eines Imperiums mit Heimatplanet |
| `trg_homeworld_insert_consistency`, `trg_colony_empire_same_world*` | Heimatplanet eines Imperiums aus anderer Welt |
| `uq_colonies_one_homeworld` | zweiter Heimatplanet desselben Imperiums |

Auch ein `DELETE FROM worlds` ohne Marker scheitert, weil die Kaskade die Trigger auslöst. `WorldService::delete` setzt den Marker in `world_purges`, löscht die Welt und entfernt den Marker in derselben Transaktion.

Der HTTP-Kernel bildet Trigger-Fehler (`HOMEWORLD_PROTECTED: …`) auf `403 HOMEWORLD_PROTECTED` ab.

## Import

`SaveGameTransfer::import` verlangt genau einen Heimatplaneten je Imperium, passend zu `homeworld_body_id`; sonst `INVALID_SAVE`. Ein abgelehnter Import hinterlässt nichts (eine Transaktion).

## Tests

`tests/Integration/HomeworldProtectionTest.php`:

- Gründung setzt Markierung und `homeworld_body_id` konsistent.
- Übertragung für alle Gründe blockiert; Aufgabe und Zerstörung blockiert; normale Kolonien dürfen übertragen und aufgegeben werden.
- Direkte SQL-Umgehung: Besitzwechsel, Entmarkierung, Verlegung, Löschen von Kolonie/Körper/Imperium, Ändern/NULL-Setzen der Imperiumsheimat, zweiter Heimatplanet – alle abgewiesen.
- Zweite Gründung, ungeeigneter Planet (Gasriese) abgewiesen.
- Nur vollständiges Löschen der Welt entfernt den Heimatplaneten; ohne Marker scheitert es.
- Manipulierter Import ohne Heimatplanet abgewiesen, ohne Rückstände.
- Flotten (0.5.0): Kolonisieren eines fremden oder des eigenen Heimatplaneten → `ALREADY_COLONIZED`; Transport und Stationierung bei fremden Heimatplaneten → `INVALID_TARGET`; `ColonyOwnershipService::establish` auf besetztem Körper → `ALREADY_COLONIZED`; zweite Kolonie per SQL auf demselben Körper scheitert an `UNIQUE colonies.body_id`. Neue Kolonien entstehen ausschließlich über `establish` und nie als Heimatplanet.
- Raumstationen (0.6.0): Stationsbau (`construct`) am fremden Heimatplaneten → `INVALID_TARGET`, ebenso `StationService::found` direkt. Stationen verändern keine Kolonie: Sie bezahlen nur aus dem eigenen Lager oder eigenen Kolonien im selben System (`INVALID_PAYER`). Ein Import mit einer Station über einer fremden Kolonie wird abgewiesen (`StationTest`).

`tests/Unit/HomeworldGuardTest.php`: Reserve, Plünderungsanteil, Schutzzeit, Mindestinfrastruktur, Störungsdauer.

`tests/Integration/ApiTest.php` und E2E: `POST /colonies/{id}/abandon` auf den Heimatplaneten → 403.

## Regel für neue Systeme

Jeder neue Code, der Besitz, Bestand oder Infrastruktur fremder Kolonien verändert (Kampf, Invasion, Diplomatie, Handel, Spionage, KI, Megawaffen, Admin-Werkzeuge), **muss** über `ColonyOwnershipService`/`HomeworldGuard` gehen und einen Test in `HomeworldProtectionTest` ergänzen.
