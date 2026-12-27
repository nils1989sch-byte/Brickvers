# UI-Recherche · minimales HUD für Frostwache

Stand Dezember 2026. Ziel: ruhiges, gut lesbares HUD für ein isometrisches Schnee-Spiel, das Spaß macht und nicht überfrachtet.

## „Sick Game UI“
Unter genau diesem Namen ließ sich online keine Sammlung und kein Account eindeutig finden (Websuche, auch mit Instagram/X).
Vermutlich ist ein Social-Media-Account mit gesammelten Spiele-UIs gemeint. Ersatzweise wurden die großen Sammlungen
und Fachartikel ausgewertet. Falls der Nutzer einen Link hat, lässt sich das gezielt nachholen.

## Quellen
- Game UI Database, über 60 000 Screens aus rund 1 500 Spielen: https://www.gameuidatabase.com/
- Interface In Game, nach Genre und Element sortierte UI-Clips: https://interfaceingame.com/
- The Long Dark HUD-Analyse (Game Developer): https://gamedeveloper.com/design/long-dark-survival-game-hud-ui
- Firewatch und Immersion (Game Developer): https://gamedeveloper.com/design/how-firewatch-s-ui-enhances-player-immersion
- The Last of Us, Interface-Making-of (Kotaku): https://kotaku.com/how-we-made-the-last-of-uss-interface-work-so-well-1571841317
- Studie „Toward Minimalist HUDs?“ (Uni Bonn 2026): https://bonndoc.ulb.uni-bonn.de/xmlui/handle/20.500.11811/14207
- Mini Motorways, Komplexität und Minimalismus: https://gamedeveloper.com/audio/-i-mini-motorways-i-and-the-delicate-art-of-marrying-complexity-and-minimalism
- Idle-Fade-Muster (z. B. Dynamic RPG HUD, QuietHUD): https://modrinth.com/project/dynamic-rpg-hud
- Journey als HUD-loses Beispiel (Orientierung über Umgebung): https://dergipark.org.tr/tr/download/article-file/4426274

## Muster, die wir übernehmen
1. **Zustand statt Dauer-Anzeige.** Die Bonner Studie beschreibt den Trend nicht als „HUD weg“, sondern als
   zustandsabhängige Information. Elemente erscheinen, wenn sie gebraucht werden (Kampf, Schaden, Fahrt).
2. **Ruhe-Ausblendung mit Verzögerung.** Idle-Fade-Systeme halten das HUD kurz nach dem Geschehen und blenden dann
   weich auf eine Rest-Deckkraft ab; bei Gefahr sofort zurück. → Klasse `calm` auf `#hud`.
3. **Keine Zahlen, wo eine Tendenz reicht** (The Long Dark): Balken zeigen hoch/niedrig. Bei uns eine feine Linie
   für Gesundheit plus eine rote Randvignette, die mit dem Schaden zunimmt.
4. **Weiß mit dunkler Kontur auf Schnee** (The Long Dark): ein-/zweifarbige Elemente bleiben auf hellem Schnee und
   dunkler Nacht lesbar. Akzentfarben sparsam, **Rot nur für Gefahr** (Schaden, Horde).
5. **Kontextuelle Prompts** (Firewatch): kleine Text-Marker erscheinen nur an interaktiven Stellen
   (Tür, Fahrzeug). Kein Dauerhinweis.
6. **So wenig wie möglich auf dem Schirm** (The Last of Us: „wo wir mit nichts davonkommen, zeigen wir nichts“).
   Waffen-, Munitions- und Rucksack-Anzeigen entfallen ganz.
7. **Größe zeigt Wichtigkeit** (The Long Dark): Ortsname größer als Region/Uhrzeit, Tempo groß, Einheit klein.
8. **Klare Symbolsprache statt Rahmen** (Mini Motorways): flache Formen, dünne Linien, eine Schrift, viel Luft.
   Keine Kästen um jede Information.
9. **Warnungen als Ereignis, nicht als Dauerzustand.** Die Horden-Warnung erscheint als kurzes, ruhig pulsierendes
   Banner mit roten Haarlinien, respektiert `prefers-reduced-motion`.
10. **Menüs als Fortsetzung des HUD.** Pause und Karte ohne schwere Karte/Box: gedämpfter, unscharfer Hintergrund,
    eine Spalte, Haarlinien, ein klarer Primär-Button.

## Eigene Umsetzung (Kurzform)
- Schrift: Barlow Condensed (vorhanden) für alles Spielbezogene, tabellarische Ziffern.
- Farben: Schneeweiß `#F3F7FA`, Tinte `#0A121C` (Schatten/Unterlage), Frost `#A9D8EA`, Glut `#FFB65C` (Ziel, Lampe,
  Prompt – wie die warmen Straßenlaternen), Signalrot `#FF4B3E` (nur Gefahr).
- Leitmotiv: die feine „Frostlinie“ – Haarlinie mit kleiner Raute, verwendet beim Ortsnamen, im Pausenmenü und
  (rot) bei der Horden-Warnung.
