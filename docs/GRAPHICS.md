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
| Nachtseite | Stadtlichter abhängig von der Entwicklungsstufe der Kolonie (`cityIntensity`) |
| Wolken | eigene Kugel (r = 1,012), Bedeckung und Maßstab aus DNA, langsamere/schnellere Rotation als die Oberfläche |
| Atmosphäre | Rückseiten-Hülle mit additivem Glühen zum Rand hin, Dämmerungsfärbung; Intensität im Alpha-Kanal (damit der transparente Canvas nicht schwarz übermalt wird) |
| Ringe | Ringgeometrie mit Bändern, Transparenz und Planetenschatten |

`PlanetView` passt den Kameraabstand automatisch an Containergröße und Seitenverhältnis an (Planet inkl. Ringe füllt den Anteil `fill`), Mausrad zoomt relativ dazu, Ziehen dreht. Rendering pausiert, wenn die Ansicht unsichtbar ist (IntersectionObserver, `document.hidden`).

## Vorschaubilder

`planetThumbnail()` rendert mit **einer** gemeinsam genutzten WebGL-Instanz statische Bilder (Data-URL) und speichert sie im Speicher und in `localStorage` (`aet.thumb.<version>.…`). Die Sonnensystemansicht erzeugt sie schrittweise im Leerlauf (`whenIdle`), je Körper nur einmal. Bei Shader-Änderungen `THUMB_VERSION` erhöhen.

## Qualitätsstufen

Einstellungen → Grafik: `low` / `medium` / `high` steuern Kugelsegmente, Rauschoktaven und Pixelverhältnis. Gespeichert in `localStorage`.

## Optionale KI-Bildgenerierung

Vorbereitet, nicht umgesetzt: Tabelle `generated_assets`, Umgebungsvariablen in `.env.example`. Schlüssel bleiben ausschließlich serverseitig.

## Geprüft

Playwright rendert im Container mit SwiftShader (Software-WebGL): Hauptmenü-Planet, Heimatweltvorschau, Übersicht, Sonnensystem. Screenshots in `tests/EndToEnd/screenshots/`. Mit Hardware-GPU wurde nicht getestet.

## Bekannte Grenzen

- Sonnensystemansicht bei 12 Planeten und schmalem Fenster: Ringplaneten und Beschriftungen können sich überlappen.
- Software-Rendering (ohne GPU) erzeugt Vorschaubilder spürbar langsamer.
- Keine Normal-/Texture-Maps, keine echte Volumenstreuung; die Atmosphäre ist eine Näherung.
