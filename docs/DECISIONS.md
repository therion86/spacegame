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
