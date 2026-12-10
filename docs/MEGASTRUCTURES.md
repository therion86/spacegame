# Megastrukturen und Endgame (Phase 7)

**Status:** geplant. Spezifikation: `writing-block.md` Abschnitte 27–31.

## Umfang

Dyson-Schwärme und -Sphären, Ringwelten/künstliche Welten, Sprungtore und interstellare Verkehrsnetze, Megawerften, Kapitalschiffe und Titanen, intergalaktische Expansion, Endgame-Technologien.

## Leitlinien

- Megastrukturen sind mehrstufige Großprojekte mit eigenem Fortschritt (Bauabschnitte als Ereignisse), hohen Unterhalts- und Energieanforderungen und sichtbarer Veränderung im System (Renderer-Erweiterungen am Stern bzw. im Orbit).
- Sie werden an Systemkoordinaten gebunden; das Universum bleibt aus dem Seed reproduzierbar, Veränderungen werden als Zustand gespeichert (`celestial_bodies`, `planet_environment_history`).
- Superwaffen dürfen den Heimatplanetenschutz nicht umgehen: Zerstörung/Übernahme über `ColonyOwnershipService` mit Grund `superweapon` (wird abgelehnt), Schaden nur über `applyInfrastructureDamage()`.
- Antimaterie (exotische Lagerklasse) ist als Ressource bereits definiert (Phase 7).
