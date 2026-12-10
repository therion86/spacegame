# Prozedurale Universumsgenerierung

## Grundsätze

- **Deterministisch:** Gleicher Seed + gleiche `generator_version` → identisches Universum. Jeder Wert wird aus einem eigenen Zufallsstrom erzeugt, dessen Startwert aus `sha256("seed|v<version>|<koordinate>|<zweck>")` stammt (`Universe\Rng`, xoshiro128**). Dadurch ist jedes Objekt unabhängig von der Erzeugungsreihenfolge.
- **Lazy:** Nichts wird vorab gespeichert. Galaxien, Sektoren, Systeme und Himmelskörper werden bei Bedarf berechnet. In `celestial_bodies` landen nur entdeckte, besiedelte oder veränderte Körper.
- **Versioniert:** `config/balance/universe.php` → `generator_version` (aktuell 1) wird je Welt gespeichert.

## Maßstab (Version 1)

| Ebene | Anzahl |
|---|---|
| Galaxien | 16 (Typen: Spirale, Balkenspirale, elliptisch, irregulär) |
| Sektoren je Galaxie | 64 × 64 = 4096 (1 Sektor ≈ 40 Lichtjahre) |
| Systeme je Sektor | 0–20, abhängig von der Dichtekarte der Galaxie |
| Systeme je Galaxie | ca. 6 500–14 000 |
| Planeten je System | 0–12, dazu Monde und Asteroidengürtel |
| gesamt | ≈ 130 000 Systeme, > 2 Mio. Himmelskörper je Spielstand |

## Koordinaten

`G-001/SEC-0042/SYS-0003/P-03/M-01` – Galaxie (1-basiert), Sektor (0-basiert, `y * 64 + x`), System, Planet, Mond. `Universe\Coordinate` parst und validiert streng.

## Galaxien und Sektoren

- Typ und Parameter (Armanzahl, Windung, Balkenlänge, Kernradius, Exzentrizität, irreguläre Klumpen) aus dem Galaxie-Zufallsstrom.
- `sectorDensity()` bildet die Form ab (Kern, Spiralarme mit Rauschen, Balken, elliptisches Profil) → `systemCount()` je Sektor.

## Sterne

Klassen O, B, A, F, G, K, M, Weißer Zwerg, Neutronenstern, Schwarzes Loch mit gewichteter Häufigkeit (`star_classes`). Temperatur, Leuchtkraft (logarithmisch interpoliert, korreliert), Masse, Strahlung, Farbe (Schwarzkörper-Näherung). 12 % Doppelsterne, Nebel, 4 % Anomalien.

## Planeten (`Planets\PlanetGenerator`)

- Bahnen: erster Abstand relativ zur habitablen Zone (`√L` AE), danach Faktor 1,38–1,95; Frostlinie `2,7·√L`.
- Typ aus Abstand, Frostlinie und Zufall: erdähnlich, Ozean, Wüste, Eis, Vulkan, toxisch, Kristall, Ödland, Supererde, Zwergplanet, Gasriese, Eisriese, Asteroidengürtel.
- Physik: Gleichgewichtstemperatur `T = 278·L^¼/√a·(1−Albedo)^¼` plus Treibhausaufschlag aus Atmosphärendichte; Radius, Masse, Dichte, Schwerkraft; Atmosphärenzusammensetzung; Wasseranteil; geologische Aktivität; Strahlung; Tageslänge, Achsneigung, Umlaufzeit, Sonneneinstrahlung.
- Spielwerte: Gebäudefelder (aus Radius/Typ), Rohstoffvorkommen je Ressource (Faktor 0–2), Monde, Ringe, `colonizable`.
- Darstellung (`visual`): Farbpaletten je Typ, Meeresspiegel, Kontinentmaßstab, Gebirge, Polkappen, Wolkenbedeckung, Atmosphärenfarbe/-stärke, Lava, Bänder/Stürme bei Gasriesen, Krater, Rauschversatz. Diese Werte steuern die Shader (siehe `GRAPHICS.md`).

## Bewohnbarkeit (`Species\Habitability`)

`score = Typpräferenz der Spezies − Temperaturabzug (1,2/K außerhalb des Bereichs, max. 60) − Schwerkraftabzug (45/g, max. 60) − Strahlung × 35 (synthetische Spezies × 10)`, begrenzt auf 0–100, mit Begründungen. Heimatwelt: Bewohnbarkeit ≥ 55, mindestens 100 Felder, besiedelbar, unbesetzt.

## Nebel des Krieges

Während der Einrichtung (`worlds.status = setup`) ist das ganze Universum vermessen (freie Wahl). Nach der Gründung sieht das Imperium Körper nur in Systemen aus `discovered_objects` (Heimatsystem + vier Nachbarsysteme); andere Systeme zeigen Stern und Position, aber keine Körper.

## Leistung

Gemessen lokal (PHP 8.2, ohne OPcache): Galaxie-Dichtekarte (4096 Sektoren) und ein vollständiges System jeweils im Millisekundenbereich; die Unit-Tests erzeugen mehrere tausend Körper in < 0,3 s. Ergebnisse werden pro Anfrage zwischengespeichert (`memo`).

## Tests

`tests/Unit/UniverseTest.php`: Determinismus des RNG, Wertebereiche, Koordinaten-Roundtrip und -Validierung, gleiches Universum bei gleichem Seed, Maßstab, Konsistenz der Planeten-DNA (Koordinaten, Bahnreihenfolge, Monde, keine besiedelbaren Gasriesen, `body()` = Systemeintrag).
