# Gezeitenburg

Gemütliches 3D-Strand-Sandbox-Spiel in Three.js: Sandburgen bauen und zusehen, wie Wellen und Flut sie abtragen.
Inspiriert vom Genre (Strand-Sandbox mit Wasser- und Sandphysik), mit eigenem Namen, eigener Optik und eigenem Code.

## Physik (`sim.js`, Höhenfeld 160 × 160)
- **Wasser:** Flachwasser-Simulation ("Virtual Pipes", Mei et al. 2007). Der Meeresrand schwingt mit Gezeiten und Wellenpulsen,
  daraus entstehen echte Wellen, die den Strand hinauflaufen und wieder zurückfließen.
- **Sand:** Schüttwinkel abhängig von der Feuchtigkeit. Nasser Sand hält fast senkrechte Wände, trockener Sand rutscht ab.
- **Durchnässung:** Sand mit Wasserkontakt saugt sich voll, das breitet sich langsam ins Bauwerk aus und lässt es zusammensacken.
- **Erosion:** Fließendes Wasser nimmt Sand auf, transportiert ihn und lagert ihn wieder ab.

## Bauteile (`pieces.js`)
Eimerturm, Spitzturm, Bergfried und Mauerstücke sind echte 3D-Formen (wie aus Sandförmchen gedrückt).
Zusätzlich schreibt jedes Teil seine Silhouette ins Höhenfeld, damit das Wasser um die Burg herumfließt.
Solange ein Teil intakt ist, hält es seine Form. Durchnässt es das Wasser zu lange, zerfällt es mit rieselnden
Körnern zu losem Sand, und ab dann übernimmt die Sandphysik. Was auf einem Teil steht, stürzt mit ein.

## Spiel (`main.js`)
- Diorama-Look: schwebender Block mit Sandschichten an den Seiten und Meer im Querschnitt
- Werkzeuge: Eimerturm, Spitzturm, Bergfried, Mauer, Graben, Häufeln, Glätten, Wasser, Fahne
- "Flut kommen lassen": Der Wasserstand steigt, die Wellen werden größer. Welche Fahnen bleiben stehen?
- 8 vergrabene Muscheln zum Ausgraben
- Nasser Sand wird dunkel, Schaum an der Brandung, Lichtbrechung im flachen Wasser, Schatten

Starten: `python3 -m http.server` in `tide-game/` und `http://localhost:8000` öffnen.
