# Grafik

## Technik

- Three.js r170 (`public/js/vendor/three.module.min.js`, lokal, über Importmap), WebGL 2.
- Eigene GLSL-Shader in `public/js/render/shaders.js`; Szenenaufbau in `public/js/render/planet.js`.
- Karten: Canvas 2D (`render/maps.js`), Sonnensystem: SVG mit gerenderten Vorschaubildern (`ui/systemView.js`).
- Sternenhintergrund: Canvas 2D (`render/starfield.js`).
- Raumstationen: prozedurale Module je `visual.shape` mit Standardmaterialien, Licht und Speziesgestaltung in `render/station.js`; Vorschaubilder je `config_hash` (siehe `STATION_EDITOR.md`).

## Planetenrenderer

Alle Planeten werden zur Laufzeit aus ihrer DNA gerendert – keine Bilddateien.

| Schicht | Umsetzung |
|---|---|
| Oberfläche | `PLANET_FRAG`: 3D-Simplex-Rauschen, fBm und „ridged“ Rauschen für Kontinente und Gebirge; Höhenfarben (Tiefsee → Flachwasser → Tiefland → Mittelland → Hochland → Gipfel); Polkappen nach Breite und Höhe; Bump-Mapping über Oberflächengradienten (`dFdx/dFdy`); Ozean-Glanzlicht; Krater für Ödland/Zwergplaneten; Lava mit Eigenleuchten für Vulkanwelten |
| Gasriesen | Breitenbänder mit Turbulenz, optionaler Sturm (Position/Größe aus DNA) |
| Besiedlung | Bis zu 8 Siedlungsorte je Planet (`render/settlements.js`, siehe unten). Städte wachsen mit dem Entwicklungswert um ihre Gründungsorte; ab Stufe 4,5 breitet sich Bebauung über das Land aus. Tagseite: Beton mit Straßenraster, Felder im Umland (nur bei 235–330 K), Verkehrswege zwischen den Städten |
| Nachtseite | Stadtlichter nur auf bebauter Fläche, mit Straßennetz und großräumig schwankender Dichte; Lichtfarbe von Natriumorange (junge Kolonien) zu weißem LED-Licht (Megastädte) |
| Orbit | Satelliten nach Forschung: 7 je Stufe Satellitentechnik (bis 140 bei Stufe 20, auf bis zu 4 Bahnebenen, für alle Völker); Orbitalring mit Positionslichtern ab Entwicklungsstufe 7. Ohne Satellitentechnik bleibt der Orbit leer. |
| Nachtverkehr | Nur realistischer Stil (Terraner): Auf den Autobahnen fließen Lichter, Scheinwerfer (weiß) auf der einen, Rücklichter (rot) auf der anderen Seite in Gegenrichtung. Die Fahrtrichtung folgt der Tangente der Rauschnulllinie (Gradient per finiten Differenzen, nur auf Autobahnpixeln), die Seite dem Vorzeichen des Rauschens. Dichte und Tempo wachsen mit der Entwicklung. Reine Shaderrechnung ohne Prozessorlast. |
| Flugverkehr | Nur realistischer Stil (Terraner), nicht unter Kuppeln: Flugzeuge auf Großkreisbahnen zwischen den gegründeten Städten (Hauptstadt als Drehkreuz, bei nur einer Stadt Ziele im Umland). Anzahl = Stufe Flugkontrolle × 4 × (1 + 0,5 × weitere Städte), höchstens 64. Tagsüber weiße Kondensstreifen, nachts Positionslicht mit rot blinkendem Antikollisionslicht und schwacher warmer Lichtspur. Punktgröße skaliert mit der Pixeldichte; in Vorschaubildern nicht enthalten. |
| Wolken | eigene Kugel (r = 1,012), Bedeckung und Maßstab aus DNA, langsamere/schnellere Rotation als die Oberfläche |
| Atmosphäre | Rückseiten-Hülle mit additivem Glühen zum Rand hin, Dämmerungsfärbung; Intensität im Alpha-Kanal (damit der transparente Canvas nicht schwarz übermalt wird) |
| Ringe | Ringgeometrie mit Bändern, Transparenz und Planetenschatten |

`PlanetView` passt den Kameraabstand automatisch an Containergröße und Seitenverhältnis an (Planet inkl. Ringe füllt den Anteil `fill`), Mausrad zoomt relativ dazu (am Anschlag wechselt es ins Kolonieviertel), Ziehen dreht. Rendering pausiert, wenn die Ansicht unsichtbar ist (IntersectionObserver, `document.hidden`).

### Entwicklung und Siedlungsorte

Der Server liefert je Kolonie `development.value`: einen stetigen Wert von 1,0 (Außenposten) bis 8,0 (Ökumenopolis), Stufe plus Fortschritt zur nächsten Schwelle (`Domain\Colony\Development`). Der Renderer bildet ihn auf `uDev = (value − 1) / 7` ab, jeder Gebäudeausbau verändert den Planeten also sichtbar ein wenig.

Damit Städte nie im Meer stehen, rechnet `settlements.js` das Landrauschen des Shaders (3D-Simplex + fBm) in JavaScript exakt nach. Die Konstante `n_` wird dabei wie auf der GPU als float32 verwendet, sonst entstehen in doppelter Genauigkeit falsche Gradienten. Aus 700 deterministischen Stichproben (Seed der DNA) werden Landpunkte mit Sicherheitsabstand zur Küste gewählt. Bevorzugt sind Küstennähe und gemäßigte Breiten, Polkappen sind ausgeschlossen. Die beste Stelle wird Hauptstadt; weitere Städte folgen mit Mindestabstand und steigender Gründungsschwelle. Gasriesen und Gürtel haben keine Siedlungen.

### Lebensräume: Besiedlung passt sich der Umwelt an

`habitatFor(dna)` leitet aus derselben Stichprobe ein Umweltprofil ab; der Shader erhält es als `uMarine`, `uDomes`, `uArid`, `uIceWorld`, die Art jeder Siedlung als `uSettleKind[i]` (0 = Land, 1 = See).

| Umwelt | Erkennung | Darstellung |
|---|---|---|
| Wasserreich | Landanteil < 35 % → `marine` steigt bis 1 (reine Wasserwelt) | Ein Teil der Städte (bei Wasserwelten alle) entsteht als **Seestadt** im Flachwasser: runde Schwimmplattformen um zufällige Ankerpunkte (Zellmuster), zur Stadtmitte hin größer, bis sie verschmelzen; heller Rand, Dachgärten, Kanäle dazwischen. **Brücken und Dämme** (zwei geschwungene Rauschnetze) verbinden die Plattformen, sobald die Seestadt zusammenwächst; nachts Lichterketten. Ab Wert ≈ 3,8 auf allen Welten **Landgewinnung** im Flachwasser vor besiedelten Küsten; auf Wasserwelten in späten Stufen einzelne schwimmende Arkologie-Inseln auch auf offener See. Die Hauptstadt liegt immer an Land, sofern es Land gibt. |
| Lebensfeindlich | Ödland, Zwerg, Giftwelt, Vulkanwelt, Atmosphäre < 0,1 oder Temperatur < 190 K / > 370 K | **Kuppelstädte**: einzelne Glaskuppeln mit hellem Rand statt offener Bebauung, keine Felder. |
| Trocken | Wüste oder > 315 K bei über 70 % Land | **Solarparks** in Reihen statt Felder im Umland. |
| Eiswelt | Typ Eis oder < 230 K | Eisflächen sind bebaubar, Städte entstehen auch in hohen Breiten. |

Die Höhe für die Bebaubarkeit wird über einem Normalniveau gemessen (`max(Meeresspiegel, −0,45)`); sonst galten Welten ohne Meer (Meeresspiegel −1) fast vollständig als Gipfel und blieben dunkel.

Die Bevölkerung selbst (Zahl, Wachstum, Wohnraum) folgt in Phase 4; die Optik richtet sich bis dahin nach dem Entwicklungswert. Gasriesen bleiben unbesiedelt, solange sie nicht kolonisierbar sind.

### Siedlungsstil je Volk

Jede Spezies kann in `config/species/species.php` einen `settlement_style` festlegen; der Renderer erhält ihn als `opts.style` (Shader-Uniform `uStyle`). Ohne Angabe gilt der Standardstil. Die Siedlungsorte, Lebensräume und Kuppelwelten sind in beiden Stilen gleich; der Stil ändert nur das Aussehen offener Städte.

| Stil | Spezies | Tagseite | Nachtseite |
|---|---|---|---|
| Standard | alle außer Terranern | Beton mit Blockmuster, sichtbare Straßen, Felder in zwei Tönen | gleichmäßige Lichtflächen mit Straßenraster |
| `realistic` | Terraner | gedämpftes Grau-Beige mit grünen Vororten, nur die Innenstädte fallen auf; Flickenteppich aus Feldern (Grün, Oliv, Ocker) im Tiefland | helle, leicht weißere Innenstädte mit fraktalem Abfall; verstreute Klein- und Dörfer (`towns()`: je Zelle höchstens ein Ort, dichter an Küsten und im Tiefland); Autobahnen als Lichterketten; Natriumgelb, das mit der Entwicklung weißer wird |

Auf lebensfeindlichen Welten bauen auch Terraner Kuppelstädte. Die Spezies eines fremden Planeten kommt aus `owner.species_id` der Systemantwort.

### Hochhäuser

In Innenstädten (Stadtkerne an Land) und in dichten Plattformmitten stehen ab Entwicklungswert ≈ 2 Hochhäuser (`towers()`, Zellmuster, Dichte wächst mit der Entwicklung). Sichtbar sind sie so, wie man sie aus dem Orbit sieht:
- **Tag:** helle Glasdächer mit Schatten, die von der Sonne weg fallen. Die Schattenlänge folgt dem Sonnenstand (Kotangens der Sonnenhöhe, begrenzt) und wird zur Tag-Nacht-Grenze hin länger. Die Sonnenrichtung kommt als `vSunObj` (transponierte Modellrotation · `uSun`) aus dem Vertex-Shader.
- **Nacht:** Fensterlicht und rot blinkende Flugwarnlichter auf den höchsten Türmen (`uTime`).

Diese gemalten Städte, Hochhäuser und Lichter zeigt der Shader nur noch mit `uPaint` = 1, also in Vorschaubildern und im Hauptmenü. In der Planetenansicht stehen Städte und Gebäude als überhöhte 3D-Modelle (nächste Abschnitte, D-033, D-036). Kuppelwelten haben keine Hochhäuser.

### Landschaft und Städte

Bewohnte Planeten bekommen in der Planetenansicht (`opts.colony.architecture`) ein Geländemodell, das die glatte Kugel ersetzt. `uPaint` = 0 schaltet dann die gemalten Städte ab; der Shader zeigt nur noch befestigten Grund und Felder.

| Modul | Aufgabe |
|---|---|
| `render/colonyTerrain.js` | Reine Geometrie: Geländegitter (`buildTerrain`), gegründete Städte (`townsOf`), Trassen der Landstraßen (`townLinks`), Bewuchs (`plantNature`) |
| `render/colonyCity.js` | Reine Geometrie: Stadtplan (`planCity`) mit Häusern, Straßen, Plattformen, Sonderbauten und Verkehrswegen |
| `render/colonyTransit.js` | Reine Geometrie: Querprofile der Verkehrssysteme (`addTransit`), Systemwahl nach Stufe (`transitStyle`) |
| `render/colonyLand.js` | Three.js: Gelände mit dem Planeten-Shader (`RELIEF`), instanzierte Modelle, Straßennetz, Stadtverkehr, Stadtlichter, Schatten; `setSites()` plant die Stadt neu, wenn sich bebaute Plätze ändern |
| `render/colonyKit.js` | `houseModel()` und `civicModel()` je Volk, `localStyle()` (Anpassung an den Planeten), `boatModel()`, `natureModel()` in den Farben des Planeten |

- **Höhen:** dieselbe Rauschfunktion wie im Shader, damit Küsten passen, dazu Bergkämme und bei Ödland Krater. Höchstens 6,2 % des Radius. Unter Kolonieviertel und Städten ist das Gelände eben, Wasser bleibt flach.
- **Natur je Planetentyp** (`floraFor`): Laub- und Nadelwald (nach Temperatur), Kakteen, Eiszacken, Basalt und Schlote, Pilze, Kristalle, Geröll. Wald wächst in Gruppen und endet an der Baumgrenze.
- **Wohnstädte:** Häuserblöcke im Straßenraster um jede gegründete Siedlung, Zahl und Höhe nach `development.value`. In der Hauptstadt entstehen Wohnviertel rund um jedes Werk; frei bleiben nur bebaute Plätze. Lebensfeindliche Welten haben Kuppeln (`habitat`).
- **Straßen:** um jeden bewohnten Block, an Werksplätzen und Steilhängen unterbrochen. Landstraßen folgen dem kürzesten Netz zwischen Landstädten, wenn die Strecke überwiegend über Land führt; das Gelände ist entlang der Trasse abgeflacht, über Wasser tragen Brücken die Fahrbahn.
- **Auf dem Wasser:** Plattformen im Wabenraster (Wohnen, Garten, Hafen, Windkraft) mit Ringstraße und Brücken zu Nachbarn, Ufer und Werksplätzen. Seestädte bestehen nur daraus, Küstenstädte wachsen damit aufs Meer. Auf Lava entfallen Häfen, Boote und Algenfarmen.
- **Umgebung:** `amenityFor()` wählt Parks, Solarfelder, Gewächshäuser oder Luftfilter. `localStyle()` legt Schnee auf Dächer kalter Welten und färbt Wände trockener Welten nach dem Gestein.
- **Wegenetz:** Jede Stadt bildet ein zusammenhängendes Netz. `planCity` legt zuerst die Landstraßen fest, dann Häuser, Straßen und Plattformen, und verbindet danach jede noch getrennte Gruppe (Straßen, Plattformen, Werksplätze, Landstraße) auf dem kürzesten Weg mit der nächsten (Dijkstra über das Straßenraster, über Wasser als Brücke). Stummel ohne Anlieger werden zurückgebaut; Enden reichen bis auf Werksplatz, Plattformrand oder Landstraße, sonst bekommen sie einen Wendeplatz. `tests/js/roads-*.test.mjs` prüft das unabhängig vom Planer auf neun Welten in drei Stufen, dazu dass jeder Fahrzeugpunkt auf einer Fahrbahn und über dem Gelände liegt.
- **Verkehrssysteme** (`render/colonyTransit.js`): sechs Querprofile auf demselben Wegenetz: `road` (Asphalt, Bordstein, Laternen), `rampart` (Dammweg zwischen Mauern mit Glutschlitzen), `current` (Leuchtspur ohne Belag), `conduit` (Magnetschiene auf zwei Trägern), `rail` (Schotter, Schwellen, Gleise, Züge aus Lok und zwei Wagen), `arc` (schwebende Kristallplatten). Vor `transit_from` nutzt ein Volk `road` und Wagen in seinen Farben (`transitStyle`); die Stufe folgt aus dem Entwicklungswert (`stageOf`). Fahrzeuge schweben je System unterschiedlich hoch (`hoverOf`).
- **Stadtlichter:** ein additiver Lichthof (`THREE.Points`) je Laterne (alle 0,0085 Radien), je bewohntem Haus (drei von vier), je Plattform und Werk. Sichtbar nur auf der Nachtseite, aus der Ferne mindestens 2 px groß, damit die Städte aus dem Orbit leuchten; aus der Nähe mit hellem Kern. Laternen der Straße leuchten in Fensterfarbe, andere Systeme in der Lichtfarbe des Volkes.
- **Werksstraßen** zwischen den bebauten Plätzen plant ebenfalls `planCity` (Brücken, Pfeiler, Rampe auf Plattformhöhe); das Kolonieviertel zeichnet keine eigenen Straßen mehr, seine Bodenfahrzeuge bleiben auf dem Werksgelände.
- **Stadtverkehr:** Fahrten durch das Netz (zufällige Wege über Kreuzungen, 0,08–0,22 Radien lang, höchstens 360), Punkte auf der Fahrbahnmitte; Landstraßen, Plattformrundfahrten und Boote behalten eigene Wege. Wege mit je 64 Stützpunkten in einer Textur, Bewegung im Vertex-Shader. Anzahl nach Straßenlänge und Entwicklung, höchstens 120 / 420 / 800 Fahrzeuge je Qualitätsstufe.
- **Nahansicht:** `PlanetView.towns`, `setTown(i)` (Flug auf dem Großkreis), `townAt()` (Stadt unter dem Mauszeiger), `panBy()` (rechte Maustaste oder Umschalt + Ziehen).
- **Aufwand je Qualität:** `low` / `medium` / `high` mit 29 000 / 80 000 / 136 000 Geländepunkten; das zuletzt berechnete Gelände bleibt im Speicher.

### Kolonieviertel: Gebäude, Baustellen, Verkehr

Rund um die Hauptstadt der eigenen Kolonie steht jedes Gebäude als 3D-Modell. Eingaben sind ausschließlich Spielwerte: `levels` der Kolonie, laufende Bauaufträge und `architecture` der Spezies. Der Maßstab ist bewusst überhöht (ein Bauplatz hat 2,6 % des Planetenradius).

| Modul | Aufgabe |
|---|---|
| `render/colonyKit.js` | Reine Geometrie ohne Three.js: sechs Bauformen, 17 Gebäudetypen, Gerüst, Kran, Fahrzeuge, Verkehrsmenge je Stufe |
| `render/colonyLayout.js` | Bebauungsplan: fester Platz je Gebäudetyp, Wasserlage, Straßennetz |
| `render/colonyDistrict.js` | Three.js: ein Mesh für die Bebauung, eines für Schatten, ein instanziertes für den Verkehr, Punkte für Rauch |

- **Bauformen:** Jedes Volk liefert dieselben sechs Teile (Baukörper, Halle, Behälter, Kuppel, Mast, Schornstein) in seiner Form. Die Gebäudetypen setzen sich daraus zusammen. Ein neuer Gebäudetyp braucht deshalb nur einen Eintrag in `TYPE`, ein neues Volk nur eine Bauform in `FORM` (und in `Species\Architecture::FORMS`).
- **Stufen:** `main()` zeichnet das Hauptgebäude, das mit jeder Stufe höher wird, teils mit Zusatzbauten ab bestimmten Stufen. `part()` ergänzt je Stufe genau einen Anbau auf drei Ringen (40 Plätze). `tests/js/colony.test.mjs` prüft für alle Völker, Gebäude und Stufen, dass Flächen hinzukommen und die Höhe nie sinkt.
- **Bauplätze:** Sechseckraster um die Hauptstadt. Der Platz hängt nur von Planet-DNA und Reihenfolge der Gebäudedefinitionen ab; neue Gebäudetypen gehören deshalb ans Ende der Konfiguration. Plätze im Wasser stehen auf Plattformen.
- **Verkehr je Stufe:** drei Bodenfahrzeuge (eines auf der Straße, zwei auf dem Gelände), jede zweite Stufe eine Drohne zwischen zwei Gebäuden, jede fünfte ein Orbitalshuttle. Bewegt wird alles im Vertex-Shader. Das Bodenfahrzeug einer einzelnen Kolonie ohne Straße fährt auf dem Gelände.
- **Licht:** Sonnenstand wie beim Planeten; nachts leuchten Fenster (1,9-fach), Laternen und Lichtbänder (2,2-fach). Schatten werden entlang der Sonnenrichtung auf den Boden gelegt und mit dem Minimum gemischt, damit Überlappungen nicht dunkler werden (entfällt bei Qualität `low`).
- **Aktualisierung:** `PlanetView.setColony(levels, construction)` baut das Viertel nur bei geänderten Werten neu; gestiegene Stufen wachsen in 1,8 s aus dem Boden.
- **Nahansicht:** `PlanetView.setFocus(true)` fährt die Kamera auf einem Bogen zum Viertel; Ziehen dreht und neigt, das Mausrad zoomt. `pick()` liefert das Gebäude unter dem Mauszeiger.
- **Gebäudekarten:** `buildingImage()` rendert dasselbe Modell als Bild (nur im Arbeitsspeicher zwischengespeichert).
- **Fremde Planeten** zeigen Gelände und Wohnstädte, aber kein Viertel: Ihre Ausbaustufen sind dem Client nicht bekannt (Nebel des Krieges). Vorschaubilder lassen es ebenfalls weg.

### Tag und Nacht

- Die Sonnenrichtung dreht mit dem Blickwinkel (`uSun = SUN_DIR · pivot`): Ziehen ändert die Ansicht, nicht die Tageszeit.
- Einstellung **Planetenrotation**: `real` (Standard) koppelt die Rotation an die Weltzeit. Ein Planetentag dauert `rotation_hours / Spielgeschwindigkeit` echte Stunden, die Phase ist je Planet fest (Seed). `fast` ist die beschleunigte Schaudarstellung; das Hauptmenü nutzt sie immer.
- Die Übersicht zeigt die **Ortszeit der Hauptstadt** samt Tag, Dämmerung oder Nacht. Berechnet wird sie aus dem Stundenwinkel zwischen den Projektionen von Sonne und Hauptstadt auf die Äquatorebene der geneigten Rotationsachse: Ortszeit = 12 h + φ / 2π · 24 h.

## Vorschaubilder

`planetThumbnail()` rendert mit **einer** gemeinsam genutzten WebGL-Instanz statische Bilder (Data-URL) und speichert sie im Speicher und in `localStorage` (`aet.thumb.<version>.…`, Entwicklungswert auf 0,1 gerundet im Schlüssel). Bewohnte Planeten werden seitlich beleuchtet und so gedreht, dass die Hauptstadt knapp hinter der Abendgrenze liegt. Die Sonnensystemansicht erzeugt sie schrittweise im Leerlauf (`whenIdle`), je Körper nur einmal. Bei Shader-Änderungen `THUMB_VERSION` erhöhen.

## Qualitätsstufen

Einstellungen → Grafik: `low` / `medium` / `high` steuern Kugelsegmente, Rauschoktaven und Pixelverhältnis. Gespeichert in `localStorage`.

## Optionale KI-Bildgenerierung

Vorbereitet, nicht umgesetzt: Tabelle `generated_assets`, Umgebungsvariablen in `.env.example`. Schlüssel bleiben ausschließlich serverseitig.

## Geprüft

Playwright rendert im Container mit SwiftShader (Software-WebGL): Hauptmenü-Planet, Heimatweltvorschau, Übersicht, Sonnensystem. Die Entwicklungsstufen 1–8 (Erdähnlich, Ozean-, Wüsten-, Ödlandwelt) und die Lebensräume (Landgewinnung, Inselwelt, Wasserwelt, Kuppeln, Solarparks, Eiswelt) wurden zusätzlich mit einem eigenen Playwright-Skript gerendert und visuell geprüft. Dieses Skript ist nicht Teil der Testsuite. Screenshots in `tests/EndToEnd/screenshots/`. Mit Hardware-GPU wurde nicht getestet.

## Bekannte Grenzen

- Sonnensystemansicht bei 12 Planeten und schmalem Fenster: Ringplaneten und Beschriftungen können sich überlappen.
- Software-Rendering (ohne GPU) erzeugt Vorschaubilder spürbar langsamer.
- Im Kolonieviertel fahren Fahrzeuge auf dem Gelände feste Kreise und können durch Anbauten fahren; zwischen den Plattformen laufen die Straßen gerade über Wasser und Küste.
- Wächst die Entwicklungsstufe, während die Übersicht offen ist, erscheinen neue Häuser erst beim nächsten Öffnen der Ansicht.
- Überhöhte Berge sind aus dem Orbit am Planetenrand als Zacken zu sehen.
- Flugzeuge sind Lichtpunkte und Linien, keine Modelle; nachts sind sie auch bei größter Zoomstufe nur wenige Pixel groß.
- Die Autobahnen sind Rauschlinien ohne echtes Straßennetz. Der Nachtverkehr fließt deshalb nur näherungsweise in Straßenrichtung und kann in engen Kurven flimmern.
- Der realistische Stil arbeitet mit Rauschen auf Planetenmaßstab; in starker Vergrößerung bleiben einzelne Orte unscharfe Lichtpunkte.
- Keine Normal-/Texture-Maps, keine echte Volumenstreuung; die Atmosphäre ist eine Näherung.
