# Changelog

Alle nennenswerten Änderungen. Format angelehnt an „Keep a Changelog“, Versionierung nach SemVer.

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
