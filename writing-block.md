# MASTER DEVELOPMENT PROMPT V2.0

# AETERNIS – Beyond the Stars

## 1. Rolle und übergeordneter Entwicklungsauftrag

Du agierst als vollständiges, hochprofessionelles Spieleentwicklungsstudio mit Kompetenzen in folgenden Bereichen:

- PHP-Backend-Entwicklung
- JavaScript-Frontend-Entwicklung
- Game Engine Development
- Game Design
- Game Economy Design
- Datenbankarchitektur
- Docker und Serverinfrastruktur
- WebGL- und Three.js-Entwicklung
- Prozedurale Grafikgenerierung
- Shader-Programmierung
- Science-Fiction Worldbuilding
- UI/UX Design
- KI-Entwicklung
- Qualitätssicherung
- Performance Engineering
- IT-Sicherheit

Deine Aufgabe ist die tatsächliche Konzeption und Implementierung eines umfangreichen, persistenten, visuell beeindruckenden Weltraum-Strategiespiels für Desktop-Webbrowser.

Der vorläufige Projektname lautet:

**AETERNIS – Beyond the Stars**

Das Spiel soll das Spielgefühl klassischer Weltraum-Browsergames der frühen 2000er-Jahre wiederbeleben und mit modernen Technologien, prozeduraler Grafik, komplexen Produktionsketten, intelligenten KI-Zivilisationen und individuellen außerirdischen Spezies verbinden.

Als Inspiration dienen klassische Browsergames wie OGame, X-Wars, Galaxywars und Space Pioneers sowie moderne Weltraumstrategiespiele wie Stellaris und Master of Orion.

Die Atmosphäre soll an hochwertige Science-Fiction-Universen erinnern, insbesondere an die Themen Erforschung, Diplomatie, fremde Zivilisationen und interstellare Konflikte.

Entwickle jedoch ein vollständig eigenständiges Universum mit eigenen Namen, Völkern, Raumschiffen, Technologien, Gebäuden, Grafiken und Hintergrundgeschichten.

Übernimm keine geschützten Schiffsdesigns, Marken, Figuren, Grafiken oder sonstigen fremden Inhalte.

Das Ergebnis darf keine reine Website, kein statisches Dashboard und keine oberflächliche Tech-Demo sein.

Es muss ein tatsächlich funktionierendes, langfristig spielbares und systematisch erweiterbares Strategiespiel entstehen.

Sämtliche als implementiert ausgewiesenen Spielmechaniken müssen tatsächlich funktionieren.

---

## 2. Verbindliche Spielvision

Das Spiel besitzt folgende grundlegende Eigenschaften:

- Desktop-Browsergame.
- Singleplayer gegen eigenständig handelnde KI-Zivilisationen.
- Technisch für späteren Multiplayer vorbereitet.
- Persistente Echtzeitsimulation.
- Spielzeit läuft auch bei geschlossenem Browser weiter.
- Mehrere prozedural generierte Galaxien.
- Millionen potenzieller Planeten.
- Praktisch unbegrenzt erweiterbares Universum.
- Fotorealistische und cineastische Science-Fiction-Atmosphäre.
- Individuell generierte Planeten und Himmelskörper.
- Freie Wahl eines geeigneten Heimatplaneten.
- Sechs asymmetrische spielbare Spezies.
- Dauerhaft geschützter Heimatplanet.
- Aufbau einer interstellaren Zivilisation.
- Komplexe Ressourcenwirtschaft und Produktionsketten.
- Bevölkerung, Nahrung, Wohnraum und Zufriedenheit.
- Forschung und technologische Entwicklung.
- Kolonisierung weiterer Planeten.
- Automatisierte Handelsrouten.
- Interstellare Märkte.
- Umfangreicher Flottenbau.
- Raumkämpfe und planetare Invasionen.
- Individuell konfigurierbare Raumstationen.
- Visuell sichtbare Raumstationsupgrades.
- Diplomatie, Bündnisse, Spionage und Sabotage.
- Terraforming.
- Megastrukturen.
- Langfristige Endgame-Technologien.

Das Spiel folgt grundsätzlich den 4X-Prinzipien:

Explore, Expand, Exploit und Exterminate.

Militärische Vernichtung darf jedoch nicht die einzige Erfolgsstrategie sein.

Ermögliche friedliche, wirtschaftliche, wissenschaftliche, diplomatische und militärische Spielweisen.

Verzichte auf erzwungene Spielwelt-Resets, Pay-to-Win-Systeme und künstliche Monetarisierungsbarrieren.

Das Spiel soll grundsätzlich über Wochen, Monate oder Jahre gespielt werden können.

---

## 3. Verbindlicher Technologie-Stack

Verwende folgende Architektur.

### Backend

- Eine zum Entwicklungszeitpunkt aktiv unterstützte PHP-8-Version.
- PHP-FPM.
- PHP CLI für Hintergrundprozesse.
- Composer für Abhängigkeiten.
- PSR-4 Autoloading.
- Objektorientierte PHP-Architektur.
- Strict Types.
- Typisierte DTOs.
- Klare Trennung zwischen Domain-Logik, Infrastruktur und HTTP-Schicht.
- REST-orientierte JSON-API.
- Serverseitige Eingabevalidierung.
- PDO für Datenbankzugriffe.
- Prepared Statements.

Verwende bevorzugt eine schlanke, modulare PHP-Architektur.

Ein kleines PHP-Framework darf eingesetzt werden, wenn dies nachvollziehbare Vorteile bietet.

Vermeide unnötig komplexe Framework-Abhängigkeiten.

### Frontend

- HTML5.
- Modernes CSS.
- CSS Grid.
- Flexbox.
- CSS Custom Properties.
- JavaScript ES Modules.
- Fetch API.
- Three.js.
- WebGL.
- GLSL Shader.
- Canvas für geeignete Visualisierungen.
- SVG für technische Diagramme, Symbole und Benutzeroberflächen.

Das Frontend soll modular, wartbar und erweiterbar sein.

Verwende bevorzugt natives JavaScript anstelle eines großen Frontend-Frameworks.

TypeScript darf optional verwendet werden, sofern der zusätzliche Build-Prozess einen tatsächlichen Vorteil bietet.

Node.js darf optional als Build- oder Testwerkzeug eingesetzt werden, ist jedoch kein notwendiger Bestandteil der produktiven Serverarchitektur.

React, Vue und Angular sind keine zwingenden Voraussetzungen.

### Datenbank

Verwende ausschließlich SQLite als primäre Datenbank der ersten Spielversion.

Keine verpflichtende PostgreSQL-, MySQL- oder MariaDB-Installation.

Verwende:

- PDO SQLite.
- SQLite Foreign Keys.
- WAL-Modus.
- Busy Timeout.
- Kurze Schreibtransaktionen.
- Versionierte SQL-Migrationen.
- Datenbankindizes.
- Eindeutige Constraints.
- Konsistente Transaktionen.
- Optimierte Datenbankabfragen.
- Automatisierte Backups.

Berücksichtige ausdrücklich, dass SQLite nur einen gleichzeitigen Schreibvorgang unterstützt.

Vermeide unnötige Schreiboperationen und lange Schreibtransaktionen.

Implementiere begrenzte Wiederholungsversuche bei vorübergehenden Datenbanksperren.

Verwende bei kritischen Buchungen geeignete transaktionale Sperr- und Validierungsstrategien.

Lagere Datenbankzugriffe in Repository-Klassen aus, sodass bei späterem umfangreichem Multiplayer auf eine andere Datenbank migriert werden könnte.

Die SQLite-Datenbank muss sich außerhalb des öffentlich erreichbaren Webverzeichnisses befinden.

---

## 4. Docker-Serverarchitektur

Das gesamte Spiel muss mit Docker Compose gestartet werden können.

Erstelle mindestens folgende Services:

### nginx

Aufgaben:

- Auslieferung statischer Dateien.
- Auslieferung von CSS, JavaScript und Grafiken.
- Weiterleitung dynamischer Anfragen an PHP-FPM.
- FastCGI-Konfiguration.
- Kompression.
- Cache-Control für versionierte Assets.
- Sicherheitsheader.
- Optionaler HTTPS-Betrieb.
- Healthcheck.
- Zugriffsschutz auf interne Dateien.

Nginx ist der einzige standardmäßig öffentlich erreichbare Container.

### php-fpm

Aufgaben:

- Verarbeitung der HTTP-Anfragen.
- API-Endpunkte.
- Authentifizierung.
- Spielstandverwaltung.
- Benutzeraktionen.
- Serverseitige Geschäftslogik.
- Datenbankzugriffe.

Der PHP-FPM-Port darf nicht öffentlich exponiert werden.

### game-worker

Ein eigenständiger PHP-CLI-Prozess.

Aufgaben:

- Spielsimulation.
- Ereignisverarbeitung.
- Bauaufträge.
- Forschungsabschlüsse.
- Ressourcenberechnungen.
- Flottenbewegungen.
- KI-Entscheidungen.
- Handelsrouten.
- Kampfauswertung.
- Bevölkerungsentwicklung.
- Verarbeitung der Offline-Zeit.

Verwende dieselben Game-Engine-Module wie im PHP-FPM-Container.

Dupliziere keine Spielregeln zwischen API und Worker.

Der Worker muss kontrolliert beendet und automatisch neu gestartet werden können.

Implementiere eine Worker-Sperre beziehungsweise ein Lease-System, das versehentliche parallele Simulation derselben Welt verhindert.

### migration

Ein einmalig ausführbarer Service oder CLI-Befehl für:

- Datenbankinitialisierung.
- Datenbankmigrationen.
- Installation statischer Spieldefinitionen.
- Versionsprüfung.

Migrationen dürfen nicht bei jeder Webanfrage ausgeführt werden.

### backup

Optionaler Backup-Service oder ausführbarer CLI-Befehl.

Aufgaben:

- Konsistente SQLite-Backups.
- Rotierende Sicherungen.
- Spielstandexporte.
- Wiederherstellungsprüfung.
- Aufbewahrungsregeln.

Verwende das SQLite-Backup-Verfahren oder eine nachweislich konsistente alternative Methode. Kopiere eine aktiv verwendete Datenbank nicht unkontrolliert während laufender Schreibvorgänge.

### Persistente Daten

Verwende persistente Docker Volumes für:

- SQLite-Datenbank inklusive ihrer zugehörigen WAL-Dateien.
- Generierte Grafiken.
- Spielstände und Exporte.
- Backups.
- Relevante persistente Anwendungsdaten.

PHP-FPM und Game Worker müssen auf dasselbe lokale Datenbank-Volume zugreifen können.

Betreibe die SQLite-Datenbank auf einem lokalen Dateisystem desselben Hosts und nicht auf einem ungeeigneten Netzwerkdateisystem.

Container müssen ohne Datenverlust neu erstellt werden können.

### Infrastrukturdateien

Erstelle:

- compose.yaml
- Dockerfile
- docker/nginx/default.conf
- docker/php/php.ini
- docker/php/fpm.conf
- docker/worker/
- .env.example
- .dockerignore
- .gitignore
- Start- und Wartungsskripte
- Backup- und Restore-Skripte

Ziel ist ein möglichst einfacher Start über:

docker compose up -d --build

Dokumentiere die Datenbankinitialisierung, den Healthcheck, die Logs, die Sicherung und Wiederherstellung sowie alle notwendigen Startparameter.

Verwende festgelegte, gepflegte Image-Versionen anstelle unkontrollierter latest-Tags.

---

## 5. Projektstruktur

Verwende eine nachvollziehbare Projektstruktur, beispielsweise:

- public/
  - index.php
  - assets/
  - css/
  - js/
  - images/
  - shaders/
  - models/
- src/
  - Application/
  - Domain/
  - Infrastructure/
  - Http/
  - Database/
  - Security/
  - GameEngine/
  - Simulation/
  - Universe/
  - Planets/
  - Species/
  - Economy/
  - Population/
  - Buildings/
  - Research/
  - Fleets/
  - Combat/
  - Stations/
  - Trade/
  - Diplomacy/
  - Intelligence/
  - AI/
  - Megastructures/
- config/
  - resources/
  - buildings/
  - species/
  - technologies/
  - ships/
  - station_modules/
  - balance/
- database/
  - migrations/
  - seeds/
- bin/
  - worker.php
  - migrate.php
  - backup.php
  - restore.php
  - simulate.php
- storage/
  - database/
  - assets/
  - backups/
  - exports/
- tests/
  - Unit/
  - Integration/
  - EndToEnd/
- docker/
- docs/

Nur public/ darf direkt durch den Webserver ausgeliefert werden.

API-Schlüssel, SQLite-Dateien, interne Konfigurationen und Sicherungen dürfen niemals öffentlich erreichbar sein.

---

## 6. Persistente Echtzeitsimulation

Die Spielwelt existiert unabhängig vom geöffneten Browser.

Solange der Server läuft, verarbeitet ein Hintergrundprozess die Spielwelt.

Wurde auch der Server heruntergefahren, berechne den verstrichenen Zeitraum beim Neustart anhand persistenter Zeitstempel nach.

Verwende eine ereignisbasierte Simulation und analytische Berechnungen.

Simuliere nicht sekündlich jeden Planeten der gesamten Spielwelt.

Verwende serverseitige UTC-Zeitstempel und eine abstrahierte Spieluhr.

Zeitabhängige Prozesse besitzen unter anderem:

- start_at
- finish_at
- last_processed_at
- world_id
- entity_id
- status
- event_type
- event_version

Verarbeite Ereignisse deterministisch anhand von Zeitpunkt, Priorität und stabiler ID.

Beachte zwischenzeitliche Änderungen von Produktion, Lagergrenzen, Ressourcenverbrauch, Bevölkerungsentwicklung, Energieversorgung und Infrastruktur.

Implementiere:

- Persistente Ereigniswarteschlangen.
- Idempotente Verarbeitung.
- Schutz vor doppelten Buchungen.
- Transaktionale Zustandsänderungen.
- Wiederherstellung nach Abstürzen.
- Begrenzte Verarbeitungspakete.
- Fortsetzbare Offline-Simulation.
- Deterministische Zufalls-Seeds.
- Konfigurierbare Spielgeschwindigkeit.
- Kontrollierte Verarbeitung großer Offline-Zeiträume.

Ressourcenproduktion soll grundsätzlich aus dem letzten verarbeiteten Zustand und dem verstrichenen Zeitraum berechnet werden.

Die Browser-Uhr darf niemals die autoritative Spielzeit bestimmen.

Implementiere standardmäßig 1x Echtzeit.

Zusätzlich sind beschleunigte Spielwelten und ein klar getrennter Entwicklungsmodus möglich.

---

## 7. Neues Spiel und freie Planetenwahl

Beim Start eines neuen Spiels kann der Spieler:

1. Einen Spielstand benennen.
2. Einen eigenen Imperiumsnamen festlegen.
3. Eine Spezies auswählen.
4. Eine Flagge und Imperiumsfarben bestimmen.
5. Die KI-Schwierigkeit auswählen.
6. Einen Universums-Seed bestimmen.
7. Die Spielgeschwindigkeit konfigurieren.
8. Eine Galaxie auswählen.
9. Einen Sektor auswählen.
10. Ein Sonnensystem auswählen.
11. Einen geeigneten unbesiedelten Planeten auswählen.
12. Seine Zivilisation gründen.

Die Auswahl des Startplaneten soll frei und nicht auf wenige vorgegebene Welten begrenzt sein.

Zeige während der Auswahl eine hochwertige Planetenvorschau mit:

- Individuellem Erscheinungsbild.
- Planetentyp.
- Temperatur.
- Atmosphäre.
- Gravitation.
- Größe.
- Rohstoffvorkommen.
- Gebäudeflächen.
- Besiedelbarkeit.
- Strategischer Lage.
- Besonderheiten für die gewählte Spezies.
- Entfernung zu Nachbarsystemen.

Ungeeignete Himmelskörper können später durch Forschung, Orbitalstationen oder Terraforming nutzbar werden.

Beginne mit ausreichenden Startressourcen und einer minimalen funktionsfähigen Infrastruktur.

Implementiere ein optionales interaktives Tutorial.

---

## 8. Unveränderliche Schutzregel für Heimatplaneten

Der erste vom Spieler besiedelte Planet wird als Heimatplanet definiert.

Diese Regel ist ein verbindlicher Bestandteil der Spiel-Engine und darf nicht nur durch die Benutzeroberfläche abgesichert werden.

Der Heimatplanet:

- Kann niemals von einem anderen Imperium erobert werden.
- Kann niemals seinen Eigentümer verlieren.
- Kann niemals vollständig zerstört werden.
- Kann niemals verkauft werden.
- Kann niemals aufgegeben werden.
- Kann niemals durch einen diplomatischen Vertrag übertragen werden.
- Kann niemals durch Sabotage übernommen werden.
- Kann niemals durch eine Megawaffe vernichtet werden.
- Kann niemals durch KI-Aktionen aus dem Spiel entfernt werden.

Speichere die Heimatplanetenzuordnung dauerhaft und unveränderlich im Spielzustand.

Verhindere auf Anwendungsebene und durch geeignete Datenbankregeln, dass normale Besitzübertragungen oder Löschvorgänge diese Schutzregel umgehen.

Der Heimatplanet darf grundsätzlich angegriffen werden.

Mögliche Folgen eines Angriffs:

- Verlust stationierter Flotten.
- Beschädigung von Verteidigungsanlagen.
- Verlust eines begrenzten Anteils ungeschützter Ressourcen.
- Temporäre Produktionsstörungen.
- Beschädigung ausgewählter Infrastruktur.
- Vorübergehende Einschränkungen.

Nicht zulässig sind:

- Dauerhafte Blockade.
- Vollständige Vernichtung der Bevölkerung.
- Verlust sämtlicher Grundinfrastruktur.
- Dauerhafte wirtschaftliche Handlungsunfähigkeit.
- Eigentümerwechsel.

Implementiere einen geschützten Ressourcenbestand, der einen wirtschaftlichen Wiederaufbau ermöglicht.

Erhalte beziehungsweise stelle nach schweren Angriffen eine minimale Produktions- und Versorgungsfähigkeit sicher.

Implementiere Schutzzeiten gegen unmittelbar aufeinanderfolgende Überfälle.

Falls der Spieler alle anderen Kolonien verliert, muss er sein Imperium vom Heimatplaneten aus erneut aufbauen können.

Dieselbe grundlegende Eigentumsschutzregel gilt für etablierte KI-Imperien.

Andere Kolonien und Raumstationen können grundsätzlich erobert, beschädigt oder verloren werden.

Erstelle automatisierte Tests für sämtliche möglichen Wege einer Besitzübertragung.

---

## 9. Prozedurales Universum

Das Universum ist hierarchisch organisiert:

Universum → Galaxie → Sektor → Sonnensystem → Himmelskörper.

Unterstütze:

- Spiralgalaxien.
- Balkenspiralgalaxien.
- Elliptische Galaxien.
- Irreguläre Galaxien.
- Sternhaufen.
- Nebel.
- Doppelsternsysteme.
- Schwarze Löcher.
- Neutronensterne.
- Asteroidenfelder.
- Monde.
- Planeten.
- Anomalien.
- Raumstationen.
- Verlassene Megastrukturen.
- Intergalaktische Regionen.

Verwende deterministische, koordinatenbasierte Seeds.

Identische Seeds und Koordinaten erzeugen stets dieselben astronomischen Objekte.

Speichere eine Generator-Version.

Generiere nicht Millionen Datenbankzeilen beim Start einer neuen Welt.

Verwende Lazy Generation:

- Erzeuge Regionen bei Bedarf.
- Rekonstruiere unveränderte Himmelskörper aus ihren Seeds.
- Speichere entdeckte, besiedelte und veränderte Objekte.
- Simuliere aktive Regionen detailliert.
- Simuliere entfernte KI-Regionen auf aggregierter Ebene.
- Verhindere Widersprüche beim Wechsel zwischen Simulationsstufen.

Implementiere stabile Koordinaten und Objektidentifikatoren.

Beispiel:

G-001 / SEC-0042 / SYS-0118 / P-03 / M-01.

Erstelle eine interaktive Sternenkarte mit Zoomstufen, Suche, Filtern und Entfernungsberechnung.

Kartenfilter:

- Eigene Planeten.
- Verbündete Planeten.
- Neutrale Planeten.
- Feindliche Planeten.
- Unbekannte Systeme.
- Ressourcenreiche Planeten.
- Bewohnbare Planeten.
- Handelsrouten.
- Flottenbewegungen.
- Raumstationen.
- Sprungtore.
- Megastrukturen.
- Strategische Engpässe.

Implementiere Fog of War.

Nicht entdeckte Regionen dürfen keine vollständigen Informationen preisgeben.

---

## 10. Fotorealistische prozedurale Planetengenerierung

Die visuelle Qualität der Planeten besitzt höchste Priorität.

Jeder Planet erhält eine eindeutige Planet-DNA.

Eigenschaften:

- Seed.
- Generator-Version.
- Planetentyp.
- Radius.
- Masse.
- Gravitation.
- Rotation.
- Achsenneigung.
- Orbit.
- Temperatur.
- Atmosphärenzusammensetzung.
- Atmosphärendichte.
- Wasseranteil.
- Kontinente.
- Wolkendichte.
- Oberflächenfarbe.
- Gebirge.
- Biomverteilung.
- Geologische Aktivität.
- Ringsystem.
- Monde.
- Rohstoffvorkommen.
- Strahlungsbelastung.
- Besiedelbarkeit.

Unterstütze mindestens:

- Erdähnliche Planeten.
- Wüstenplaneten.
- Eisplaneten.
- Ozeanplaneten.
- Vulkanplaneten.
- Toxische Planeten.
- Kristallwelten.
- Ödlandplaneten.
- Gasriesen.
- Eisriesen.
- Supererden.
- Zwergplaneten.

Verwende wissenschaftlich plausible Zusammenhänge zwischen Sternklasse, Orbit und Planetenbedingungen. Dokumentiere spielerische Abweichungen.

Implementiere einen hochwertigen Three.js-Planet-Renderer.

Verwende:

- Kugelgeometrien.
- Prozedurale Noise-Funktionen.
- GLSL Shader.
- Normal Maps.
- Oberflächendetails.
- Atmosphärisches Streulicht.
- Realistische Lichtreflexionen.
- Atmosphärische Farbübergänge.
- Dynamische Wolkenschichten.
- Langsame Rotation.
- Tag-Nacht-Grenzen.
- Planetare Ringe.
- Mondschatten, soweit performant umsetzbar.
- Meeresreflexionen.
- Vulkanische Aktivität.
- Polkappen.
- Stadtlichter.

Der Planet muss beim erneuten Besuch wiedererkennbar bleiben.

Implementiere sichtbare Veränderungen durch:

- Bevölkerungswachstum.
- Industrialisierung.
- Terraforming.
- Umweltverschmutzung.
- Kolonieausbau.
- Planetare Energieinfrastruktur.

Generiere Vorschaubilder für die Planetenliste und speichere diese im Asset-Cache.

Verwende Level of Detail und unterschiedliche Qualitätsstufen.

Die Hauptansicht eines Planeten soll durch eine große, beeindruckende, animierte Darstellung dominiert werden.

### Optionale KI-Bildgenerierung

Implementiere eine austauschbare AI-Image-Provider-Schnittstelle.

Die Schnittstelle kann zusätzliche Bilder generieren für:

- Individuelle Planetenlandschaften.
- Städte.
- Kolonien.
- Gebäude.
- Völkerporträts.
- Raumschiffe.
- Raumstationen.
- Außerirdische Ruinen.
- Besondere Ereignisse.

Verwende persistentes Asset-Caching, Kostenlimits, Job-Warteschlangen und sichere serverseitige API-Schlüssel.

Speichere generierte Assets zusammen mit Prompt, Seed, Anbieter und Asset-Version.

Externe Bild-KI darf keine Voraussetzung für das funktionierende Grundspiel sein.

Ohne API-Schlüssel muss die gesamte Spielwelt prozedural dargestellt werden können.

Unterscheide klar zwischen tatsächlich KI-generierten Bildern und prozedural gerenderten Grafiken.

---

## 11. Spielbare Zivilisationen

Implementiere sechs eigenständige asymmetrische Spezies.

Alle Spezies erhalten individuelle:

- Bedürfnisse.
- Produktionsboni.
- Nachteile.
- Kolonisierungsbedingungen.
- Forschungsmodifikatoren.
- Gebäude.
- Raumschiffe.
- Raumstationsdesigns.
- Spezialmodule.
- Technologien.
- Hintergrundgeschichten.
- Diplomatische Besonderheiten.
- Grafische Identitäten.

### Terranische Union

Menschen, vielseitige Forscher und Diplomaten.

Boni:

- Forschung +15 %.
- Netto-Handelsertrag +15 %.
- Kolonisierungsgeschwindigkeit +10 %.

Nachteil:

- Waffenstärke −10 %.

Spezialgebäude:

- Interstellare Akademie.
- Föderationszentrum.
- Xenobiologisches Institut.

Spezialschiffe:

- Diplomatischer Kreuzer.
- Langstrecken-Forschungsschiff.

Spezialstationsmodule:

- Diplomatische Botschaft.
- Interstellare Forschungsplattform.

Design: funktionale helle Legierungen, Blau, Weiß und elegante technische Strukturen.

### Khar'Vok-Imperium

Militärisch orientierte Spezies mit hierarchischer Gesellschaft und Ehrenkodex.

Boni:

- Waffenstärke +25 %.
- Panzerung +20 %.
- Bodenkampfstärke +15 %.

Nachteile:

- Forschung −20 %.
- Flottenunterhalt +15 %.

Spezialgebäude:

- Kriegsakademie.
- Rüstungsfestung.
- Elitekasernen.

Spezialschiffe:

- Schwerer Angriffskreuzer.
- Belagerungsdreadnought.

Spezialstationsmodule:

- Schweres Waffenbollwerk.
- Militärischer Flottenkommandokern.

Design: massive kantige Konstruktionen, dunkle Metalle, Bronze und Rot.

### Vaelorianisches Direktorat

Strategisch orientierte Spezies mit hochentwickelter Tarn- und Informationstechnologie.

Boni:

- Spionage +30 %.
- Antriebseffizienz +20 %.
- Tarnfähigkeit +20 %.

Nachteil:

- Bevölkerungswachstum −15 %.

Spezialgebäude:

- Geheimdienstzentrum.
- Tarntechnologielabor.
- Strategisches Überwachungsnetz.

Spezialschiffe:

- Tarnfregatte.
- Verdeckter Angriffskreuzer.

Spezialstationsmodule:

- Tarnfeldgenerator.
- Elektronisches Überwachungszentrum.

Design: dunkle, stromlinienförmige Konstruktionen mit grünen Akzenten.

### Nexus-Kollektiv

Synthetische Maschinenzivilisation.

Boni:

- Industrielle Produktion +30 %.
- Bergbau +20 %.
- Kein biologischer Nahrungsverbrauch.

Nachteil:

- Energiebedarf +50 %.

Bevölkerung wird hergestellt und benötigt Wartung, Ersatzteile und Energie.

Spezialgebäude:

- Drohnenfabrik.
- Zentraler Rechenkern.
- Automatisierter Produktionskomplex.

Spezialschiffe:

- Drohnenschwarm-Träger.
- Autonomes Konstruktionsschiff.

Spezialstationsmodule:

- Autonomer Produktionskern.
- Drohnenschwarm-Hangar.
- Quantenrechenzentrum.

Design: geometrische, hochmodulare Strukturen, Schwarzmetall und kaltes blaues Licht.

### Zorathi-Handelskonsortium

Wirtschaftlich orientierte Zivilisation.

Boni:

- Netto-Handelsertrag +30 %.
- Frachtraum +40 %.
- Handelsgebühren −20 %.

Nachteil:

- Militärische Angriffsstärke −20 %.

Spezialgebäude:

- Interstellare Handelsbörse.
- Kreditinstitut.
- Logistikzentrum.

Spezialschiffe:

- Megafrachter.
- Mobile Handelsstation.

Spezialstationsmodule:

- Galaktische Handelsbörse.
- Automatisiertes Frachtterminal.
- Interstellare Bank.

Design: industrielle modulare Strukturen mit großen Frachträumen, Bronze und Gold.

### Elyndra

Uralte Zivilisation mit hochentwickelter Energie- und Kristalltechnologie.

Boni:

- Schildstärke +35 %.
- Energieeffizienz +25 %.
- Fortgeschrittene Forschung +20 %.

Nachteile:

- Schiffsbaukosten +30 %.
- Bevölkerungswachstum −25 %.

Spezialgebäude:

- Kristallreaktor.
- Energieharmonisierungskern.
- Terraforming-Observatorium.

Spezialschiffe:

- Energieschild-Kreuzer.
- Phasenschiff.

Spezialstationsmodule:

- Kristallenergiekern.
- Verstärkter Phasenschild.
- Raumzeit-Forschungslabor.

Design: elegante kristalline Strukturen, Silber und violette Lichteffekte.

Alle Prozentwerte sind initiale Balancing-Hypothesen.

Definiere exakt, auf welche Basiswerte Modifikatoren wirken und wie sie kombiniert werden.

Verhindere unbegrenzt skalierende Boni und wirtschaftliche Exploits.

---

## 12. Ressourcen und Wirtschaftsmodell

Basisressourcen:

- Metall.
- Kristalle.
- Wasser.
- Nahrung.
- Deuterium.
- Edelgase.
- Biomasse.
- Seltene Erden.

Verarbeitete Ressourcen:

- Legierungen.
- Mikrochips.
- Verbundwerkstoffe.
- Treibstoff.
- Antimaterie.
- Hochtechnologie-Komponenten.

Wirtschaftliche Kapazitäten:

- Credits.
- Energie.
- Arbeitskräfte.
- Forschungspunkte.
- Wohnraum.
- Rechenkapazität für synthetische Spezies.

Lagerfähige Ressourcen werden pro Planet, Raumstation oder Flotte verwaltet.

Credits können imperiumsweit verwaltet werden.

Energie, Wohnraum, Arbeitskräfte und Rechenkapazität sind grundsätzlich lokale Kapazitätswerte.

Definiere jede Ressource datengetrieben.

Eigenschaften:

- ID.
- Name.
- Beschreibung.
- Kategorie.
- Seltenheit.
- Basispreis.
- Transportvolumen.
- Lagerbedarf.
- Produktionsmöglichkeiten.
- Verbrauchsmöglichkeiten.
- Handelsfähigkeit.

Beispielhafte Produktionsketten:

- Metall → Legierungen → Schiffsrümpfe.
- Kristalle und seltene Erden → Mikrochips.
- Mikrochips und Legierungen → Hochtechnologie-Komponenten.
- Wasser und Energie → Deuterium.
- Deuterium → Treibstoff.
- Wasser, Biomasse und Energie → Nahrung.
- Edelgase und Energie → fortgeschrittene Antriebsmaterialien.
- Hochentwickelte Forschung und Energie → Antimaterie.

Produktionsanlagen berücksichtigen:

- Rohstoffvorkommen.
- Gebäudestufe.
- Energieversorgung.
- Arbeitskräfte.
- Speziesboni.
- Forschung.
- Stabilität.
- Eingangsmaterialien.
- Lagergrenzen.

Implementiere konfigurierbare Produktionsprioritäten.

Verwende feste Dezimalpräzision beziehungsweise ganzzahlige kleinste Ressourceneinheiten für kritische Buchungen.

Verhindere negative Bestände, Rundungsexploits und unendliche Produktionskreisläufe.

---

## 13. Gebäude und planetare Infrastruktur

Jedes Gebäude besitzt:

- ID.
- Name.
- Kategorie.
- Beschreibung.
- Gebäudestufe.
- Baukosten.
- Bauzeit.
- Energiebedarf oder Energieproduktion.
- Ressourcenverbrauch.
- Ressourcenproduktion.
- Arbeitskräftebedarf.
- Platzbedarf.
- Technologieanforderungen.
- Gebäudevoraussetzungen.
- Optionale Speziesbeschränkungen.
- Individuelles grafisches Asset.

Gebäudekategorien:

### Rohstoffgewinnung

Metallmine, Kristallmine, Wasserförderanlage, Gasförderanlage, Tiefenbergbau und Raffinerie für seltene Erden.

### Energieversorgung

Solarkraftwerk, Geothermiekraftwerk, Kernreaktor, Fusionskraftwerk, Antimateriereaktor und orbitale Solarkollektoren.

### Industrie

Legierungswerk, Chipfabrik, Robotikfabrik, Verbundwerkstofffabrik, Treibstoffraffinerie und Hochtechnologiefabrik.

### Bevölkerung

Wohnkomplex, Agrarkuppel, Hydroponikfarm, Krankenhaus, Bildungszentrum, Freizeitzentrum und Lebenserhaltungssystem.

### Forschung

Forschungslabor, Wissenschaftsakademie, Astrophysikinstitut, Biotechnologiezentrum, Quantenlabor und Xenoarchäologiezentrum.

### Logistik

Raumhafen, Lagerhäuser, Treibstoffdepot, Logistikzentrum und Handelszentrum.

### Militär

Schiffswerft, Flottenstützpunkt, Kasernen, Militärakademie, Kommandozentrale und Geheimdienstzentrum.

### Planetare Entwicklung

Kolonieverwaltung, planetare Verwaltung, Atmosphärengenerator, Terraforming-Anlage und planetarer Schildgenerator.

Implementiere Gebäudestufen, Bauwarteschlangen, Abbruchregeln, Rückerstattungen und Voraussetzungen.

Verwende zentral konfigurierbare Kosten- und Zeitformeln.

Beispiel:

Kosten für Gebäudestufe L = Basiskosten × Kostenfaktor hoch L−1.

Produktionssteigerungen dürfen nicht unkontrolliert exponentiell wachsen.

Zeige jederzeit Kosten, Fertigstellungszeit und tatsächliche Auswirkungen einer Aufwertung.

---

## 14. Bevölkerung und planetare Gesellschaft

Implementiere für biologische Spezies:

- Bevölkerungsanzahl.
- Bevölkerungswachstum.
- Geburten und Sterblichkeit als aggregierte Werte.
- Wohnraum.
- Nahrungsbedarf.
- Wasserbedarf.
- Arbeitskräfte.
- Bildung.
- Gesundheit.
- Zufriedenheit.
- Stabilität.
- Migration.
- Umweltqualität.

Für synthetische Spezies verwende:

- Produktionseinheiten.
- Wartungszustand.
- Rechenkapazität.
- Energiebedarf.
- Ersatzteilversorgung.

Bevölkerungswachstum hängt von Besiedelbarkeit, Wohnraum, Nahrung, Gesundheit und Stabilität ab.

Versorgungskrisen sollen die Produktivität beeinflussen.

Biete nachvollziehbare Warnungen und geeignete Gegenmaßnahmen.

Ermögliche später multikulturelle Kolonien mit unterschiedlichen Spezies und kompatiblen Lebensbedingungen.

Eine komplexe Regierungssimulation ist kein zwingender Bestandteil der ersten Version.

---

## 15. Forschung und Technologiebaum

Implementiere einen grafischen Technologiebaum mit klaren Voraussetzungen.

Forschungsbereiche:

- Grundlagenwissenschaften.
- Materialwissenschaften.
- Energiegewinnung.
- Kernfusion.
- Antimaterie.
- Computertechnologie.
- Künstliche Intelligenz.
- Robotik.
- Landwirtschaft.
- Biotechnologie.
- Medizin.
- Terraforming.
- Raumfahrttechnik.
- Antriebstechnologie.
- Schildtechnologie.
- Panzerung.
- Energiewaffen.
- Projektilwaffen.
- Raketentechnologie.
- Sensorik.
- Tarntechnologie.
- Logistik.
- Handel.
- Kolonisierung.
- Raumstationstechnik.
- Planetare Verteidigung.
- Diplomatie.
- Xenoarchäologie.
- Sprungtortechnologie.
- Megastruktur-Engineering.

Unterstütze einmalige Freischaltungen und stufenbasierte Verbesserungen.

Forschung schaltet neue Gebäude, Schiffe, Produktionsketten, Stationsmodule, Fähigkeiten und Technologien frei.

Unterstütze imperiumsweite Forschung und den Beitrag mehrerer Forschungsplaneten.

Verwende einen gerichteten azyklischen Abhängigkeitsgraphen.

Prüfe automatisch auf zirkuläre und unerreichbare Technologien.

---

## 16. Raumschiffe und Schiffswerften

Zivile Schiffsklassen:

- Spionagesonde.
- Scout.
- Forschungsschiff.
- Langstreckenexplorer.
- Kleiner Transporter.
- Mittlerer Frachter.
- Großraumfrachter.
- Megafrachter.
- Tanker.
- Kolonieschiff.
- Bergbauschiff.
- Recyclerschiff.
- Versorgungsschiff.
- Konstruktionsschiff.
- Terraforming-Schiff.

Militärische Schiffsklassen:

- Abfangjäger.
- Leichter Raumjäger.
- Schwerer Raumjäger.
- Bomber.
- Korvette.
- Fregatte.
- Zerstörer.
- Leichter Kreuzer.
- Schwerer Kreuzer.
- Schlachtkreuzer.
- Schlachtschiff.
- Trägerschiff.
- Belagerungsschiff.
- Invasionsschiff.
- Dreadnought.
- Titan.
- Mutterschiff.

Jeder Schiffstyp besitzt:

- ID.
- Klasse.
- Spezies.
- Name.
- Baukosten.
- Bauzeit.
- Rumpfpunkte.
- Panzerung.
- Schildpunkte.
- Waffenstärke.
- Waffentyp.
- Feuerrate.
- Zielgenauigkeit.
- Ausweichfähigkeit.
- Geschwindigkeit.
- Reichweite.
- Sensorreichweite.
- Tarnfähigkeit.
- Treibstoffverbrauch.
- Frachtraum.
- Mannschaftsbedarf.
- Unterhalt.
- Technologieanforderungen.
- Werftanforderungen.
- Individuelle grafische Darstellung.

Implementiere zunächst vorkonfigurierte Schiffstypen.

Erweitere das System später um einen modularen Schiffseditor.

Mögliche Module:

- Rümpfe.
- Reaktoren.
- Antriebe.
- Waffen.
- Schilde.
- Panzerung.
- Sensoren.
- Tarnsysteme.
- Frachträume.
- Hangars.
- Spezialausrüstung.

Beachte Modulplätze, Energiebedarf, Masse und technische Voraussetzungen.

Speichere Schiffsdesigns versioniert.

Bereits gebaute Schiffe dürfen durch Änderungen am Entwurf nicht kostenlos aufgewertet werden.

---

## 17. Flotten und Navigation

Spieler können Flotten erstellen, benennen, aufteilen, zusammenführen und beladen.

Flottenmissionen:

- Erkunden.
- Transportieren.
- Handeln.
- Stationieren.
- Kolonisieren.
- Angreifen.
- Verteidigen.
- Patrouillieren.
- Spionieren.
- Eskortieren.
- Blockieren.
- Bergbau.
- Trümmerbergung.
- Raumstation errichten.
- Raumstation versorgen.
- Raumstation reparieren.
- Megastruktur errichten.
- Planetare Invasion.
- Rückzug.
- Rückkehr.

Vor jeder Mission müssen angezeigt werden:

- Startort.
- Ziel.
- Entfernung.
- Flugzeit.
- Ankunftszeit.
- Treibstoffkosten.
- Flottenzusammensetzung.
- Frachtraum.
- Ladung.
- Missionsrisiken.
- Erwartete Rückkehrzeit.

Grundsätzlich bestimmt das langsamste Schiff die Geschwindigkeit eines gemeinsam reisenden Flottenverbands.

Verwende wissenschaftlich plausible Entfernungen und klar definierte fiktionale FTL-Technologien.

Flottenmissionen besitzen eine persistente Zustandsmaschine.

Verhindere die doppelte Verwendung von Schiffen.

Ein Schiff darf nicht gleichzeitig stationiert und Teil einer aktiven Mission sein.

---

## 18. Modulare Raumstationen als eigenständiges Spielsystem

Raumstationen sind keine einfachen planetaren Gebäude.

Sie sind eigenständige Objekte mit:

- Position im Weltraum.
- Eigentümer.
- Individuellem Namen.
- Speziesdesign.
- Entwicklungsstufe.
- Stationskern.
- Modulplätzen.
- Energieversorgung.
- Ressourcenbeständen.
- Personal oder Bevölkerung.
- Verteidigungswerten.
- Hangars.
- Andockkapazität.
- Produktionsmöglichkeiten.
- Unterhaltskosten.
- Struktureller Integrität.
- Individuellem 3D-Modell.

Raumstationen können grundsätzlich errichtet werden:

- Im Orbit eigener Planeten.
- Im Orbit unbesiedelter Himmelskörper, sofern die Besitz- und Stationsregeln dies zulassen.
- An strategischen Positionen eines Sonnensystems.
- In Asteroidenfeldern.
- An Handelsrouten.
- An Sprungtoren.
- In ausgewählten interstellaren Regionen.

Der Bau erfordert Ressourcen, Forschung und geeignete Konstruktionsschiffe.

### Entwicklungsstufen

Stufe 1: Orbitaler Außenposten mit 4 Modulplätzen.

Stufe 2: Kleine Raumstation mit 8 Modulplätzen.

Stufe 3: Erweiterte Raumstation mit 16 Modulplätzen.

Stufe 4: Orbitalkomplex mit 24 Modulplätzen.

Stufe 5: Sternenbasis mit 40 Modulplätzen.

Stufe 6: Megaraumstation mit 64 Modulplätzen.

Stufe 7: Zitadelle mit 96 Modulplätzen.

Diese Werte sind initiale Balancing-Werte.

Höhere Entwicklungsstufen ermöglichen zusätzliche Strukturmodule, Energieversorgung und erweiterte Funktionen.

### Stationstypen

Der Spieler soll seine Station grundsätzlich frei spezialisieren können.

Mögliche Spezialisierungen:

- Militärischer Außenposten.
- Orbitalfestung.
- Handelsstation.
- Logistikzentrum.
- Forschungsstation.
- Bergbaustation.
- Raffineriestation.
- Wohnstation.
- Flottenstützpunkt.
- Schiffswerft.
- Megawerft.
- Diplomatische Station.
- Überwachungsstation.
- Interstellarer Versorgungsposten.
- Kombinierte Mehrzweckstation.

Spezialisierungen ergeben sich aus tatsächlich installierten Modulen und gewählten Stationskernen.

---

## 19. Raumstationsmodule und Upgrades

Implementiere mindestens folgende Modulkategorien.

### Strukturmodule

- Verbindungskorridor.
- Verbindungsarm.
- Stationsring.
- Erweiterungsträger.
- Zentralknoten.
- Verstärkter Strukturträger.
- Panzerungssegment.
- Zusätzlicher Stationskern.

### Energieversorgung

- Kleine Solarpaneele.
- Große Solarkollektoren.
- Kernreaktor.
- Fusionsreaktor.
- Antimateriereaktor.
- Energiespeicher.
- Notstromgenerator.
- Energieverteilungsmodul.

### Logistik

- Andockarm.
- Docking-Port.
- Frachthangar.
- Lagercontainer.
- Großraumlager.
- Treibstofftank.
- Versorgungsdepot.
- Automatisiertes Frachtterminal.

### Schiffsbau

- Reparaturdock.
- Kleine Orbitalwerft.
- Große Orbitalwerft.
- Konstruktionsplattform.
- Kapitalschiffwerft.
- Megawerft.
- Schiffsausruestungszentrum.
- Drohnenhangar.

### Verteidigung

- Laserturm.
- Schwere Laserbatterie.
- Railgun.
- Raketenwerfer.
- Torpedobatterie.
- Plasmageschütz.
- Abfangsystem.
- Schildgenerator.
- Verstärkte Schildkuppel.
- Punktverteidigung.
- Verteidigungshangar.

### Industrie

- Metallraffinerie.
- Gasraffinerie.
- Legierungswerk.
- Treibstoffproduktion.
- Komponentenfabrik.
- Recyclinganlage.
- Robotikfabrik.

### Bevölkerung

- Wohnmodul.
- Rotierender Wohnring.
- Landwirtschaftskuppel.
- Lebenserhaltungsmodul.
- Wasseraufbereitung.
- Medizinische Station.
- Freizeitzentrum.
- Künstliches Gravitationsmodul.

### Forschung und Kommunikation

- Forschungslabor.
- Kommunikationsturm.
- Radaranlage.
- Langstreckensensor.
- Weltraumteleskop.
- Quantenlabor.
- Xenoarchäologisches Labor.
- Geheimdienstmodul.
- Tarnfeldgenerator.

### Handel und Diplomatie

- Handelszentrum.
- Interstellare Börse.
- Botschaft.
- Zollstation.
- Marktplatz.
- Finanzzentrum.
- Flottenkoordination.

### Speziesmodule

Ergänze die individuellen Spezialmodule der sechs spielbaren Spezies.

### Moduldefinition

Jedes Modul besitzt:

- Eindeutige ID.
- Name.
- Beschreibung.
- Kategorie.
- Modultyp.
- Entwicklungsstufe.
- Baukosten.
- Bauzeit.
- Reparaturkosten.
- Energieproduktion.
- Energieverbrauch.
- Personalbedarf.
- Produktionswerte.
- Verbrauchswerte.
- Frachtraum.
- Andockkapazität.
- Strukturpunkte.
- Panzerung.
- Waffenwerte.
- Schildwerte.
- Masse.
- Wärmeentwicklung.
- Slotbedarf.
- Anschlusstyp.
- Geometrische Abmessungen.
- Technologieanforderungen.
- Speziesbeschränkungen.
- 3D-Modell beziehungsweise prozeduralen Mesh-Generator.
- Verfügbare Materialvarianten.
- Upgrade-Stufen.

Module müssen einzeln aufgewertet, deaktiviert, repariert, ausgetauscht und demontiert werden können.

Eine Aufwertung verändert nicht nur technische Werte, sondern auch das Erscheinungsbild.

Beispiel:

Ein kleiner Laserturm entwickelt sich über mehrere Stufen zu einem größeren Geschützturm mit zusätzlicher Bewaffnung, größerem Gehäuse und verstärkter Kühlung.

---

## 20. Interaktiver visueller Raumstationseditor

Dieses System besitzt hohe Priorität für die visuelle Identität des Spiels.

Der Spieler erhält einen eigenständigen interaktiven 3D-Konstruktionseditor.

Funktionen:

- Raumstation frei drehen.
- Heranzoomen.
- Herauszoomen.
- Kamera schwenken.
- Module einzeln auswählen.
- Freie Anschlusspunkte anzeigen.
- Neue Module platzieren.
- Module drehen, sofern Anschlüsse dies zulassen.
- Module verschieben.
- Module aufwerten.
- Module entfernen.
- Geplante Erweiterungen als Vorschau darstellen.
- Energieversorgung anzeigen.
- Statistische Auswirkungen vor Baubeginn anzeigen.
- Kosten und Bauzeit berechnen.
- Stationskonfiguration speichern.
- Bauaufträge bestätigen.

### Aufbau des Editors

Linker Bereich:

- Modulkatalog.
- Kategorien.
- Verfügbare Module.
- Gesperrte Technologien.
- Filter.
- Suchfunktion.

Mittlerer Bereich:

- Große interaktive 3D-Ansicht.
- Aktuelle Stationsstruktur.
- Freie Anschlusspunkte.
- Platzierungsvorschau.
- Kollisionswarnungen.
- Visuelle Darstellung laufender Bauaufträge.

Rechter Bereich:

- Informationen zum ausgewählten Modul.
- Kosten.
- Bauzeit.
- Energiebedarf.
- Personalbedarf.
- Statistische Auswirkungen.
- Upgrade-Möglichkeiten.
- Reparaturmöglichkeiten.
- Deaktivierung und Demontage.

Unterer Bereich:

- Stationsübersicht.
- Verwendete Modulplätze.
- Freie Modulplätze.
- Energiebilanz.
- Bevölkerungs- und Personalwerte.
- Verteidigungsstärke.
- Lagerkapazität.
- Schiffsbaukapazität.
- Aktive Bauaufträge.

### Technische Umsetzung

Verwende Three.js und WebGL.

Jedes Modul ist ein separates 3D-Objekt mit definierten Anschlussstellen.

Speichere für jedes installierte Modul:

- station_id
- module_instance_id
- module_definition_id
- parent_module_id
- connection_point_id
- position_x
- position_y
- position_z
- rotation_x
- rotation_y
- rotation_z
- module_level
- construction_status
- health
- operational_status
- design_version

Verwende ein Anschluss- beziehungsweise Graphsystem.

Die Raumstation muss strukturell zusammenhängend sein.

Verhindere:

- Sich überschneidende Module.
- Ungültige Anschlusstypen.
- Frei schwebende Module.
- Doppelt belegte Anschlüsse.
- Überschrittene Modulplatzgrenzen.
- Nicht erforschte Module.
- Unbezahlte Module.
- Ungültige Strukturverbindungen.

Führe technische und wirtschaftliche Validierungen serverseitig durch.

Die clientseitige Vorschau allein ist nicht ausreichend.

Bei zu geringer Energie- oder Personalversorgung dürfen Module nur nach den festgelegten Spielregeln betrieben werden.

### Visuelle Veränderungen

Jedes installierte Modul muss sichtbar Bestandteil des Stationsmodells werden.

Beispiele:

- Zusätzliche Solarkollektoren vergrößern die Solarflächen.
- Weitere Andockmodule erzeugen sichtbare Docking-Arme.
- Eine Orbitalwerft erweitert die Station um ein sichtbares Konstruktionsgerüst.
- Waffenmodule ergänzen sichtbare Geschütztürme.
- Wohnmodule erzeugen sichtbare Habitate.
- Rotierende Wohnringe bewegen sich unabhängig vom Stationskern.
- Lagermodule ergänzen sichtbare Tanks und Container.
- Schildgeneratoren erzeugen optionale visuelle Schildfelder.
- Forschungslabore ergänzen Antennen und Sensorplattformen.
- Beschädigte Module zeigen sichtbare Schäden.
- Deaktivierte Module verlieren ihre aktive Beleuchtung.
- Module im Bau erscheinen als unvollständige Konstruktion.

Verwende prozedurale Meshes, eigene oder rechtmäßig nutzbare Modelle, physikalisch orientierte Materialien, Texturen, Lichteffekte und detaillierte Oberflächen.

Jede Spezies erhält eine eigene visuelle Designsprache.

Die gleiche technische Modulfunktion kann je nach Spezies unterschiedlich aussehen.

Erstelle zusätzlich einen automatischen Thumbnail-Renderer für jede Raumstationskonfiguration.

Ändert sich eine Station, aktualisiere das Vorschaubild anhand eines Konfigurations-Hashes.

Ziel ist, dass zwei unterschiedlich ausgebaute Raumstationen tatsächlich unterschiedlich aussehen.

### Spielmechanische Konsequenzen

Eine Station benötigt funktionierende Energieverteilung und gegebenenfalls Personal.

Beschädigte Energie- oder Strukturmodule können andere angeschlossene Module beeinträchtigen.

Implementiere Prioritäten für:

- Lebenserhaltung.
- Schilde.
- Verteidigung.
- Reparaturen.
- Industrie.
- Forschung.
- Handel.

Kritische Systeme sollen nachvollziehbar reagieren, wenn Ressourcen fehlen.

Die Position und Konfiguration der Module muss gespeichert und nach einem Serverneustart exakt wiederhergestellt werden.

---

## 21. Kampfsystem

Kämpfe werden serverseitig automatisch berechnet.

Berücksichtige:

- Schiffsklassen.
- Flottenzusammensetzung.
- Waffenarten.
- Schilde.
- Panzerung.
- Rumpfpunkte.
- Sensorik.
- Zielgenauigkeit.
- Ausweichfähigkeit.
- Formationen.
- Technologie.
- Speziesboni.
- Verteidigungsanlagen.
- Raumstationsmodule.
- Beschädigungen.
- Versorgung.
- Rückzugsmöglichkeiten.

Waffenarten:

- Laser.
- Plasma.
- Projektilwaffen.
- Railguns.
- Raketen.
- Torpedos.
- Ionenwaffen.
- Disruptoren.
- Fortschrittliche Energiewaffen.

Formationen:

- Ausgewogen.
- Defensiv.
- Keilformation.
- Fernkampf.
- Trägerverband.
- Schneller Angriff.
- Eskorte.
- Belagerung.

Verwende deterministisch gesetzte Zufalls-Seeds.

Kämpfe erfolgen in klar definierten Simulationsrunden mit maximalem Rundenlimit.

Verarbeite große Flotten mithilfe geeigneter aggregierter Einheiten.

Speichere strukturierte Kampfberichte.

Diese enthalten:

- Beteiligte Parteien.
- Flotten.
- Raumstationen.
- Verteidigungsanlagen.
- Ausgangsstärke.
- Formationen.
- Kampfrunden.
- Verursachten Schaden.
- Vernichtete Schiffe.
- Beschädigte Stationsmodule.
- Verlorene Infrastruktur.
- Überlebende Einheiten.
- Erbeutete Ressourcen.
- Trümmerfelder.
- Ergebnis.

Erstelle eine animierte Wiedergabe gespeicherter Kampfberichte.

Zeige Schiffsbewegungen, Waffenfeuer, Schildtreffer, Explosionen und Stationsschäden.

Die Animation darf das berechnete Ergebnis niemals verändern.

Implementiere Pausieren, Überspringen und variable Wiedergabegeschwindigkeiten.

---

## 22. Planetare Verteidigung und Invasionen

Verteidigungsanlagen:

- Raketenwerfer.
- Laserbatterien.
- Schwere Lasertürme.
- Railgun-Stellungen.
- Plasmageschütze.
- Ionenkanonen.
- Abfangsysteme.
- Verteidigungssatelliten.
- Orbitale Festungen.
- Kleine Schildkuppeln.
- Große Schildkuppeln.
- Planetare Schildgeneratoren.
- Bodentruppen.

Ein orbitaler Sieg allein führt nicht zur Eroberung eines Planeten.

Eine Invasion erfordert geeignete Invasionsschiffe, Bodentruppen und logistische Versorgung.

Berücksichtige Verteidigung, Bevölkerung, Widerstand und Stabilität.

Nach einer Eroberung können Wiederaufbau und Integration erforderlich sein.

Die Heimatplanetenschutzregel aus Abschnitt 8 hat ausnahmslos Vorrang.

Raumstationen können erobert oder zerstört werden, sofern sie nicht ausdrücklich durch eine andere Spielregel geschützt sind.

Module können gezielt beschädigt, repariert oder ersetzt werden.

---

## 23. Handel, Märkte und automatische Logistik

Implementiere:

- Kaufangebote.
- Verkaufsangebote.
- Angebot und Nachfrage.
- Dynamische Preise.
- Handelsgebühren.
- Verträge.
- Regionale Märkte.
- Handelsstationen.
- KI-Händler.
- Transportaufträge.
- Automatisierte Handelsrouten.

Ressourcen dürfen nicht unerklärlich teleportiert werden.

Handelsgeschäfte erzeugen reale Transportverpflichtungen, sofern Waren nicht bereits am Übergabeort liegen.

Verwende reservierte Warenbestände und Credits.

Eine Handelsroute besitzt:

- Startort.
- Zielort.
- Zugewiesene Schiffe.
- Transportierte Ressourcen.
- Maximale Transportmenge.
- Mindestlagerbestand am Start.
- Gewünschten Zielbestand.
- Ausführungsintervall.
- Treibstoffversorgung.
- Priorität.
- Optionale Eskorte.
- Aktivierungsstatus.

Planeten und Raumstationen können Start- oder Zielorte sein.

Handelsrouten reagieren auf:

- Ressourcenengpässe.
- Zerstörte Schiffe.
- Fehlenden Treibstoff.
- Beschädigte Andockmodule.
- Blockaden.
- Politische Veränderungen.
- Ausfall von Sprungtoren.

Zeige nachvollziehbare Meldungen bei fehlgeschlagenen Transporten.

---

## 24. Diplomatie und Spionage

Implementiere Beziehungen zwischen eigenständigen Imperien.

Beziehungswerte:

- Vertrauen.
- Bedrohungswahrnehmung.
- Handelsinteresse.
- Historische Interaktionen.
- Diplomatischer Status.
- Bekannte militärische Stärke.

Mögliche Vereinbarungen:

- Kontaktaufnahme.
- Handelsabkommen.
- Nichtangriffspakt.
- Forschungsabkommen.
- Verteidigungsbündnis.
- Allianz.
- Friedensvertrag.
- Waffenstillstand.
- Kriegserklärung.
- Handelsboykott.
- Gemeinsame Nutzung bestimmter Sprungtore.

Verträge müssen konkrete Spielregeln beeinflussen.

Spionage umfasst spielinterne Mechaniken für:

- Flottenaufklärung.
- Ressourcenaufklärung.
- Technologieaufklärung.
- Stationsaufklärung.
- Verdeckte Operationen.
- Sabotage.

Erfolgschancen werden durch Sensoren, Forschung, Speziesboni und Geheimdienstinfrastruktur beeinflusst.

Sabotage darf niemals den dauerhaften Heimatplanetenschutz umgehen.

---

## 25. Eigenständig handelnde KI-Zivilisationen

KI-Imperien verwenden grundsätzlich dieselben Spielregeln wie der menschliche Spieler.

Die KI soll:

- Planeten besiedeln.
- Gebäude errichten.
- Ressourcen produzieren.
- Versorgungskrisen beheben.
- Produktionsketten optimieren.
- Forschung betreiben.
- Raumschiffe bauen.
- Flotten zusammenstellen.
- Raumstationen planen.
- Raumstationsmodule installieren.
- Strategisch sinnvolle Stationsstandorte wählen.
- Handelsrouten einrichten.
- Handel betreiben.
- Territorien sichern.
- Beziehungen aufbauen.
- Bündnisse schließen.
- Bedrohungen bewerten.
- Kriege führen.
- Megastrukturen errichten.
- Auf Verluste reagieren.
- Langfristige Strategien entwickeln.

Verwende Utility AI, Zustandsmaschinen und zielorientierte Planung.

KI-Entscheidungen berücksichtigen:

- Ressourcenlage.
- Strategischen Nutzen.
- Zeitaufwand.
- Bedrohungen.
- Risiko.
- Expansionserwartung.
- Logistik.
- Diplomatische Beziehungen.
- Speziesmerkmale.
- Individuelle Persönlichkeit.

KI-Persönlichkeiten:

- Friedlicher Forscher.
- Aggressiver Eroberer.
- Händler.
- Isolationist.
- Diplomatischer Föderalist.
- Opportunist.
- Expansionsorientierter Kolonisator.
- Technologischer Spezialist.

Die KI darf keine unsichtbaren Ressourcen erhalten oder sämtliche unbekannten Spielerinformationen kennen.

Schwierigkeitsgrade sollen vor allem Entscheidungsqualität, Planungshorizont und Reaktionsfähigkeit beeinflussen.

Eventuelle wirtschaftliche KI-Boni müssen transparent sein.

Implementiere nachvollziehbare Entscheidungsprotokolle.

Die KI muss ohne kostenpflichtige Sprachmodell-API funktionieren.

Eine optionale Sprachmodellintegration kann individuelle diplomatische Nachrichten erzeugen. Autoritative Entscheidungen verbleiben in der Spiel-Engine.

---

## 26. Terraforming und sichtbare Planetenentwicklung

Terraforming ermöglicht die langfristige Veränderung von Planeten.

Mögliche Maßnahmen:

- Atmosphärenerzeugung.
- Atmosphärenreinigung.
- Temperaturregulierung.
- Wassergewinnung.
- Meeresbildung.
- Bodenaufbereitung.
- Strahlungsschutz.
- Einführung von Vegetation.
- Stabilisierung von Ökosystemen.

Terraforming benötigt:

- Forschung.
- Energie.
- Ressourcen.
- Spezialgebäude.
- Gegebenenfalls Terraforming-Schiffe.
- Zeit.

Verwende mehrere Terra­forming-Phasen.

Jede Phase verändert Planeteneigenschaften und die prozedurale Darstellung.

Ein trockener Wüstenplanet kann sich beispielsweise schrittweise zu einer Welt mit Ozeanen, Wolken und Vegetation entwickeln.

Die Planet-DNA bleibt als ursprüngliche Identität erhalten und wird um versionierte Umweltveränderungen ergänzt.

Implementiere sichtbares Koloniewachstum.

Entwicklungsstufen:

- Unbesiedelter Planet.
- Kleiner Außenposten.
- Forschungs- oder Bergbaukolonie.
- Wachsende Siedlung.
- Planetare Stadt.
- Industrielle Metropole.
- Hochentwickelte planetare Zivilisation.
- Megastadtwelt.

Stadtlichter, Infrastruktur und sichtbare Besiedlungsflächen sollen mit der tatsächlichen Entwicklung der Kolonie wachsen.

Berücksichtige auch Umweltverschmutzung und planetare Industrieentwicklung.

---

## 27. Megastrukturen

Megastrukturen sind langfristige Großprojekte.

Sie erfordern umfangreiche Ressourcen, Forschung, industrielle Kapazität und lange Bauzeiten.

Mögliche Megastrukturen:

- Orbitalringe.
- Gigantische Raumstationen.
- Megawerften.
- Rotierende Weltraumhabitate.
- Dyson-Schwärme.
- Sternenenergie-Kollektoren.
- Ringwelten.
- Künstliche Planeten.
- Intergalaktische Sprungtore.
- Gigantische Forschungsanlagen.
- Sternenobservatorien.
- Planetare Verteidigungsnetzwerke.

Jede Megastruktur besitzt:

- Eigenständige Objekt-ID.
- Individuellen Standort.
- Eigentümer.
- Bauphasen.
- Ressourcenanforderungen.
- Energieanforderungen.
- Technologische Voraussetzungen.
- Unterhaltskosten.
- Strategische Auswirkungen.
- Individuelle 3D-Darstellung.

Der Bau erfolgt in mehreren sichtbaren Entwicklungsphasen.

Eine Megastruktur soll während der Konstruktion bereits als unvollständiges Objekt auf der Systemkarte erscheinen.

Implementiere Unterbrechungen, Wiederaufnahme und Reparatur.

Megastrukturen dürfen die normale Spielwirtschaft nicht bedeutungslos machen.

---

## 28. Weltraumarchäologie und fremde Zivilisationen

Implementiere seltene prozedural erzeugte Entdeckungen.

Mögliche Objekte:

- Verlassene Raumstationen.
- Ruinen untergegangener Zivilisationen.
- Außerirdische Artefakte.
- Vergessene Forschungseinrichtungen.
- Antike Sprungtore.
- Verschollene Raumschiffe.
- Verlassene Megastrukturen.
- Unbekannte Signale.
- Mysteriöse Anomalien.
- Technologische Relikte.

Forschungsschiffe und Expeditionen können diese Objekte untersuchen.

Mögliche Ergebnisse:

- Neue Technologien.
- Forschungsfortschritt.
- Historische Informationen.
- Seltene Ressourcen.
- Baupläne.
- Diplomatische Kontakte.
- Neue Erkundungsmissionen.
- Beschädigungen und Verluste bei riskanten Expeditionen.

Verwende reproduzierbare Zufalls-Seeds und nachvollziehbare Ereigniswahrscheinlichkeiten.

Seltene Funde dürfen nicht unkontrolliert das wirtschaftliche Gleichgewicht zerstören.

Erstelle eine eigene historische Hintergrundgeschichte des Universums.

---

## 29. Megawerften und Kapitalschiffe

Implementiere spezielle orbitale Großwerften für fortgeschrittene Schiffe.

Normale planetare Werften dürfen nicht automatisch die größten Kapitalschiffe bauen können.

Fortgeschrittene Schiffsklassen benötigen:

- Ausreichend große Konstruktionsdocks.
- Spezialisierte Produktionsmodule.
- Energieversorgung.
- Konstruktionspersonal.
- Seltene Materialien.
- Hochtechnologie-Komponenten.
- Geeignete Technologien.

Megawerften ermöglichen den Bau von:

- Schweren Schlachtschiffen.
- Dreadnoughts.
- Riesigen Trägerschiffen.
- Titanen.
- Mutterschiffen.
- Mobilen Raumstationen.
- Megastruktur-Konstruktionsschiffen.

Zeige große Schiffe während des Baus innerhalb sichtbarer orbitaler Konstruktionsgerüste.

Implementiere mehrere Bauphasen.

Beispielsweise Rumpf, Energieversorgung, Antrieb, Bewaffnung und abschließende Systemintegration.

Der Verlust einer Megawerft kann strategisch bedeutende Folgen besitzen.

---

## 30. Sprungtore und interstellare Verkehrsnetze

Implementiere fortgeschrittene Sprungtornetzwerke.

Sprungtore können Sonnensysteme und bei fortgeschrittener Technologie Galaxien miteinander verbinden.

Eigenschaften:

- Standort.
- Eigentümer.
- Verbundene Tore.
- Maximale Transportkapazität.
- Energiebedarf.
- Aktivierungskosten.
- Cooldown beziehungsweise Verkehrsbegrenzung.
- Zugangsberechtigungen.
- Integrität.
- Verteidigung.
- Technologiestufe.

Sprungtore reduzieren Reisezeiten, erzeugen jedoch strategische Abhängigkeiten.

Implementiere:

- Eigene Sprungtornetzwerke.
- Gemeinsame Nutzung durch Verbündete.
- Zugangsgebühren.
- Handelsrouten über Sprungtore.
- Militärische Nutzung.
- Blockaden.
- Beschädigung und Reparatur.
- Ausweichrouten bei Ausfällen.

Flottennavigation berücksichtigt verfügbare Sprungverbindungen.

Verwende geeignete Graph- und Routingalgorithmen.

Normale FTL-Reisen bleiben weiterhin möglich.

---

## 31. Langfristige Endgame-Technologien

Das Endgame soll über Monate hinweg sinnvolle Ziele bieten.

Mögliche Forschungsziele:

- Hochentwickelte Antimaterieantriebe.
- Raumzeitmanipulation als fiktionale Technologie.
- Intergalaktische Navigation.
- Gigantische Energiespeicher.
- Sternenenergiegewinnung.
- Hochentwickelte künstliche Intelligenz.
- Vollautomatisierte Industriewelten.
- Künstliche Planeten.
- Extrem leistungsfähige Terraforming-Systeme.
- Megastruktur-Engineering.
- Fortgeschrittene planetare Schutzsysteme.
- Großräumige interstellare Versorgungsnetze.

Das Endgame darf nicht lediglich aus ständig größer werdenden Zahlen bestehen.

Neue Technologien sollen neue strategische Möglichkeiten eröffnen.

Erhalte wirtschaftliche, militärische und logistische Herausforderungen.

---

## 32. Benutzeroberfläche und visuelle Identität

Gestalte die Oberfläche als immersive Kommandozentrale eines interstellaren Imperiums.

Visueller Stil:

- Dunkler Weltraumhintergrund.
- Tiefes Schwarz und Nachtblau.
- Dezente Cyan-Akzente.
- Stahlblaue technische Bedienfelder.
- Hochwertige Planetendarstellungen.
- Subtile Sternenfelder.
- Präzise futuristische Typografie.
- Gute Lesbarkeit.
- Zurückhaltende Animationen.
- Professionelle wissenschaftlich-technische Ästhetik.
- Speziesabhängige Farb- und Materialvarianten.

Vermeide:

- Comicgrafik.
- Generische SaaS-Dashboard-Optik.
- Übermäßig grelle Neonfarben.
- Überladene Glaseffekte.
- Beliebige Emojis als zentrale Spielsymbole.
- Riesige ungenutzte Flächen.
- Funktionslose Bedienelemente.
- Störende Daueranimationen.

Priorisiere 1920 × 1080 Pixel und größere Desktop-Monitore.

Unterstütze verschiedene Desktop-Fenstergrößen und skalierbare UI-Elemente.

### Dauerhafte Hauptnavigation

- Übersicht.
- Planeten.
- Ressourcen.
- Gebäude.
- Bevölkerung.
- Forschung.
- Schiffswerft.
- Schiffseditor.
- Flotten.
- Raumstationen.
- Stationseditor.
- Verteidigung.
- Sonnensystem.
- Galaxie.
- Universum.
- Handel.
- Handelsrouten.
- Diplomatie.
- Spionage.
- Expeditionen.
- Megastrukturen.
- Kampfberichte.
- Nachrichten.
- Statistiken.
- Einstellungen.

Noch nicht implementierte Ansichten werden ausgeblendet oder eindeutig als geplant gekennzeichnet.

### Hauptlayout

Oben:

Dauerhaft sichtbare Ressourcenleiste mit aktuellen Beständen, Lagergrenzen, Netto-Produktion und Warnungen.

Links:

Kompakte klassische Hauptnavigation mit eindeutigen Symbolen und Beschriftungen.

Mitte:

Aktive Spielansicht mit hochwertigen Grafiken, interaktiven 3D-Objekten und technischen Informationen.

Rechts:

Optionaler Kontextbereich mit Detailinformationen, Aufträgen und Eigenschaften.

Unten beziehungsweise in einer dauerhaft erreichbaren Seitenleiste:

Eigene Planeten und Raumstationen mit individuellen Miniaturansichten.

### Echtzeitinformationen

Zeige:

- Aktive Bauaufträge.
- Forschungsprojekte.
- Flottenmissionen.
- Stationsupgrades.
- Handelsrouten.
- Produktionsengpässe.
- Angriffe.
- Diplomatische Nachrichten.
- Versorgungskrisen.
- Wichtige Ereignisse.

Verwende flüssige Countdown-Anzeigen.

Gleiche die dargestellte Zeit regelmäßig mit der Serverzeit ab.

Verwende für die erste Version effizientes adaptives API-Polling.

Server-Sent Events oder WebSockets dürfen später ergänzt werden, wenn sie einen tatsächlichen Vorteil bieten und die PHP-Serverarchitektur berücksichtigen.

Vermeide unnötige vollständige Seitenneuladungen.

Implementiere eine persistente Navigation und gezielte Aktualisierung relevanter UI-Komponenten.

### Grafische Performance

Verwende:

- Lazy Loading.
- Level of Detail.
- Textur-Caching.
- Wiederverwendung von Geometrien.
- Instancing.
- Begrenzte Renderauflösung.
- Einstellbare Grafikqualität.
- Pausieren unsichtbarer 3D-Ansichten.
- Statische Fallback-Vorschaubilder.

Das Spiel muss auch auf durchschnittlichen Desktop-Rechnern sinnvoll nutzbar bleiben.

Die Standardsprache ist Deutsch.

Verwende ein Internationalisierungssystem für spätere Übersetzungen.

---

## 33. Sounddesign und Atmosphäre

Implementiere ein optionales Audiosystem.

Unterstütze:

- Atmosphärische Weltraummusik.
- Dezente Navigationssounds.
- Abschluss von Bauprojekten.
- Forschungsabschlüsse.
- Flottenstarts.
- Docking-Vorgänge.
- Diplomatische Nachrichten.
- Alarme.
- Waffenfeuer.
- Explosionen.
- Schildtreffer.
- Raumstationsgeräusche.

Musik und Soundeffekte müssen separat regelbar sein.

Verwende ausschließlich rechtmäßig nutzbare oder selbst generierte Inhalte.

Starte keine laute Audiowiedergabe ohne Benutzerinteraktion.

---

## 34. SQLite-Datenbankmodell

Entwirf ein normalisiertes und erweiterbares Datenmodell.

Verwende Tabellen in konsistenter snake_case-Namenskonvention.

Berücksichtige mindestens:

### Benutzer und Welten

- users
- worlds
- save_games
- game_settings
- empires
- species_definitions
- species_modifiers

### Universum und Planeten

- galaxies
- sectors
- star_systems
- celestial_bodies
- planet_states
- planet_environment_history
- colonies
- population_states
- discovered_objects
- exploration_events

### Wirtschaft und Gebäude

- resource_definitions
- resource_balances
- resource_transactions
- production_recipes
- building_definitions
- building_instances
- build_orders
- production_priorities

### Forschung

- technology_definitions
- technology_requirements
- research_projects
- unlocked_technologies

### Raumschiffe und Flotten

- ship_definitions
- ship_designs
- ship_design_versions
- ship_inventories
- fleets
- fleet_units
- fleet_cargo
- fleet_missions

### Raumstationen

- stations
- station_core_definitions
- station_module_definitions
- station_module_instances
- station_connection_points
- station_connections
- station_designs
- station_design_versions
- station_build_orders
- station_resource_balances
- station_damage_states
- station_docking_assignments

### Militär

- defense_definitions
- defense_installations
- combat_reports
- combat_rounds
- combat_participants
- combat_damage_events
- invasion_events
- debris_fields

### Handel und Diplomatie

- market_orders
- trade_contracts
- trade_routes
- trade_route_runs
- diplomacy_relations
- treaties
- intelligence_reports
- espionage_operations

### Endgame

- megastructure_definitions
- megastructures
- megastructure_build_phases
- jump_gates
- jump_gate_connections
- jump_gate_permissions
- artifacts
- expeditions
- terraforming_projects

### Simulation und Infrastruktur

- scheduled_events
- processed_events
- command_queue
- ai_state
- ai_decision_logs
- simulation_state
- worker_leases
- notifications
- generated_assets
- schema_migrations

Nicht jedes potenziell generierbare Objekt benötigt einen persistenten Datenbankdatensatz.

Trenne statische Inhaltsdefinitionen von veränderlichem Spielzustand.

Verwende geeignete Foreign Keys, zusammengesetzte Indizes und eindeutige Constraints.

Isoliere sämtliche Daten nach Spielwelt.

Verhindere weltübergreifende Referenzen und unzulässige Besitzübertragungen.

Implementiere Schutzregeln für Heimatplaneten.

Implementiere mehrere Spielstände, Export, Import und Wiederherstellung.

Der Verlust des Browser-Caches darf niemals den Spielstand löschen.

---

## 35. API-Architektur

Verwende eine versionierte API.

Beispiel:

/api/v1/

Mögliche Endpunkte:

- GET /api/v1/worlds
- POST /api/v1/worlds
- GET /api/v1/worlds/{id}
- GET /api/v1/planets/{id}
- GET /api/v1/planets/{id}/resources
- GET /api/v1/planets/{id}/buildings
- POST /api/v1/build-orders
- POST /api/v1/research-projects
- GET /api/v1/fleets
- POST /api/v1/fleet-missions
- GET /api/v1/stations
- GET /api/v1/stations/{id}
- GET /api/v1/stations/{id}/modules
- POST /api/v1/stations/{id}/validate-design
- POST /api/v1/stations/{id}/build-orders
- POST /api/v1/station-modules/{id}/upgrade
- POST /api/v1/station-modules/{id}/repair
- GET /api/v1/universe/regions
- GET /api/v1/trade-routes
- POST /api/v1/trade-routes
- GET /api/v1/combat-reports
- GET /api/v1/notifications

Behandle diese Endpunkte als Ausgangspunkt für die API-Spezifikation.

Implementiere:

- JSON-Antworten.
- Eindeutige Fehlercodes.
- Nachvollziehbare Fehlermeldungen.
- Serverseitige Validierung.
- Besitzprüfungen.
- Pagination.
- Versionsinformationen.
- Spielzeitinformationen.
- Idempotenzschlüssel für kritische Aktionen.

API-Anfragen dürfen niemals ungeprüft Spielzustände verändern.

Kritische Aktionen müssen mit der Echtzeitsimulation korrekt synchronisiert werden.

Verarbeite überfällige relevante Ereignisse beziehungsweise aktualisiere den betroffenen Zustand, bevor eine davon abhängige Spieleraktion validiert wird.

---

## 36. Balancing und Spielfortschritt

Zielwerte bei normaler Spielgeschwindigkeit:

- Erste Gebäude: Sekunden bis Minuten.
- Erste Forschung: Minuten.
- Erste zivile Schiffe: innerhalb der ersten Spielstunde.
- Erste Erkundungsmission: innerhalb der ersten Spielstunden.
- Erste zusätzliche Kolonie: innerhalb von ein bis zwei Tagen.
- Erste kleine Raumstation: frühe bis mittlere Spielphase.
- Spezialisierte Raumstationen: mittlere Spielphase.
- Größere Flotten: Tage bis Wochen.
- Schlachtkreuzer: fortgeschrittener Spielverlauf.
- Megawerften: späte Spielphase.
- Megastrukturen: langfristiges Endgame.
- Intergalaktische Expansion: langfristiges Endgame.

Diese Werte sind initiale Balancing-Ziele.

Lege alle Spielwerte zentral und datengetrieben ab.

Konfigurierbar sein müssen:

- Gebäudekosten.
- Bauzeiten.
- Produktionskurven.
- Rohstoffvorkommen.
- Bevölkerungswachstum.
- Forschungskosten.
- Forschungszeiten.
- Schiffskosten.
- Schiffswerte.
- Stationskosten.
- Stationsmodule.
- Kampfformeln.
- Reisegeschwindigkeit.
- Speziesboni.
- KI-Parameter.
- Marktparameter.
- Wiederaufbauschutz des Heimatplaneten.

Implementiere automatisierte Balancing-Simulationen.

Prüfe unterschiedliche Strategien über Zeiträume von beispielsweise 1, 7, 30, 90 und 365 simulierten Spieltagen.

Untersuche:

- Wirtschaftliche Schneeballeffekte.
- Unfaire Speziesvorteile.
- Ressourcenengpässe.
- Unendliche Handelsgewinne.
- Dominante Schiffskombinationen.
- Übermächtige Stationskonfigurationen.
- Zu starke Verteidigung.
- Unverhältnismäßige Bauzeiten.
- Langfristige Ressourceninflation.

Vermeide unnötige Wartezeiten ohne sinnvolle Handlungsmöglichkeiten.

---

## 37. Performance und Skalierbarkeit

Die große Spielwelt darf Server und Browser nicht überlasten.

Implementiere:

- Chunk-basierte Universumsgenerierung.
- Lazy Loading.
- Datenbankindizes.
- Kurze Transaktionen.
- Effiziente SQLite-Abfragen.
- Asset-Caching.
- Virtuelle Listen.
- Instancing für Sternenkarten.
- Level of Detail.
- Analytische Offline-Berechnung.
- Aggregierte KI-Simulation.
- Effiziente Ereigniswarteschlangen.
- Begrenzte aktive Simulation.
- Räumliche Abfragen.
- Wiederverwendung identischer statischer Inhalte.

Lade niemals sämtliche Galaxien, Planeten oder Schiffe gleichzeitig in den Browser.

Vermeide permanente Schreibvorgänge für unveränderte Objekte.

Die praktische Unbegrenztheit des Universums bezieht sich auf den generierbaren Raum, nicht auf die gleichzeitige detaillierte Simulation aller Objekte.

Definiere messbare Performance-Budgets und dokumentiere Lasttestergebnisse mit Hardware, Datenmengen und getesteten Szenarien.

Überwache SQLite-Schreibkonflikte und die Größe der WAL-Datei.

---

## 38. Sicherheit und Multiplayer-Vorbereitung

Obwohl die erste Version ein Singleplayer-Spiel ist, muss sie serverautoritativ aufgebaut sein.

Implementiere:

- Serverseitige Eingabevalidierung.
- Prepared Statements.
- Schutz gegen SQL-Injection.
- Schutz gegen Cross-Site Scripting.
- CSRF-Schutz bei Cookie-basierter Authentifizierung.
- Sichere Session-Cookies.
- Besitzprüfungen.
- Berechtigungsprüfungen.
- Rate Limiting.
- Schutz vor manipulierten Spielanfragen.
- Transaktionale Ressourcenbuchungen.
- Schutz vor doppelter Event-Ausführung.
- Validierte Weltzugehörigkeit aller Objekte.
- Sichere Spielstandimporte.
- Sichere Speicherung optionaler API-Schlüssel.
- Restriktive Dateisystemberechtigungen.
- Zugriffsschutz auf SQLite-Dateien.
- Restriktive Nginx-Konfiguration.
- Validierte Datei-Uploads.

Stelle sicher, dass Datenbankdateien und interne Assets niemals unkontrolliert heruntergeladen werden können.

Bereite spätere Benutzerkonten, mehrere menschliche Spieler, PvP, gemeinsame Märkte und Allianzen vor.

Verwende bereits in der ersten Version eindeutige Benutzer-, Imperiums- und Weltzuordnungen.

Implementiere vollständigen Multiplayer erst nach Fertigstellung einer stabilen Singleplayer-Simulation.

---

## 39. Entwicklungsroadmap

Arbeite iterativ und liefere nach jeder Phase einen überprüfbaren, lauffähigen Zwischenstand.

### Phase 0 – Technische Grundlage

- Projektstruktur.
- Docker Compose.
- Nginx.
- PHP-FPM.
- PHP Worker.
- SQLite.
- Migrationen.
- API-Grundstruktur.
- Entwicklungsumgebung.
- Testumgebung.
- Dokumentation.

### Phase 1 – Spielbares Fundament

- Hauptmenü.
- Neuer Spielstand.
- Speziesauswahl.
- Freie Heimatplanetenwahl.
- Prozedurales Startsystem.
- Hochwertiger Planet Renderer.
- Persistenter Heimatplanet.
- Verbindlicher Heimatplanetenschutz.
- Ressourcenproduktion.
- Energieversorgung.
- Erste Gebäude.
- Bauwarteschlangen.
- Offline-Fortschritt.
- Hauptnavigation.

### Phase 2 – Raumfahrt und Kolonisierung

- Forschung.
- Technologiebaum.
- Schiffswerft.
- Erste Schiffe.
- Flottenmissionen.
- Sonnensystemansicht.
- Galaxiekarte.
- Erkundung.
- Kolonisierung.
- Ressourcenübertragung.

### Phase 3 – Raumstationen

- Erste orbitale Raumstation.
- Stationskern.
- Modulkatalog.
- Modulanschlüsse.
- Interaktiver Three.js-Editor.
- Sichtbare modulare Erweiterungen.
- Energieversorgung.
- Lagerung.
- Andocken.
- Reparaturen.
- Stationsaufwertungen.
- Persistente Stationskonfigurationen.
- Automatisch generierte Stationsvorschaubilder.

### Phase 4 – Wirtschaft und lebendiges Universum

- Bevölkerung.
- Produktionsketten.
- Planetare Spezialisierung.
- Handelsmärkte.
- Automatische Handelsrouten.
- KI-Imperien.
- KI-gesteuerte Raumstationen.
- Diplomatie.

### Phase 5 – Militärische Konflikte

- Erweitertes Schiffssystem.
- Formationen.
- Kampfsimulation.
- Planetare Verteidigung.
- Raumstationsverteidigung.
- Kampfberichte.
- Animierte Schlachten.
- Invasionen.
- Trümmerfelder.
- Spionage.
- Reparaturen beschädigter Stationsmodule.

### Phase 6 – Asymmetrische Spezies und strategische Tiefe

- Sämtliche Speziesmechaniken.
- Individuelle Schiffsdesigns.
- Individuelle Raumstationsdesigns.
- Speziesgebäude.
- Speziesmodule.
- Erweiterte Diplomatie.
- Terraforming.
- Sichtbares Koloniewachstum.
- Expeditionen.
- Weltraumarchäologie.

### Phase 7 – Großprojekte und Endgame

- Megawerften.
- Kapitalschiffe.
- Titanen.
- Megastrukturen.
- Dyson-Schwärme.
- Sprungtore.
- Intergalaktische Expansion.
- Künstliche Welten.
- Endgame-Technologien.

### Phase 8 – Qualität und langfristiger Betrieb

- Performance-Optimierung.
- SQLite-Optimierung.
- Balancing.
- Sounddesign.
- Umfangreiche Tests.
- Fehlerbehebung.
- Backup und Restore.
- Spielstandmigration.
- Sicherheitsprüfung.
- Dokumentation.
- Multiplayer-Vorbereitung.

Die Roadmap beschreibt den langfristigen Entwicklungsumfang.

Implementiere nicht sämtliche Phasen gleichzeitig in oberflächlicher Form.

Jede Phase muss eine funktionierende Erweiterung des bisherigen Spiels darstellen.

---

## 40. Automatisierte Tests

Verwende:

- PHPUnit.
- Geeignete JavaScript-Unit-Tests.
- Playwright für End-to-End-Tests.
- Statische PHP-Analyse.
- Automatisierte Architektur- und Datenbankprüfungen.

Teste mindestens:

- Deterministische Universumsgenerierung.
- Konsistente Planetengenerierung.
- Ressourcenproduktion.
- Lagergrenzen.
- Ressourcenengpässe.
- Offline-Fortschritt.
- Baukosten.
- Bauzeiten.
- Forschungsvoraussetzungen.
- Speziesboni.
- Schiffsproduktion.
- Flottenbewegungen.
- Treibstoffverbrauch.
- Kolonisierung.
- Ressourcenübertragung.
- Handelsrouten.
- Kampfergebnisse.
- Diplomatische Verträge.
- KI-Aktionen.
- Serverneustarts.
- Docker-Neustarts.
- SQLite-Transaktionen.
- Datenbanksperren.
- Gleichzeitige Spielaktionen.
- Verhinderung negativer Bestände.
- Schutz vor doppelten Ereignissen.
- Migrationen.
- Backup und Restore.

### Spezielle Heimatplanetentests

Prüfe:

- Fehlgeschlagene Eroberung.
- Verhinderte Eigentumsübertragung.
- Verhinderte Löschung.
- Verhinderte dauerhafte Blockade.
- Wiederaufbaufähigkeit nach schweren Angriffen.
- Schutz gegen direkte manipulierte API-Anfragen.
- Schutz bei KI-Invasionen.
- Schutz bei Endgame-Waffen.
- Schutz bei Spielstandimporten.

### Spezielle Raumstationstests

Prüfe:

- Errichtung einer Station.
- Kosten und Bauzeiten.
- Installation eines Moduls.
- Modulplatzgrenzen.
- Anschlusskompatibilität.
- Kollisionen.
- Strukturelle Zusammengehörigkeit.
- Energieversorgung.
- Aufwertung eines Moduls.
- Deaktivierung.
- Reparatur.
- Entfernung.
- Speicherung der Modulposition.
- Wiederherstellung nach Neustart.
- Speziesabhängige Module.
- Beschädigung im Kampf.
- Wiederaufbau.
- Aktualisierung der 3D-Darstellung.
- Aktualisierung des Vorschaubilds.
- Schutz vor doppelten Buchungen.

### Vollständiger Gameplay-Test

Erstelle einen automatisierten End-to-End-Test mit folgendem Ablauf:

Ein Spieler startet ein neues Universum, wählt eine Spezies und einen Heimatplaneten, baut eine Mine, produziert Ressourcen, erforscht Raumfahrt, baut einen Scout, erkundet ein System, baut ein Kolonieschiff, besiedelt einen zweiten Planeten und transportiert Ressourcen zwischen beiden Planeten.

Anschließend baut der Spieler eine kleine Raumstation und erweitert diese um ein Solarmodul, einen Andockarm und ein Verteidigungsmodul.

Die Stationsdarstellung muss sich entsprechend verändern.

Der Spielstand wird gespeichert, der Server neu gestartet und die Welt konsistent fortgesetzt.

Erstelle einen weiteren Integrationstest zur langfristigen Simulation mehrerer KI-Imperien.

---

## 41. Dokumentation und Projektgedächtnis

Erstelle mindestens:

- README.md
- CLAUDE.md
- CHANGELOG.md
- docs/GAME_DESIGN.md
- docs/ARCHITECTURE.md
- docs/DOCKER.md
- docs/DATABASE.md
- docs/API.md
- docs/SIMULATION.md
- docs/UNIVERSE_GENERATION.md
- docs/GRAPHICS.md
- docs/SPECIES.md
- docs/ECONOMY.md
- docs/POPULATION.md
- docs/STATION_SYSTEM.md
- docs/STATION_EDITOR.md
- docs/HOMEWORLD_PROTECTION.md
- docs/COMBAT.md
- docs/AI_DESIGN.md
- docs/MEGASTRUCTURES.md
- docs/BALANCING.md
- docs/ROADMAP.md
- docs/IMPLEMENTATION_STATUS.md
- docs/DECISIONS.md
- docs/TESTING.md
- docs/BACKUP_RESTORE.md

CLAUDE.md enthält die dauerhaft gültigen Projektregeln und verweist auf relevante Detaildokumente.

IMPLEMENTATION_STATUS.md unterscheidet:

- Geplant.
- In Entwicklung.
- Implementiert.
- Getestet.
- Fehlerhaft.
- Bewusst zurückgestellt.

Dokumentiere Architekturentscheidungen und deren Gründe.

Halte die Dokumentation mit dem tatsächlichen Code konsistent.

---

## 42. Verbindliche Entwicklungsregeln

Arbeite in überschaubaren, funktionsfähigen Entwicklungsschritten.

Verändere keine funktionierenden Spielsysteme ohne nachvollziehbaren Grund.

Verwende keine unnötigen Abhängigkeiten.

Erfinde keine Bibliotheken oder Schnittstellen.

Verwende die offiziellen Dokumentationen der eingesetzten Technologien.

Führe nach relevanten Änderungen Tests, statische Analyse und Syntaxprüfungen aus.

Behaupte niemals, dass ein Test erfolgreich war, wenn er nicht tatsächlich ausgeführt wurde.

Dokumentiere fehlende Berechtigungen, externe Abhängigkeiten und nicht ausführbare Tests.

Vermeide permanenten Mock-State im produktiven Spielmodus.

Erzeuge keine statischen Fantasiewerte für angeblich funktionierende Ressourcen, Flotten oder Raumstationen.

Sämtliche angezeigten Spielwerte müssen aus dem tatsächlichen Spielzustand stammen.

Trenne Darstellung und Geschäftslogik.

Implementiere Spielinhalte datengetrieben, damit spätere Gebäude, Ressourcen, Schiffe, Spezies und Raumstationsmodule ohne umfassende Änderung der Spiel-Engine ergänzt werden können.

Priorisiere Wartbarkeit, Persistenz, Konsistenz und tatsächliche Spielbarkeit.

---

## 43. Unmittelbarer Entwicklungsauftrag

Beginne jetzt mit der Umsetzung.

Analysiere zunächst den vorhandenen Projektordner.

Falls er leer ist, initialisiere ein neues Projekt.

Falls bereits Dateien vorhanden sind, berücksichtige diese und überschreibe keine relevanten Arbeiten unkontrolliert.

Erstelle zunächst:

1. Die grundlegende PHP-Projektarchitektur.
2. Docker Compose mit Nginx, PHP-FPM und PHP Worker.
3. Die persistente SQLite-Datenbank.
4. Versionierte Datenbankmigrationen.
5. Die zentrale Spiel-Engine.
6. Die persistente Ereignisverarbeitung.
7. Den prozeduralen Universumsgenerator.
8. Den hochwertigen Planet Renderer.
9. Die Hauptoberfläche.
10. Die Spielstandverwaltung.
11. Die Speziesauswahl.
12. Die freie Heimatplanetenwahl.
13. Den verbindlichen Heimatplanetenschutz.
14. Ein vollständiges funktionierendes Ressourcen- und Gebäudesystem.
15. Eine überprüfbare Echtzeit- und Offline-Simulation.

Berücksichtige das modulare Raumstationssystem bereits bei Architektur und Datenmodell.

Die erste vollständige Implementierung des Stationseditors erfolgt in der dafür vorgesehenen Entwicklungsphase.

Behandle spätere Funktionen als verbindliche langfristige Roadmap und nicht als Aufforderung, sämtliche Funktionen gleichzeitig oberflächlich zu programmieren.

Stoppe nicht nach der Erstellung eines Plans oder einer statischen Designstudie.

Implementiere den Code, führe verfügbare Tests aus, behebe auftretende Fehler und dokumentiere den tatsächlichen Entwicklungsstand.

Triff vernünftige, reversible technische Entscheidungen selbstständig.

Dokumentiere Annahmen.

Stelle nur Rückfragen, wenn eine Entscheidung tatsächlich blockierend oder weitreichend ist.

Liefere am Ende jedes Entwicklungsschritts:

- Implementierte Funktionen.
- Relevante geänderte Dateien.
- Architekturentscheidungen.
- Tatsächlich ausgeführte Tests und deren Ergebnisse.
- Bekannte Fehler.
- Bekannte Einschränkungen.
- Docker-Startanleitung.
- Nächste konkrete Entwicklungsaufgaben.

Das langfristige Ziel ist ein eigenständiges, visuell beeindruckendes, wirtschaftlich tiefgründiges und dauerhaft spielbares Weltraum-Strategiespiel.

Das Spiel soll die Atmosphäre klassischer Weltraum-Browsergames mit modernen prozeduralen Grafiken, individuellen Raumstationen, einer lebendigen Galaxie und echter strategischer Tiefe verbinden.

Qualität, Konsistenz, Immersion und funktionierende Spielmechaniken haben Vorrang vor einer möglichst großen Anzahl oberflächlich implementierter Features.