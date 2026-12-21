# Changelog

Alle nennenswerten Änderungen. Format angelehnt an „Keep a Changelog“, Versionierung nach SemVer.

## [0.10.1] – 2026-12-21

### Behoben
- **Werksstraßen über Wasser:** Die Straßen zwischen den Gebäuden der Hauptstadt lagen als gerade Linien unter der Wasseroberfläche oder im Hügel. Sie folgen jetzt dem Gelände, führen über Wasser als Brücke mit Pfeilern und steigen auf die Höhe der Plattformen an. Werksplattformen im Meer, etwa das Tanklager, sind dadurch sichtbar angeschlossen.
- **Fahrzeuge wenden nicht mehr an jeder Ecke.** Sie fahren Routen durch das ganze Netz und biegen an Kreuzungen ab, statt auf einem einzelnen Straßenzug hin und her zu pendeln.
- **Keine Fahrzeuge mehr im Boden:** Fahrzeuge folgen der gebauten Fahrbahnhöhe. Fahrbahnen sind feiner unterteilt und sinken auch über Kuppen nicht unter das Gelände.

## [0.10.0] – 2026-12-20

### Hinzugefügt
- **Eigene Verkehrssysteme je Volk.** Terraner fahren auf Straßen. Die übrigen menschenähnlichen Völker beginnen ebenfalls mit Straßen und Wagen und wechseln ab einer Entwicklungsstufe zu ihrem eigenen System: Khar'Vok ab Stufe 3 auf ummauerte Dammwege mit Kettenfahrzeugen, Zorathi ab Stufe 3 auf Güterbahnen mit Zügen, Vaelorianer ab Stufe 4 auf Leuchtspuren mit schwebenden Gleitern, Elyndra ab Stufe 4 auf schwebende Kristallpfade. Nexus nutzt von Anfang an Magnetschienen. Festgelegt in `architecture.transit` und `transit_from` der Spezies.
- **Stadtlichter bei Nacht:** Laternen, Fenster, Plattformen und Werke haben weiche Lichthöfe in der Lichtfarbe des Volkes. Aus dem Orbit sind die Städte auf der Nachtseite als leuchtende Flächen zu sehen. Fenster und Laternen leuchten nachts stärker.

### Behoben
- **Keine Straße endet mehr im Leeren.** Straßen reichen bis auf die Werksplätze, Verbindungswege treffen die Landstraße statt daneben zu enden, Brücken setzen genau am Plattformrand an. Was trotzdem ins Nichts führen würde, bekommt einen Wendeplatz.
- **Jede Plattform ist angeschlossen.** Alle Teile einer Stadt, Plattformen eingeschlossen, hängen über Straßen und Brücken zusammen, auch auf Welten ohne Wasser.

## [0.9.0] – 2026-12-20

### Hinzugefügt
- **Städtenamen:** Jede Stadt hat einen erzeugten Namen im Klang ihres Volkes. Alle Städte lassen sich umbenennen und auf den ursprünglichen Namen zurücksetzen.
- **Planet umbenennen:** Der bei der Gründung vergebene Name ist jederzeit änderbar (Stift neben dem Namen in der Übersicht).
- **Wasserstädte:** Auf dem Meer entstehen Stadtteile aus Plattformen mit Brücken, runden Häusern, Türmen, Häfen, Gewächshäusern und Windrädern, dazu Algenfarmen und fahrende Boote. Auch Hauptstädte auf kleinen Inseln wachsen so aufs Wasser.
- **Straßen in jeder Stadt** mit Laternen und Verkehr, dazu Landstraßen und Brücken zwischen den Städten.
- **Anpassung an die Umgebung:** verschneite Dächer und Gewächshäuser auf kalten Welten, Solarfelder und Wände aus örtlichem Gestein auf trockenen, Luftfilter auf Gift- und Vulkanwelten, Parks in gemäßigtem Klima.
- API: `POST /colonies/{id}/rename`, `POST /colonies/{id}/towns/{slot}/rename`; die Kolonieansicht enthält `towns`. Export und Import übernehmen die Namen.

### Geändert
- Die Hauptstadt ist eine bewohnte Stadt: Zwischen den Werken stehen Wohnblöcke. Noch unbebaute Plätze sind Wohngebiet, bis dort gebaut wird. Die Bauplätze liegen dafür weiter auseinander.

## [0.8.0] – 2026-12-20

### Hinzugefügt
- **Landschaft in 3D:** Bewohnte Planeten haben echtes Geländerelief mit Bergen, Tälern, Stränden und Kratern statt einer glatten, bemalten Kugel. Rund um die Städte wachsen oder liegen Modelle passend zum Planetentyp: Laub- und Nadelwald, Kakteen, Eiszacken, Basaltsäulen und glühende Schlote, Riesenpilze, Kristalle, Geröll.
- **Städte in 3D:** Jede gegründete Stadt besteht aus einzelnen Häusern im Baustil des Volkes, in Blöcken mit Straßen. Sie wächst mit der Entwicklungsstufe; lebensfeindliche Welten haben Wohnkuppeln, Seestädte stehen auf Plattformen.
- **Alle Städte anfliegen:** Die Nahansicht erreicht jede Stadt über einen Umschalter, per Klick oder mit dem Mausrad über der Stadt. Rechte Maustaste oder Umschalt + Ziehen verschiebt den Blick frei.
- Fremde besiedelte Planeten zeigen in der Systemansicht ebenfalls 3D-Städte und lassen sich mit dem Mausrad heranholen. Einzelne Koloniegebäude bleiben dort verborgen.

### Geändert
- In der Planetenansicht sind Städte nicht mehr als Flächen und Leuchtpunkte aufgemalt. Nachts leuchten nur noch Fenster, Laternen und Fahrzeuge. Kleine Vorschaubilder und das Hauptmenü behalten die gemalte Darstellung.

### Behoben
- Gestrichelte Kante entlang der Küsten in der Nahansicht.

## [0.7.0] – 2026-12-20

### Hinzugefügt
- **Kolonieviertel:** Die Gebäude der Kolonie stehen als 3D-Modelle auf dem Planeten, rund um die Hauptstadt und mit Straßen verbunden.
  - Jeder Gebäudetyp hat je Planet einen festen Platz. Wasserwerke stehen möglichst am Wasser, Bauplätze im Meer auf Plattformen.
  - Jede Ausbaustufe ist zu sehen: Das Hauptgebäude wächst, und genau ein Anbau kommt hinzu. Neue Stufen wachsen sichtbar aus dem Boden.
  - Laufende Bauaufträge zeigen Gerüst und Baukran.
  - Schatten nach Sonnenstand, nachts beleuchtete Fenster und Laternen, Rauch und Dampf.
- **Mehr Verkehr mit jeder Stufe, für alle Völker:** Jede Gebäudestufe bringt drei Bodenfahrzeuge, jede zweite eine Flugdrohne, jede fünfte ein Orbitalshuttle.
- **Eigene Architektur je Volk:** sechs Bauformen mit eigenen Farben und Fahrzeugen, festgelegt in `config/species/species.php` (`architecture`) und vom Server geprüft.
- **Nahansicht „Kolonie“** in der Übersicht (Umschalter oder Mausrad bis zum Anschlag) mit freier Kamera. Der Mauszeiger zeigt Gebäude, Stufe und Bauauftrag; ein Klick öffnet die Gebäudeliste.
- API: `GET /meta` liefert je Gebäude `max_level` und je Spezies `architecture`.

### Geändert
- Die Gebäudekarten zeigen das 3D-Modell des eigenen Volkes in der aktuellen Stufe statt einer für alle gleichen Zeichnung. Noch nicht gebaute Gebäude erscheinen blass als Vorschau.
- Die Übersicht startet mit Blick auf die Hauptstadt. Über dem Kolonieviertel lichten sich die Wolken.

### Behoben
- Schwarze Punkte entlang der Küsten, die aus der Nähe sichtbar wurden.

## [0.6.0] – 2026-12-11

### Hinzugefügt
- **Raumstationen (Phase 3, Schritt 1):**
  - Neue Technologie „Raumstationstechnik“ (7 Stufen); sie schaltet Stationen und deren Ausbaustufen frei.
  - Neue Flottenmission **Stationsbau**: Ein Konstruktionsschiff errichtet den Stationskern im Orbit eines Himmelskörpers. Der Bausatz wird beim Start bezahlt; ist der Platz bei Ankunft belegt, bringt die Flotte ihn zurück.
  - 16 Module in sechs Kategorien: Kern, Korridor, Knoten, Träger, Solarflächen, Kern- und Fusionsreaktor, Andockarm, Lager, Laserturm, Schild, Erzförderer, Gassammler, Sensorphalanx.
  - Anbau an Anschlusspunkten mit Vierteldrehungen; der Server prüft Kollision, Anschlusstypen, Modulplätze, Technik und Orbit.
  - Energie mit fester Versorgungsreihenfolge, abschaltbare Module.
  - Bauwarteschlange (3 Aufträge) mit Zahlerwahl (Stationslager oder Kolonie im selben System) und Stornierung; Modulausbau, Abriss mit 50 % Erstattung, Ausbaustufen 1–7 (4 bis 96 Modulplätze).
  - Förderung ins Stationslager bis zur Lagergrenze; Sensoren entdecken Nachbarsysteme.
- **Stationseditor (Three.js):**
  - 3D-Ansicht mit Kamera zum Drehen und Zoomen.
  - Prozedurale Module je Form, gestaltet nach Spezies und in den Imperiumsfarben; Bauzustände sichtbar (Drahtgitter, gedunkelt).
  - Freie Anschlusspunkte als Kugeln und als Liste; Geistermodell mit sofortiger Kollisionsanzeige; Planvorschau mit Kosten, Energie und Werten vorher/nachher.
  - Reiter für Module und Station, Warteschlange.
- **Stationsübersicht** mit Vorschaubildern, die nur bei sichtbaren Änderungen neu gerendert werden (`config_hash`).
- Systemansicht: Knopf „Station errichten“; der Flottendialog bietet „Stationsbau“ mit Namensfeld und zeigt den Bausatz in der Vorschau.
- API: `GET /worlds/{id}/stations`, `GET /stations/{id}`, `POST /stations/{id}/rename|module-plan|modules|tier`, `POST /stations/{id}/modules/{module}/upgrade|toggle`, `DELETE /stations/{id}/modules/{module}`, `DELETE /stations/{id}/orders/{order}`.
- Migration 0006: Stationsaufträge, Anbaudaten der Module, eine Station je Himmelskörper, Mission `construct`.
- Export/Import enthält Stationen. Beim Import werden die Lagen aus dem Modulbaum neu berechnet und wie beim Bau geprüft.

### Geändert
- Ein in der System- oder Sektoransicht vorgemerktes Flottenziel bleibt erhalten, bis eine Mission startet oder es verworfen wird. Vorher ging es verloren, wenn man zuerst eine Flotte bildete.
- E2E-Testlimit auf 240 s erhöht: Software-WebGL im Container überschritt 120 s.

### Sicherheit
- Stationsbau ist ein neuer Pfad an Himmelskörpern. Neue Tests im Heimatplanetenschutz: kein Stationsbau am fremden Heimatplaneten, weder per Mission noch direkt. Stationen bezahlen nur aus eigenen Beständen im selben System. Manipulierte Spielstände mit Stationen über fremden Kolonien, überlappenden Modulen oder zweitem Kern werden abgewiesen.

## [0.5.0] – 2026-12-11

### Hinzugefügt
- **Flotten:** Schiffe aus dem Hangar einer Kolonie zu Flotten zusammenstellen, umbenennen, teilen, vereinen und auflösen. Tempo, Reichweite, Frachtraum und Treibstoffverbrauch ergeben sich aus den Schiffen.
- **Flottenmissionen** mit Vorschau (Start, Ziel, Entfernung, Flugzeit, Ankunft, Rückkehr, Treibstoff, Zusammensetzung, Fracht, Risiken):
  - **Erkundung** erfasst das Zielsystem vollständig und Nachbarsysteme in Sensorreichweite;
  - **Transport** liefert Fracht an eine eigene Kolonie und kehrt zurück;
  - **Stationierung** verlegt die Flotte samt Fracht zu einer eigenen Kolonie;
  - **Kolonisierung** gründet mit einem Kolonieschiff eine neue Kolonie (Bewohnbarkeit ab 30 %, Kolonieverwaltung Stufe 1, mitgebrachte Fracht als Grundstock).
- Rückruf auf dem Hinflug; Ankunft und Rückkehr als idempotente Ereignisse, auch offline.
- Treibstoff (Deuterium) wird beim Start aus der Kolonie oder der Fracht bezahlt.
- Flottenansicht mit Flottenliste, Flugfortschritt, Missionsdialog und Missionsprotokoll. In der Systemansicht gibt es die Knöpfe „Kolonisieren“ und „Transport hierher“, in der Sektorkarte „Erkunden“.
- API: `GET /worlds/{id}/fleets`, `POST /fleets`, `/fleets/{id}/rename|split|merge|mission-plan|missions|recall`, `DELETE /fleets/{id}`.
- Migrationen 0004 (Flotten, Flotteneinheiten, Missionen) und 0005 (Missionsprotokoll bleibt nach dem Auflösen einer Flotte erhalten).
- Export/Import enthält Flotten, Fracht und laufende Missionen.

### Sicherheit
- Kolonisierung und Transport sind neue Pfade, die Kolonien berühren. Neue Tests im Heimatplanetenschutz: kein Kolonisieren, Beliefern oder Stationieren bei fremden Heimatplaneten; `establish` lehnt besetzte Körper ab.

## [0.4.5] – 2026-12-11

### Hinzugefügt
- Nachtverkehr der Terraner: Auf den Autobahnen fließen Scheinwerfer (weiß) und Rücklichter (rot) in Gegenrichtung. Dichte und Tempo wachsen mit der Entwicklung. Das Ganze ist reine Shaderrechnung ohne zusätzliche Prozessorlast.

## [0.4.4] – 2026-12-11

### Hinzugefügt
- Forschung **Flugkontrolle** (5 Stufen):
  - Industrie +2 % je Stufe;
  - Terraner-Planeten bekommen Flugverkehr zwischen ihren Städten, mehr Flüge mit jeder Stufe, tagsüber als Kondensstreifen, nachts mit Positions- und Blinklichtern.
- Forschung **Satellitentechnik** (20 Stufen, setzt Flugkontrolle 1 voraus):
  - Forschung, Bautempo und Landwirtschaft je +1 % pro Stufe;
  - je Stufe kreisen 7 Satelliten mehr um alle Kolonien des Imperiums.
- API: Feld `orbital` (`satellites`, `air_traffic`) in der Kolonieansicht und beim Besitzer in der Systemansicht.

### Geändert
- Raumfahrttechnik verlangt zusätzlich Flugkontrolle Stufe 1. Bereits erforschte Stufen bleiben erhalten.
- Satelliten erscheinen nicht mehr automatisch ab Entwicklungsstufe 3, sondern nur noch durch Satellitentechnik. Der Orbitalring ab Stufe 7 bleibt.

## [0.4.3] – 2026-12-11

### Hinzugefügt
- Brücken und Dämme verbinden die Plattformen der Seestädte, nachts als Lichterketten.
- Hochhäuser in Innenstädten und dichten Plattformmitten:
  - tagsüber Glasdächer mit Schatten, die mit dem Sonnenstand länger werden;
  - nachts Fensterlicht und rot blinkende Flugwarnlichter.

### Geändert
- Seeplattformen bleiben kleiner, damit Kanäle für die Brücken frei bleiben. Plattformstädte sind unregelmäßig statt kreisrund, einzelne verstreute Plattformen an Küsten entfallen.

## [0.4.2] – 2026-12-11

### Geändert
- Seestädte bestehen aus runden Schwimmplattformen mit hellem Rand und Dachgärten, die zur Stadtmitte hin größer werden und verschmelzen. Bisher waren es flächige Decks mit Wasserlöchern (wie Schweizer Käse).
- Auf Wasserwelten entstehen in späten Stufen einzelne Arkologie-Inseln auf offener See statt großer zusammenhängender Deckflächen.

## [0.4.1] – 2026-12-11

Realistischere Städte für die Terraner.

### Hinzugefügt
- Speziesfeld `settlement_style`. Die Terraner nutzen `realistic`:
  - nachts helle Innenstädte, verstreute Klein- und Dörfer (dichter an Küsten und im Tiefland) und Autobahnen als Lichterketten, in Natriumgelb, das mit der Entwicklung weißer wird;
  - tagsüber gedämpfte Stadtflächen mit grünen Vororten und Felder als Flickenteppich.
- Alle anderen Völker behalten den bisherigen Stil.
- Die Systemantwort nennt die Spezies des Besitzers (`owner.species_id`), damit fremde Planeten im Stil ihres Volkes erscheinen.

### Behoben
- Die Vorschaubilder der Sonnensystemansicht zeigten keine Besiedlung, weil der Entwicklungswert unter einem falschen Optionsnamen übergeben wurde.

## [0.4.0] – 2026-12-10

Phase 2, Schritt 2: Orbitalwerft und erste Schiffe.

### Hinzugefügt
- Forschung **Raumfahrttechnik** (6 Stufen, +5 % Schiffbautempo je Stufe) und **Kolonisierung**.
- Gebäude **Orbitalwerft**: jede Stufe beschleunigt den Schiffbau um 15 % und erlaubt größere Schiffe.
- Fünf Schiffstypen in `config/ships/`: Erkundungssonde, Leichter Frachter, Aufklärer, Konstruktionsschiff und Kolonieschiff. Jeder Typ hat Kennwerte nach Spezifikation Abschnitt 16 und wird von `Ships\ShipCatalog` geprüft.
- Werftwarteschlange je Kolonie (`Ships\ShipyardService`):
  - Aufträge mit 1–50 Schiffen; die Schiffe werden einzeln fertig und kommen in den Hangar der Kolonie.
  - Stornierung: fertige Schiffe bleiben, das begonnene wird zu 75 %, die übrigen zu 100 % erstattet.
  - Speziesmodifikator `ship_cost` wirkt auf die Kosten.
- API: `GET /colonies/{id}/shipyard`, `POST /ship-orders` (idempotent), `DELETE /ship-orders/{id}`; `/meta` liefert die Schiffstypen.
- Migration 0003: `ship_definitions`, `ship_inventories`, `ship_build_orders`. Export und Import nehmen Hangar und Werftaufträge mit.
- Ansicht **Schiffswerft**:
  - Eigene Schiffssilhouetten in der Imperiumsfarbe, Kennwerte, Anzahl mit „max“.
  - Kosten-Hover mit Wartezeit für die gewählte Anzahl.
  - Warteschlange mit Einzelfortschritt und Hangar.
- Forschungskarten nennen freigeschaltete Schiffe.
- Doku: `docs/SHIPS.md`, Entscheidungen D-018 bis D-020.

### Geändert
- `EventProcessor::processDue` holt jeweils das nächste fällige Ereignis neu. Von Handlern geplante Folgeereignisse laufen dadurch in derselben Runde und in strenger Zeitreihenfolge (D-019).
- Die Navigation „Schiffswerft“ ist nicht mehr als geplant markiert.

## [0.3.1] – 2026-12-10

Lebensräume: Die Besiedlung passt sich der Umwelt des Planeten an (nur Darstellung).

### Hinzugefügt
- Seestädte und Landgewinnung: Auf wasserreichen Welten entstehen Städte auf Plattformen im Flachwasser, ab mittleren Stufen wächst die Bebauung vor allen Küsten ins Meer. Reine Wasserwelten sind jetzt besiedelt und leuchten nachts; auf ihnen entstehen in späten Stufen schwimmende Arkologien.
- Kuppelstädte auf lebensfeindlichen Welten, Solarparks statt Felder auf Wüstenwelten, bebaubares Eis auf Eiswelten.
- `habitatFor(dna)` in `render/settlements.js`; Siedlungen tragen ihre Art (Land/See).

### Behoben
- Welten ohne Meer (Ödland, Zwerg) galten im Shader fast vollständig als Hochgebirge, Städte und Lichter waren kaum sichtbar.

### Geändert
- Vorschaubild-Cache `THUMB_VERSION` 7.

## [0.3.0] – 2026-12-10

Phase 2, Schritt 1: Forschung und Technologiebaum.

### Hinzugefügt
- Technologiebaum in `config/technologies/`: 12 Technologien in 10 Forschungsbereichen, einmalige Freischaltungen und stufenbasierte Verbesserungen.
- `Research\TechTree` prüft beim Laden: Zyklen, unbekannte Verweise, unmögliche Stufen, unerreichbare Technologien und Gebäude.
- Imperiumsweite Forschung (`Research\ResearchService`):
  - Warteschlange mit bis zu 3 Projekten.
  - Gemeinsamer Forschungspunktevorrat aller Kolonien; jede Laborstufe im Imperium beschleunigt.
  - Abschluss als Ereignis `research.complete` mit Abrechnung vor Aktivierung, Meldungen und Abbruch mit Erstattung an die Herkunft.
- Technologieboni wirken auf Bergbau, Industrie, Energie, Forschung, Landwirtschaft, Energiebedarf, Lagerkapazität und Bautempo.
- **Kernfusion** schaltet das Fusionskraftwerk frei, das bisher dauerhaft gesperrt war.
- API: `GET /worlds/{id}/research`, `POST /research-orders` (idempotent), `DELETE /research-orders/{id}`.
- Migration 0002: `technology_definitions`, `empire_technologies`, `research_orders`. Export und Import nehmen Forschung mit; ältere Exporte bleiben gültig.
- Forschungsansicht als grafischer Baum:
  - Verbindungslinien mit verlangter Stufe, Stufenbalken, Wirkung je Stufe und aktueller Bonus, Freischaltungen.
  - Warteschlange mit Fortschritt; Kosten-Hover mit Wartezeit, Forschungspunkte aus dem Imperiumsvorrat.
- Doku: `docs/RESEARCH.md`, Entscheidungen D-015 bis D-017.

### Geändert
- Hydroponikfarmen nutzen den neuen Modifikator `agriculture_output`. Ohne Forschung bleibt der Ertrag unverändert.
- Die Navigation „Forschung“ ist nicht mehr als geplant markiert.

### Behoben
- Fehlende Übersetzung für den Modifikator `energy_output`. Gefunden durch den erweiterten `I18nCoverageTest`, der jetzt auch Gebäude- und Technologiemodifikatoren sowie Forschungsbereiche prüft.

## [0.2.1] – 2026-12-10

### Hinzugefügt
- Gebäudeansicht: Beim Überfahren einer Baukostenangabe erscheint eine Info zur Ressource: Name, Bedarf, Vorrat und Lagergrenze, Fehlmenge, Nettoproduktion. Dazu die Wartezeit bis „leistbar“ samt Uhrzeit oder der Grund, warum es mit der aktuellen Produktion nie reicht (Lager zu klein, keine Produktion, Bestand sinkt). Die Angaben laufen live mit.
- Gebäudekarten zeigen „leistbar in …“ als Countdown. Ist die Zeit erreicht, wird der Bauknopf ohne Neuladen freigegeben.

## [0.2.0] – 2026-12-10

Lebende Planeten: Die Welten verändern sich sichtbar mit der Entwicklung ihrer Völker, und Tag und Nacht folgen der Weltzeit.

### Hinzugefügt
- Entwicklungsstufen datengetrieben in `config/balance/balance.php` (`development`), ausgewertet von `Domain\Colony\Development`. Die Kolonieansicht liefert einen stetigen Entwicklungswert (1,0–8,0) und die nächste Schwelle, `/meta` die Stufennamen.
- Meldung (Kategorie `colony`) beim Aufstieg in eine neue Entwicklungsstufe.
- Planetenrenderer:
  - Bis zu 8 deterministische Siedlungsorte, immer auf Land: Das Landrauschen des Shaders wird in `render/settlements.js` nachgerechnet.
  - Städte wachsen um ihre Gründungsorte; späte Stufen überziehen das Land mit Bebauung.
  - Tagseite: Beton, Straßenraster, Felder, Verkehrswege.
  - Nachtseite: Stadtlichter von Natriumorange bis LED-Weiß.
  - Satelliten ab Stufe 3, Orbitalring ab Stufe 7.
- Tag und Nacht in Weltzeit (Einstellung „Planetenrotation“: Echtzeit oder Zeitraffer). Die Sonne dreht beim Ziehen mit.
- Übersicht: Ortszeit der Hauptstadt mit Tag-, Dämmerungs- und Nachtanzeige sowie ein Fortschrittsbalken zur nächsten Entwicklungsstufe.
- Vorschaubilder bewohnter Planeten zeigen die Hauptstadt an der Abendgrenze (`THUMB_VERSION` 6).

### Geändert
- Sonnenrichtung etwas seitlicher, damit die Nachtseite in allen Ansichten sichtbar ist.
- Stufennamen im Frontend kommen aus `/meta` statt aus einer festen Liste; Stufe 8 heißt jetzt korrekt „Ökumenopolis“.
- `cityIntensity()` entfällt; Renderer-Optionen nehmen `development` (Entwicklungswert).

## [0.1.0] – 2026-12-09

Erste lauffähige Version: Phase 0 (technische Grundlage) und Phase 1 (spielbares Fundament).

### Hinzugefügt
- Docker-Betrieb: nginx (einziger öffentlicher Port, Standard 8742), PHP-FPM, Simulations-Worker mit Lease und kontrolliertem Beenden, Migrationsdienst, optionaler Backup-Dienst; benannte Volumes; Healthchecks; feste Image-Versionen.
- SQLite-Datenbank mit WAL, Busy-Timeout, Fremdschlüsseln, Transaktions-Retry, versionierten Migrationen mit Prüfsumme und Integritätsprüfung.
- Datenmodell für Benutzer, Welten, Imperien, Himmelskörper, Kolonien, Ressourcen, Gebäude, Bauaufträge, Ereignisse, Meldungen, Idempotenz, Assets und – vorbereitet für Phase 3 – Raumstationen und Stationsmodule.
- Verbindlicher Heimatplanetenschutz: `HomeworldGuard`, `ColonyOwnershipService` und Datenbank-Trigger für Besitzwechsel, Aufgabe, Löschung, Verlegung, Imperiumslöschung und Import.
- Prozeduraler Universumsgenerator (16 Galaxien, 4096 Sektoren je Galaxie, ~130 000 Systeme, >2 Mio. Himmelskörper), physikalisch motivierte Planeten-DNA und Darstellungsparameter.
- Sechs spielbare Spezies mit Modifikatoren und Bewohnbarkeitsprofilen.
- Wirtschaft: 16 Ressourcen, 16 Gebäude, Energieeffizienz, Rohstoffengpässe, Lagergrenzen, Grundversorgung der Kolonieverwaltung, Bauwarteschlange mit Stornierung.
- Ereignisbasierte Echtzeit- und Offline-Simulation mit analytischer Fortschreibung.
- HTTP-API `/api/v1` mit CSRF-Schutz, Ratenbegrenzung, Idempotenzschlüsseln und einheitlichen Fehlercodes.
- Frontend: Hauptmenü, Spielstandverwaltung, Assistent für neues Spiel, Galaxie-/Sektor-/Systemkarten, WebGL-Planetenrenderer mit eigenen Shadern, Spielansichten Übersicht, Planeten, Ressourcen, Gebäude, Sonnensystem, Galaxie, Universum, Meldungen, Einstellungen.
- Spielstand-Export und -Import (JSON) mit strenger Prüfung, Sicherung per `VACUUM INTO` mit Rotation und Wiederherstellung.
- Tests: PHPUnit (Unit + Integration), PHPStan Level 6, JS-Unit-Tests (node:test), Playwright-E2E.
- Dokumentation gemäß Abschnitt 41.

### Behoben (während der Erstentwicklung, durch Tests gefunden)
- Einstiegsmodul wurde doppelt ausgeführt (`app.js?v=…` und `../app.js` als getrennte Module) → doppeltes Hauptmenü. Gemeinsamer Zustand nach `core/router.js` verschoben.
- Sektoransicht zählte Planeten als „geeignet“, die die Mindestfeldzahl nicht erfüllten → Startvorschlag lief ins Leere. Einheitliche Eignungsregel.
- Inline-Importmap wurde durch die Content-Security-Policy blockiert → SHA-256-Hash in der CSP.
- Falscher Aufruf von `requestIdleCallback` (Zahl statt Optionsobjekt) brach die Körperliste ab.
- Atmosphären-Shader schrieb deckendes Alpha → schwarzer Rand um Planeten.
- Planetenansicht schnitt den Planeten ab (Kameraabstand fest statt formatabhängig).
- Asteroidengürtel ohne `fields`-Angabe.
