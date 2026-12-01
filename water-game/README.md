# Tropfenweg

Physik-Puzzle im Browser: Zeichne Linien, damit das Wasser aus dem Hahn in die Gläser fließt.

- **Wasserphysik:** 2D-Partikelflüssigkeit (Clavet et al. 2005, Double-Density-Relaxation + XSPH-Viskosität), `fluid.js`
- **Rendering:** Three.js / WebGL. Partikel werden als weiche Splats in ein Half-Float-Rendertarget geschrieben und
  dann als Metaball-Oberfläche mit Refraktion, Glanzlicht und Schaum gerendert (`main.js`)
- **Level:** `levels.js` (Wände, Gläser, Abflüsse, Mühlräder)

Starten: `python3 -m http.server` im Ordner `water-game/` und `http://localhost:8000` öffnen.
