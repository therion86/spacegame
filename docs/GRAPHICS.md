# Grafik

## Technik

- Three.js r170 (`public/js/vendor/three.module.min.js`, lokal, über Importmap), WebGL 2.
- Eigene GLSL-Shader in `public/js/render/shaders.js`; Szenenaufbau in `public/js/render/planet.js`.
- Karten: Canvas 2D (`render/maps.js`), Sonnensystem: SVG mit gerenderten Vorschaubildern (`ui/systemView.js`).
- Sternenhintergrund: Canvas 2D (`render/starfield.js`).

## Planetenrenderer

Alle Planeten werden zur Laufzeit aus ihrer DNA gerendert – keine Bilddateien.

| Schicht | Umsetzung |
|---|---|
| Oberfläche | `PLANET_FRAG`: 3D-Simplex-Rauschen, fBm und „ridged“ Rauschen für Kontinente und Gebirge; Höhenfarben (Tiefsee → Flachwasser → Tiefland → Mittelland → Hochland → Gipfel); Polkappen nach Breite und Höhe; Bump-Mapping über Oberflächengradienten (`dFdx/dFdy`); Ozean-Glanzlicht; Krater für Ödland/Zwergplaneten; Lava mit Eigenleuchten für Vulkanwelten |
| Gasriesen | Breitenbänder mit Turbulenz, optionaler Sturm (Position/Größe aus DNA) |
| Besiedlung | Bis zu 8 Siedlungsorte je Planet (`render/settlements.js`, siehe unten). Städte wachsen mit dem Entwicklungswert um ihre Gründungsorte; ab Stufe 4,5 breitet sich Bebauung über das Land aus. Tagseite: Beton mit Straßenraster, Felder im Umland (nur bei 235–330 K), Verkehrswege zwischen den Städten |
| Nachtseite | Stadtlichter nur auf bebauter Fläche, mit Straßennetz und großräumig schwankender Dichte; Lichtfarbe von Natriumorange (junge Kolonien) zu weißem LED-Licht (Megastädte) |
| Orbit | Satelliten ab Stufe 3 (bis 140 Punkte auf bis zu 4 Bahnebenen), Orbitalring mit Positionslichtern ab Stufe 7 |
| Wolken | eigene Kugel (r = 1,012), Bedeckung und Maßstab aus DNA, langsamere/schnellere Rotation als die Oberfläche |
| Atmosphäre | Rückseiten-Hülle mit additivem Glühen zum Rand hin, Dämmerungsfärbung; Intensität im Alpha-Kanal (damit der transparente Canvas nicht schwarz übermalt wird) |
| Ringe | Ringgeometrie mit Bändern, Transparenz und Planetenschatten |

`PlanetView` passt den Kameraabstand automatisch an Containergröße und Seitenverhältnis an (Planet inkl. Ringe füllt den Anteil `fill`), Mausrad zoomt relativ dazu, Ziehen dreht. Rendering pausiert, wenn die Ansicht unsichtbar ist (IntersectionObserver, `document.hidden`).

### Entwicklung und Siedlungsorte

Der Server liefert je Kolonie `development.value`: einen stetigen Wert von 1,0 (Außenposten) bis 8,0 (Ökumenopolis), Stufe plus Fortschritt zur nächsten Schwelle (`Domain\Colony\Development`). Der Renderer bildet ihn auf `uDev = (value − 1) / 7` ab, jeder Gebäudeausbau verändert den Planeten also sichtbar ein wenig.

Damit Städte nie im Meer stehen, rechnet `settlements.js` das Landrauschen des Shaders (3D-Simplex + fBm) in JavaScript exakt nach. Die Konstante `n_` wird dabei wie auf der GPU als float32 verwendet, sonst entstehen in doppelter Genauigkeit falsche Gradienten. Aus 700 deterministischen Stichproben (Seed der DNA) werden Landpunkte mit Sicherheitsabstand zur Küste gewählt. Bevorzugt sind Küstennähe und gemäßigte Breiten, Polkappen sind ausgeschlossen. Die beste Stelle wird Hauptstadt; weitere Städte folgen mit Mindestabstand und steigender Gründungsschwelle. Gasriesen, Gürtel und reine Wasserwelten haben keine Siedlungen.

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

Playwright rendert im Container mit SwiftShader (Software-WebGL): Hauptmenü-Planet, Heimatweltvorschau, Übersicht, Sonnensystem. Die Entwicklungsstufen 1–8 (Erdähnlich, Ozean-, Wüsten-, Ödlandwelt) wurden zusätzlich mit einem eigenen Playwright-Skript gerendert und visuell geprüft. Dieses Skript ist nicht Teil der Testsuite. Screenshots in `tests/EndToEnd/screenshots/`. Mit Hardware-GPU wurde nicht getestet.

## Bekannte Grenzen

- Sonnensystemansicht bei 12 Planeten und schmalem Fenster: Ringplaneten und Beschriftungen können sich überlappen.
- Software-Rendering (ohne GPU) erzeugt Vorschaubilder spürbar langsamer.
- Keine Normal-/Texture-Maps, keine echte Volumenstreuung; die Atmosphäre ist eine Näherung.
