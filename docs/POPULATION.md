# Bevölkerung (Phase 4)

**Status:** geplant. Spezifikation: `writing-block.md` Abschnitt 14.

## Heute vorhanden

- Nahrung wird produziert (Kolonieverwaltung, Hydroponikfarm) und gelagert; es gibt noch keinen Verbrauch durch Bevölkerung.
- Die sichtbare Entwicklungsstufe einer Kolonie (1–8) ergibt sich aus der Summe der Gebäudestufen (`Domain\Colony\Development`, Schwellen in `config/balance/balance.php`) und steuert Besiedlung, Stadtlichter und Orbitalinfrastruktur im Renderer.
- Speziesmodifikatoren `population_growth` und `food_need` sind gespeichert.

## Geplantes Modell

- Bevölkerung je Kolonie mit Wachstum (logistisch, begrenzt durch Wohnraum und Bewohnbarkeit), Nahrungs- und Wasserbedarf, Zufriedenheit und Arbeitskräften.
- Gebäude benötigen Arbeitskräfte; Unterbesetzung senkt den Laufgrad wie heute Energiemangel.
- Mangel (Nahrung, Wohnraum) senkt Wachstum und Zufriedenheit, nie aber die Mindestproduktion des Heimatplaneten.
- Analytische Fortschreibung: Bevölkerung wird ein weiterer Zustand im `Settlement`-Segment; Wachstumsgrenzen erzeugen zusätzliche Segmentgrenzen.
- Entwicklungsstufe ab Phase 4 aus Bevölkerung **und** Infrastruktur.
- Datenmodell: Spalten bzw. Tabelle `colony_population` per neuer Migration.
