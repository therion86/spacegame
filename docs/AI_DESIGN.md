# KI-Zivilisationen (Phase 4)

**Status:** geplant. Die gewählte KI-Schwierigkeit (`worlds.ai_difficulty`: leicht/normal/schwer/brutal) wird bereits gespeichert. Spezifikation: `writing-block.md` Abschnitt 25.

## Leitlinien

- KI-Imperien sind normale Einträge in `empires` (`is_ai = 1`, `ai_personality`) und nutzen **dieselben Dienste und Regeln** wie der Spieler – keine Sonderwege, keine Ressourcen aus dem Nichts (Schwierigkeit wirkt über Entscheidungsqualität und klar dokumentierte Boni).
- Entscheidungen werden im Worker als geplante Ereignisse (`ai.think`) in größeren Intervallen getroffen, nicht pro Tick; Ausführung über die regulären Anwendungsdienste (Bau, Forschung, Flotten, Diplomatie).
- Persönlichkeiten aus Spezies und Zufall: expansiv, militärisch, händlerisch, wissenschaftlich, isolationistisch.
- Utility-basiertes Planen: Bewertung von Ausbau-, Expansions-, Handels- und Militäroptionen anhand von Bedarf (Engpässe aus `ProductionModel`), Bedrohung und Zielen.
- KI-Heimatplaneten unterliegen demselben Schutz wie der des Spielers.

## Platzierung

KI-Imperien werden bei Weltgründung in anderen Galaxien bzw. entfernten Sektoren mit derselben Eignungsregel platziert wie der Spieler (`UniverseService::homeworldEligible`).
