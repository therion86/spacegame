# Architekturentscheidungen

Format: Entscheidung – Begründung – Konsequenzen.

## D-001 Kein PHP-Framework
Eigener schlanker Router/Kernel und Dienstcontainer. **Warum:** volle Kontrolle über Transaktionen, Sperren und Simulation; minimale Abhängigkeiten im Container; jede Regel ist im Code nachvollziehbar. **Folge:** Routing, Validierung und Fehlerabbildung sind selbst gepflegt (`src/Http`).

## D-002 SQLite mit WAL, ein Schreiber pro Vorgang
**Warum:** Vorgabe der Spezifikation; Singleplayer-Last ist gering. WAL erlaubt gleichzeitiges Lesen. `BEGIN IMMEDIATE` + Busy-Timeout + Retry vermeidet Deadlocks zwischen FPM und Worker. **Folge:** Lesende API-Anfragen schreiben nicht (Projektion statt Persistenz).

## D-003 Ereignisse statt Ticks, analytische Fortschreibung
**Warum:** Offline-Zeiten von Tagen müssen in Millisekunden nachgerechnet werden; Ticks je Sekunde würden mit der Zahl der Kolonien linear wachsen. **Folge:** Produktion ist stückweise konstant; Engpässe erzeugen Segmentgrenzen. Ergebnis ist unabhängig von der Abrechnungshäufigkeit (getestet).

## D-004 Ganzzahlige Milli-Einheiten
**Warum:** keine Gleitkomma-Drift, keine Rundungsexploits durch häufiges Abfragen. Gewinne abrunden, Verbräuche aufrunden. **Folge:** Umrechnung an der API-Grenze (`Units::toUnits`).

## D-005 Lazy-Universum aus Seed
**Warum:** Millionen Himmelskörper je Spielstand sind nicht speicherbar und nicht nötig. Jedes Objekt hat einen eigenen Zufallsstrom aus Seed + Koordinate. **Folge:** Generatoränderungen brauchen eine neue `generator_version`; Darstellungsparameter dürfen bei gleicher Zufallsreihenfolge angepasst werden.

## D-006 Heimatplanetenschutz doppelt (Code + Trigger)
**Warum:** Die Regel ist verbindlich und muss auch Programmierfehler, künftige Systeme, Importe und direkte Datenbankeingriffe überstehen. **Folge:** Welt-Löschung über den Marker `world_purges`.

## D-007 Worker-Lease in der Datenbank
**Warum:** Docker kann einen zweiten Worker starten (Neustart, Skalierung); parallele Simulation wäre fehleranfällig. Lease mit TTL und Herzschlag, Übernahme nach Ablauf. **Folge:** Healthcheck prüft den Herzschlag.

## D-008 Frontend ohne Build-Schritt
ES-Module, Importmap, lokales Three.js. **Warum:** einfache Container, keine Node-Abhängigkeit zur Laufzeit. **Folge:** Module ohne Versionsparameter werden mit `Cache-Control: no-cache` (ETag-Revalidierung) ausgeliefert; Three.js als unveränderliche Datei langfristig gecacht. Kein Modul importiert `app.js` (D-012).

## D-009 Vorschaubilder clientseitig
Planeten-Thumbnails werden im Browser mit einer gemeinsamen WebGL-Instanz gerendert und in `localStorage` gecacht. **Warum:** kein GPU-Bedarf auf dem Server, identisches Aussehen zur 3D-Ansicht. Serverseitige Asset-Pipeline (`generated_assets`) bleibt für Stationen/KI-Bilder vorbereitet.

## D-010 Singleplayer-Autologin, Konten vorbereitet
Lokaler Standardbenutzer „kommandant“; Registrierung/Anmeldung per API, Besitzprüfung jeder Welt/Kolonie. **Warum:** Spezifikation verlangt Singleplayer zuerst, Mehrspieler-Vorbereitung. **Folge:** Mehrspieler braucht später u. a. gemeinsame Welten, serverseitige KI und strengere Ratenlimits.

## D-011 Standardport 8742
Statt 8080, weil 8080–8095 auf Entwicklungsrechnern häufig belegt sind (beim ersten Start beobachtet). Über `AETERNIS_HTTP_PORT` änderbar.

## D-012 Gemeinsamer Frontend-Zustand in `core/router.js`
**Warum:** `index.php` lädt `app.js?v=<hash>`; ein Import `../app.js` ist eine andere Modul-URL und führte die App ein zweites Mal aus (doppeltes Menü). **Folge:** Regel in CLAUDE.md.

## D-013 COOP-Header nur unter HTTPS
`Cross-Origin-Opener-Policy` erzeugt über HTTP auf Nicht-localhost-Hosts Konsolenfehler und hat dort keine Wirkung; daher nur in `https.conf.example`.

## D-014 Stationssystem früh im Datenmodell
Tabellen `stations`, `station_module_instances` und Moduldefinitionen mit Anschlusspunkten existieren seit 0.1.0, obwohl der Editor erst in Phase 3 kommt. **Warum:** Spezifikation verlangt Berücksichtigung in Architektur und Datenmodell; Ressourcenhalter `station` ist bereits im Ledger vorgesehen.

## D-015 Forschung: gemeinsamer Forschungspunktevorrat, Material vor Ort
Forschungspunkte werden nicht transportiert. Sie bilden einen gemeinsamen Vorrat aller Kolonien, gebucht wird zuerst aus dem größten Vorrat. Metall, Kristalle usw. zahlt die Kolonie, die den Auftrag erteilt. **Warum:** Die Spezifikation verlangt imperiumsweite Forschung mit Beiträgen mehrerer Forschungsplaneten. Ein echter Transport käme erst mit Flotten (Phase 2, später). Die Buchungen je Kolonie werden gespeichert (`debits_json`), damit Abbrüche exakt dorthin erstatten. Zusätzlich beschleunigt jede Laborstufe im Imperium alle Projekte.

## D-016 Technologieboni über das Modifikatorsystem, Abrechnung vor Aktivierung
Technologien liefern Zuschläge je Stufe auf dieselben Schlüssel wie Spezies (`mining_output`, `build_speed` …). Die Summe bleibt durch `modifier_sum_min/max` gedeckelt. Beim Abschluss werden alle Kolonien bis zum Abschlusszeitpunkt mit den alten Boni abgerechnet. **Warum:** Ein Bonus darf nicht rückwirkend auf bereits vergangene Produktion wirken. Offline- und Online-Verlauf müssen identisch bleiben (Projektregel 4).

## D-017 Tech-Spalten (`tier`) in der Konfiguration
Die Spalte im Baum ist ein Konfigurationsfeld und wird nicht berechnet. Die Prüfung verlangt, dass sie größer ist als die Spalte jeder Voraussetzung. **Warum:** Der Baum bleibt stabil, wenn neue Technologien dazukommen, und die Regel schließt Zyklen zusätzlich aus.

## D-018 Hangar gehört der Kolonie
Gebaute Schiffe liegen bis zur Flottenbildung im Hangar der bauenden Kolonie (`ship_inventories`), nicht beim Imperium. **Warum:** Schiffe haben einen Ort; Flotten (nächster Schritt) starten von dort. Bei Aufgabe oder Zerstörung der Kolonie gehen Hangar und Aufträge verloren, bei einem Besitzwechsel gehen sie mit über. Am Heimatplanetenschutz ändert das nichts, alle Besitzpfade laufen weiter über `ColonyOwnershipService`.

## D-019 Schiffe einzeln fertig, Folgeereignisse in derselben Runde
Ein Werftauftrag plant immer nur das Ereignis des nächsten Schiffs; der Handler plant das folgende. `EventProcessor::processDue` holt dafür jeweils das nächste fällige Ereignis neu statt einer vorab geladenen Liste. **Warum:** Eine Liste je Aufruf hätte neu geplante, bereits fällige Ereignisse erst im nächsten Aufruf und unter Umständen nach späteren Ereignissen verarbeitet – die Zeitreihenfolge wäre verletzt. Ein Ereignis je Schiff im Voraus wäre bei 50 Schiffen je Auftrag unnötig viel. Fehlgeschlagene Ereignisse werden pro Aufruf weiterhin nur einmal versucht.

## D-020 Unterhalt und Treibstoff erst mit Flotten
Die Schiffstypen tragen Treibstoffverbrauch und Besatzung als Kennwerte, abgerechnet wird aber noch nichts, und die Oberfläche zeigt keinen Unterhalt an. **Warum:** Projektregel 1 (keine Platzhalterwerte). Verbrauch entsteht erst bei Flügen (Flottenmissionen) bzw. mit dem Bevölkerungssystem (Phase 4).

## D-021 Flottenfracht in `resource_balances`
Fracht liegt nicht in einer eigenen Tabelle `fleet_cargo`, sondern als Bestand mit Halter `fleet` in `resource_balances`, gebucht über `resource_transactions`. **Warum:** Ein einziger Buchungsweg für alle Bestände. Laden, Entladen und Treibstoff erscheinen im Journal, und dieselben Prüfungen gegen negative Bestände gelten auch für Flotten.

## D-022 Treibstoff beim Start, aus Kolonie oder Fracht
Der gesamte Treibstoff einer Mission (bei Hin- und Rückflug beide Etappen) wird beim Start in Deuterium abgebucht. Er kommt aus der Kolonie, an der die Flotte angedockt ist, sonst aus der eigenen Fracht. Ein Rückruf erstattet nichts. **Warum:** Kein Ereignis je Etappe nötig, und eine Flotte bleibt nie mit leerem Tank fern der Heimat liegen. Die Vorschau zeigt den vollen Betrag vor dem Start.

## D-023 Missionswirkung zum Ankunftszeitpunkt
Ankunft und Rückkehr sind je ein geplantes Ereignis (`fleet.arrive`, `fleet.return`). Die Wirkung (Erkundung, Entladen, Gründung) entsteht genau dann, und Kolonien werden vorher bis zu diesem Zeitpunkt abgerechnet. Ein Kolonisierungsziel wird erst bei der Ankunft geprüft und nicht reserviert. **Warum:** Der Spielzustand bleibt online und offline gleich (Projektregel 4). Eine Reservierung wäre in Phase 4/5 (KI, Diplomatie) eine verdeckte Besitzregel.

## D-024 Kolonisierungsschwelle und Startausstattung
Kolonisiert wird nur bei einer Bewohnbarkeit von mindestens 30 % für die eigene Spezies (`colonize_min_habitability`). Eine neue Kolonie startet mit Kolonieverwaltung Stufe 1 (`colony_start_buildings`). Ihr Grundstock ist die mitgebrachte Fracht. **Warum:** Ohne Schwelle wären lebensfeindliche Welten sinnlose Kolonien ohne Wachstum. Die Startausstattung macht die Kolonie sofort baufähig, und Fracht mitzunehmen ist eine echte Entscheidung.

## D-025 Keine intergalaktischen Flüge, kein Unterhalt
Flüge in andere Galaxien lehnt die Planung mit `OUT_OF_RANGE` ab. Unterhalt und Besatzung werden weiterhin nicht abgerechnet. **Warum:** Intergalaktische Reisen sind laut Spezifikation Endgame (Phase 7). Unterhalt braucht Bevölkerung und Credits-Kreislauf (Phase 4, D-020).

## D-026 Missionsprotokoll überdauert die Flotte (Migration 0005)
`fleet_missions.fleet_id` ist seit Migration 0005 nullable mit `ON DELETE SET NULL` (vorher `CASCADE`). Eine Prüfung verlangt, dass laufende Missionen eine Flotte haben. **Warum:** Beim Test im Docker-Stack verschwand die Kolonisierungsmission samt Protokoll, weil die Flotte nur aus dem verbrauchten Kolonieschiff bestand und gelöscht wurde. Migration 0004 war zu diesem Zeitpunkt schon in einer Datenbank angewandt und wurde gemäß Projektregel 6 nicht verändert.

## D-027 Stationsmodule nur an Anschlusspunkten, Drehung in Vierteldrehungen
Module werden ausschließlich an Anschlusspunkten mit Achsennormalen angebaut; die Drehung um die Anschlussachse ist auf 0°, 90°, 180°, 270° beschränkt (`roll`). Der Server rechnet die Lage selbst aus (`StationGeometry`), der Client nur zur Vorschau mit identischem Code. **Warum:** Mit 24 ganzzahligen Drehmatrizen sind Lage, Hüllen und Kollision exakt und auf beiden Seiten bitgleich; der Client kann keine Lage einschleusen. Freie Platzierung bleibt eine offene Entscheidung (`STATION_EDITOR.md`).

## D-028 Bausatz beim Start, Rückgabe als Fracht
Der Kern einer Station kostet so viel wie die Moduldefinition `core_outpost` und wird beim Start der Mission `construct` aus der Kolonie bezahlt, an der die Flotte liegt. Scheitert der Bau oder wird die Flotte zurückgerufen, liegt der Bausatz als Fracht in der Flotte. **Warum:** Wie Treibstoff (D-022) wird alles beim Start fällig; der Spieler sieht die Kosten in der Vorschau, und bei der Ankunft ist keine Kolonie als Zahler mehr nötig. Als Fracht geht nichts verloren, auch wenn die Startkolonie inzwischen aufgegeben wurde.

## D-029 Zahler: Stationslager oder Kolonie im selben System
Aufträge einer Station bezahlt entweder ihr Lager oder eine eigene Kolonie im selben Sternsystem. **Warum:** Ein imperiumsweiter Zugriff auf alle Lager würde Transport und Logistik bedeutungslos machen; ferne Stationen werden über Fracht (Mission `construct` mit Ladung) oder ihre eigene Förderung versorgt. Stornierungen erstatten an den ursprünglichen Zahler.

## D-030 Energiepriorität nach Kategorie, Abriss mit 50 %
Fehlt Energie, werden Verbraucher in der Reihenfolge Struktur, Verteidigung, Logistik, Industrie, Forschung, Energie versorgt, innerhalb einer Kategorie nach Baureihenfolge; der Rest ist „ohne Energie“. Abriss erstattet 50 % der Kosten aller Stufen ins Stationslager und ist nur für Blattmodule ohne offenen Auftrag erlaubt. **Warum:** Eine feste, im Editor erklärte Reihenfolge ist vorhersehbar und braucht keine Einstellung; Abriss nur an Blättern hält die Station immer zusammenhängend.

## D-031 Kennwerte ohne Wirkung werden angezeigt, nicht verrechnet
Andockplätze, Verteidigung und Schild stehen in den Stationswerten, wirken aber erst mit Andocken von Flotten bzw. Kampf (Phase 5). Unterhalt und Personal werden nicht abgerechnet. **Warum:** Projektregel 1 – die Werte sind echte, aus den Modulen berechnete Zahlen; erfundene Wirkungen oder Kosten wären Platzhalter. Wie bei Schiffen (D-020) folgt Unterhalt mit Phase 4.

## D-032 Stationen im Spielstand: Baum statt Koordinaten
Der Export enthält je Modul nur Definition, Elternindex, Anschlusspunkte, `roll`, Stufe und Zustand; Positionen und Drehungen werden beim Import neu berechnet und wie beim Bau geprüft. **Warum:** Ein manipulierter Spielstand kann so keine überlappenden oder freischwebenden Module, keinen zweiten Kern und keine überzähligen Modulplätze erzeugen. `FORMAT_VERSION` bleibt 1, weil der Abschnitt `stations` optional ist und ältere Spielstände unverändert gültig bleiben.

## D-033 Koloniegebäude als überhöhte 3D-Modelle
Die Gebäude der eigenen Kolonie stehen als 3D-Modelle in einem Viertel um die Hauptstadt, weit größer als maßstabsgetreu, dazu gibt es eine Nahansicht. **Warum:** Jede Ausbaustufe soll auf dem Planeten zu sehen sein; im Oberflächen-Shader oder im echten Maßstab wäre ein einzelnes Gebäude nicht erkennbar. Das schränkt die frühere Festlegung ein, Bebauung nur im Shader darzustellen; für die Städte gilt sie weiter.

## D-034 Architektur als Daten, Formen als Code
Farben, Bauform und Fahrzeug stehen je Spezies in `config/species` und werden beim Laden geprüft (`Species\Architecture`). Die Geometrie der sechs Bauformen liegt in `colonyKit.js`. **Warum:** So bleibt die Gestaltung eines Volkes ohne Codeänderung anpassbar, ohne eine eigene Beschreibungssprache für 3D-Formen einzuführen. Tests halten die Listen von Server und Client zusammen.

## D-036 Gelände und Städte als Modelle
Die Planetenansicht bewohnter Welten ersetzt die glatte Kugel durch ein Geländemodell und die gemalten Städte durch Häuser. **Warum:** 3D-Gebäude auf einer bemalten Kugel wirkten wie auf eine Landkarte gestellt. **Folge:** Damit gilt D-033 auch für Städte; Höhen sind wie die Gebäude überhöht. Das Gelände wird im Browser aus derselben Rauschfunktion wie der Shader berechnet, Server und `generator_version` bleiben unverändert. Vorschaubilder und Hauptmenü behalten die gemalten Städte (`uPaint`), weil Häuser dort kleiner als ein Bildpunkt wären.

## D-037 Nur vergebene Städtenamen werden gespeichert
Städtenamen entstehen aus Planeten-Seed und Volk; die Datenbank enthält nur Umbenennungen. **Warum:** Wie beim Universum genügt der Seed, und bestehende Spielstände haben sofort Namen. **Folge:** Geänderte Silben in `town_names` benennen alle nicht selbst benannten Städte um. Der Server liefert immer acht Namen; wie viele Städte gegründet sind, entscheidet wie bisher die Darstellung nach dem Entwicklungswert. Der „Planetenname“ ist der Name der Kolonie, ein zweiter Name je Himmelskörper wäre doppelt.

## D-038 Städte richten sich nach gebauten Werken
Wohnblöcke halten nur bebaute Plätze frei und rücken beim Bau eines neuen Gebäudetyps. **Warum:** Reservierte, leere Plätze ließen junge Hauptstädte wie reine Industriegelände aussehen. **Folge:** Beim ersten Bau eines Gebäudetyps plant der Browser die Stadt neu.

## D-039 Verkehrssysteme wechseln mit der Entwicklung
Jedes Volk hat ein eigenes Verkehrssystem (`architecture.transit`), das ab `transit_from` gilt; davor fahren alle auf Straßen. Nur Nexus nutzt sein System von Anfang an. **Warum:** Die meisten Völker sind menschenähnlich und durchlaufen ähnliche Entwicklungsstufen; Nexus ist kein solches Volk. Das System ist reine Darstellung und auf dasselbe Wegenetz gelegt, damit Planung, Tests und Verkehr für alle gleich bleiben. **Folge:** Beim Stufenwechsel ändert sich das Aussehen der Wege beim nächsten Neuaufbau der Ansicht.

## D-035 Verkehr zeigt Ausbaustufen, nicht Wirtschaft
Die Zahl der Fahrzeuge folgt fest aus den Gebäudestufen und hat keinen Einfluss auf Produktion oder Transport. **Warum:** Jeder Ausbau soll spürbar mehr Leben bringen. Eine echte Simulation einzelner Fahrzeuge widerspräche der ereignisbasierten Simulation.
