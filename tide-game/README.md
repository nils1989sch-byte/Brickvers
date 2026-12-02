# Gezeitenburg

Gemütliches 3D-Strand-Sandbox-Spiel in Three.js: Sandburgen bauen und zusehen, wie Wellen und Flut sie abtragen.
Inspiriert vom Genre (Strand-Sandbox mit Wasser- und Sandphysik), mit eigenem Namen, eigener Optik und eigenem Code.

## Physik (`sim.js`, Höhenfeld 160 × 160)
- **Wasser:** Flachwasser-Simulation ("Virtual Pipes", Mei et al. 2007). Der Meeresrand schwingt mit Gezeiten und Wellenpulsen,
  daraus entstehen echte Wellen, die den Strand hinauflaufen und wieder zurückfließen.
- **Sand:** Schüttwinkel abhängig von der Feuchtigkeit. Nasser Sand hält fast senkrechte Wände, trockener Sand rutscht ab.
- **Durchnässung:** Sand mit Wasserkontakt saugt sich voll, das breitet sich langsam ins Bauwerk aus und lässt es zusammensacken.
- **Erosion:** Fließendes Wasser nimmt Sand auf, transportiert ihn und lagert ihn wieder ab.

## Bauen (`build.js`)
- **Mauern zeichnen:** Eine gezogene Linie wird zu einer geschwungenen Mauer mit Zinnen, die dem Gelände folgt.
  Sie rastet an Türmen und Mauerenden ein, freie Enden bekommen Pfeiler. Drei Höhen.
- **Tore und Fenster:** echte Öffnungen mit Bogen, durch Tore fließt das Wasser.
- **Türme:** Rundturm und Bergfried, per Klick Stockwerk für Stockwerk höher (bis 6), mit Fenstern, Türen und Dach.
- **Baustatik:** Teile halten ihre Form, bis das Wasser sie durchnässt; ein tiefer Graben direkt daneben unterspült sie.
  Mauern zerfallen abschnittsweise. Rückgängig mit dem Knopf oder Strg+Z.

- **Mehr Bauteile:** Dach als Spitze oder Kuppel, Treppen an Mauern, Bogenbrücken über Gräben (das Wasser fließt darunter durch).
- **Flut:** Das Wasser steigt über den ganzen Strand, alles zerfällt, und beim Ablaufen bleibt ein glatter, frischer Strand zurück.

## Muscheln (`shells.js`)
Die Brandung spült Muscheln und Seesterne an. Antippen sammelt sie ein, mit dem Deko-Werkzeug schmückst du deine Burg.

## Spiel (`main.js`)
- Diorama-Look: schwebender Block mit Sandschichten an den Seiten und Meer im Querschnitt
- Werkzeuge in drei Gruppen: Bauen, Gelände, Deko
- "Flut kommen lassen": Der Wasserstand steigt, die Wellen werden größer. Welche Fahnen bleiben stehen?
- 8 vergrabene Muscheln zum Ausgraben
- Nasser Sand wird dunkel, Schaum an der Brandung, Lichtbrechung im flachen Wasser, Schatten

## Assets (`assets/`)
- `starfish.gltf.json`, `shell.gltf.json`, `stone.gltf.json` (glTF mit eingebetteten Daten): aus den gelieferten Meshy-Modellen optimiert (von je ca. 25 MB und 600 000+ Dreiecken
  auf ca. 0,2 MB und 4 000 bis 7 000 Dreiecke, Texturen 512 px)
- `sand_detail.jpg`, `sand_normal.jpg`: aus „Dense Sand“ von Poly Haven (CC0), als Detail- und Normal-Map

Starten: `python3 -m http.server` in `tide-game/` und `http://localhost:8000` öffnen.
