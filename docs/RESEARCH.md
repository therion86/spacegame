# Forschung und Technologiebaum

**Status:** umgesetzt in 0.3.0 (Phase 2, Schritt 1). Spezifikation: `writing-block.md` Abschnitt 15.

## Inhalte

Technologien stehen in `config/technologies/technologies.php` und werden von `Content` geladen. Neue Technologien werden dort angelegt, nicht im Code.

| Feld | Bedeutung |
|---|---|
| `area` | Forschungsbereich (alle 30 Bereiche der Spezifikation sind in `i18n/de.js` → `researchAreas` übersetzt) |
| `tier` | Spalte im grafischen Baum. Muss größer sein als die Spalte jeder Voraussetzung. |
| `max_level` | `1` = einmalige Freischaltung, `> 1` = stufenbasierte Verbesserung |
| `cost`, `cost_factor` | Kosten(L) = cost × cost_factor^(L−1) |
| `time`, `time_factor` | Dauer(L) = time × time_factor^(L−1) / (1 + `lab_speedup` × Σ Laborstufen des Imperiums) / Weltgeschwindigkeit |
| `requires.technologies` | `{id: Stufe}` |
| `requires.buildings` | `{id: Stufe}`. Es genügt, wenn irgendeine Kolonie des Imperiums diese Stufe hat. |
| `effects.modifiers` | Zuschlag je Stufe, additiv zu den Speziesmodifikatoren (`Species\Modifiers`, gedeckelt) |

Gebäude verlangen Technologien über `requires.technologies` (Beispiel: Fusionskraftwerk → `fusion_power`). Die Forschungsansicht zeigt das als „Schaltet frei“. Schiffstypen erscheinen bei der verlangten Technologie in der spätesten Spalte (Raumfahrttechnik: Orbitalwerft und vier Schiffstypen; Kolonisierung: Kolonieschiff).

### Wirkende Modifikatoren

| Schlüssel | Wirkt auf |
|---|---|
| `research_output`, `mining_output`, `industry_output`, `energy_output`, `agriculture_output` | Erträge der Gebäude mit diesem `modifier` |
| `energy_efficiency` | Energiebedarf aller Verbraucher |
| `storage_capacity` | alle Lagergrenzen |
| `build_speed` | Bauzeit: wird zum Beschleuniger der Kolonieverwaltung addiert |
| `ship_build_speed` | Bauzeit der Schiffe (Raumfahrttechnik, siehe `SHIPS.md`) |

## Prüfung des Baums

`Research\TechTree::validate()` läuft bei jedem Laden der Inhalte, im Server, im Worker und in den Tests. Ein fehlerhafter Baum verhindert den Start. Die Prüfung findet:

- unbekannte Technologien, Gebäude und Ressourcen in Voraussetzungen und Kosten,
- verlangte Stufen über `max_level`,
- Zyklen (DFS und die Spaltenregel `tier`),
- **unerreichbare** Technologien und Gebäude. Dafür wird ein Fixpunkt über beide Graphen gebildet, so fallen auch Kreise wie „Gebäude braucht Technologie braucht dasselbe Gebäude“ auf.

## Ablauf

- **Warteschlange:** eine pro Imperium, höchstens `balance.research.queue_max` (3) Projekte, nacheinander. Eine Stufe darf direkt hinter ihrer Vorstufe eingereiht werden. Eingereihte Stufen zählen für die Voraussetzungen späterer Aufträge.
- **Kosten:** Forschungspunkte kommen aus dem gemeinsamen Vorrat aller Kolonien, gebucht wird zuerst aus der Kolonie mit dem größten Vorrat. Material zahlt die Kolonie, die den Auftrag erteilt. Die tatsächlichen Buchungen je Kolonie stehen in `research_orders.debits_json`.
- **Abbruch:** nur das letzte Projekt. Erstattet werden 100 % (wartend) bzw. 75 % (in Arbeit), jeweils an die Kolonie, die gezahlt hat.
- **Abschluss:** Ereignis `research.complete`. Zuerst werden **alle** Kolonien des Imperiums mit den alten Boni bis zum Abschlusszeitpunkt abgerechnet, dann gilt die neue Stufe. Damit liefern Offline- und Online-Verlauf dasselbe Ergebnis. Die Verarbeitung ist idempotent (`processed_events`), die Meldung hat die Kategorie `research`.

## Datenbank (Migration 0002)

`technology_definitions`, `empire_technologies (empire_id, technology_id, level)`, `research_orders`. Export und Import nehmen Technologiestufen und offene Aufträge mit. Die Buchungen werden dabei über Kolonie-Koordinaten statt interner IDs übertragen. Ältere Exporte ohne diese Felder bleiben gültig.

## Oberfläche

`public/js/views/research.js`:

- **Layout:** Spalten nach `tier`; innerhalb einer Spalte nach dem Baryzentrum der Voraussetzungen sortiert, damit sich Linien kaum kreuzen.
- **Verbindungslinien (SVG):** durchgezogen, wenn die verlangte Stufe erreicht ist, sonst gestrichelt, jeweils mit Angabe der Stufe.
- **Karten:** Stufenbalken, Wirkung je Stufe und aktueller Gesamtbonus, Freischaltungen, fehlende Voraussetzungen.
- **Kosten:** mit derselben Hover-Info wie in der Gebäudeansicht. Forschungspunkte rechnen dabei mit dem Imperiumsvorrat.
- **Kopfbereich:** Vorrat (live hochgerechnet), Laborstufen, Warteschlange mit Fortschritt und Abbruch, aktive Forschungsboni.

## Tests

`TechTreeTest` (Struktur und Fehlerfälle), `ResearchTest`, `ApiTest::testResearchEndpoints`, E2E-Schritt „Forschung“.

`ResearchTest` deckt ab: Voraussetzungen, imperiumsweite Buchung, Bonus wirkt, Abrechnung vor Aktivierung, Idempotenz, Warteschlange, Abbruch mit Erstattung an die Herkunft, Freischaltung des Fusionskraftwerks, Bautempo und Lager, Export und Import.
