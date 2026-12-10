# Kampf (Phase 5)

**Status:** geplant. Spezifikation: `writing-block.md` Abschnitte 21–22.

## Leitlinien

- Kämpfe werden **serverseitig deterministisch** simuliert (Seed je Kampf) und als Ereignis zum Ankunftszeitpunkt der Flotte ausgelöst; das Ergebnis ist ein Kampfbericht, das Frontend animiert ihn nur.
- Runden mit Zielwahl nach Formation und Schiffsrolle; Schaden über Schilde → Panzerung → Struktur; Speziesmodifikatoren (`weapon_strength`, `armor`, `shield_strength`, `attack_strength`) wirken additiv-begrenzt.
- Trümmerfelder als Ressourcenquelle; Reparaturen über Werften und Stationen.

## Pflichtregeln aus dem Heimatplanetenschutz

Alle Kampffolgen für Kolonien laufen über `HomeworldGuard` (siehe `HOMEWORLD_PROTECTION.md`):

- Invasion/Eroberung → `ColonyOwnershipService::transfer(..., 'conquest')` – für Heimatplaneten immer abgelehnt.
- Plünderung → nur `lootable()`; Schutzzeit `canBeRaided()`; Zeitpunkt in `colonies.last_raided_at`.
- Bombardierung → `applyInfrastructureDamage()` mit Mindeststufen.
- Blockade → `clampDisruptionMs()`.
- Jede neue Kampffolge erhält einen Test in `HomeworldProtectionTest`.

## Datenmodell (geplant)

`ships`, `ship_designs`, `fleets`, `fleet_missions`, `combat_reports`, `debris_fields` – jeweils per neuer Migration.
