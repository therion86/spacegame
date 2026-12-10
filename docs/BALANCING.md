# Balancing

Alle Zahlen sind **erste Hypothesen** (Version 1 von `config/balance/balance.php`) und noch nicht durch Spieltests über Wochen bestätigt.

## Ziele für Phase 1

- Erste Ausbauten in Sekunden bis Minuten, damit der Einstieg sofort spürbar ist; Stufen 10+ im Stundenbereich, später Tage.
- Kein Energiedefizit beim Start; Energie wird nach 2–4 Minenausbauten zum ersten Engpass und erzwingt Kraftwerksausbau.
- Lagergrenzen werden nach einigen Stunden Abwesenheit relevant (Anreiz für Lagerhaus/Tanklager, aber keine Strafe für kurze Pausen).
- Heimatplanet bleibt immer produktionsfähig (Grundversorgung der Verwaltung + Mindestinfrastruktur).

## Kernkurven

| Größe | Formel | Parameter |
|---|---|---|
| Produktion | `Basis × L × 1,10^(L−1)` | `production_growth = 1.10` |
| Kosten | `Basis × f^(L−1)` | `cost_factor` je Gebäude (1,5–1,9) |
| Bauzeit | `Basis × t^(L−1) / (1 + 0,1 (HQ−1)) / Speed` | `time_factor` je Gebäude, `hq_speedup_per_level = 0.10` |
| Lager | `Basis × 1,6^L` | `storage_base`, `storage_factor = 1.6` |
| Modifikatoren | Summe aller Boni je Schlüssel, begrenzt auf −90 % … +300 % | `modifier_sum_min/max` |

Da Kosten mit ≥ 1,5^L, Produktion nur mit ≈ 1,1^L·L wachsen, steigt die Amortisationszeit je Stufe – Ausbau in die Breite (weitere Gebäudearten, später Kolonien) wird attraktiver als reine Höhe.

## Referenzwerte (gemessen)

Erdähnliche Startwelt, Terraner, Geschwindigkeit 1 (aus API-Test bzw. E2E):

- Nettoproduktion zu Beginn: Metall ≈ +47…+67/h, Kristalle ≈ +25…+41/h, Wasser ≈ +60…+70/h, Nahrung +15/h (abhängig von Vorkommen und Einstrahlung).
- Energie: ≈ 33–40 erzeugt / 28 benötigt.
- Metallmine Stufe 2: 90 Metall + 23 Kristalle, ≈ 44 s Bauzeit.

## Spielgeschwindigkeit

1x (Echtzeit), 2x, 5x, 10x, 100x. Skaliert Produktion und Bauzeiten gleichermaßen.

## Offene Punkte

- Langzeitkurven (Stufe 20+) und Nahrungsbedarf hängen von Bevölkerung (Phase 4) ab.
- Speziesmodifikatoren für Kampf, Spionage, Handel greifen erst mit den jeweiligen Systemen.
- Werte werden nach Einführung von Forschung (Phase 2) neu kalibriert; Änderungen erhöhen `balance.version` und werden im CHANGELOG dokumentiert.
