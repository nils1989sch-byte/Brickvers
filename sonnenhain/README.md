# Sonnenhain

Ein kleines First-Person-Sci-Fi-RPG im Browser, mit Three.js (r160) und WebGL2.
Einsame, weite Landschaften eines fremden Planeten: goldene Felder, Wälder, Wüsten und Tundra, darin
gigantische futuristische Türme am Horizont. Dazu ein Außenposten am Bach,
ein Sturmgewehr, Lichtstrahlen durch die Wolken und dunstige Berge.
Ein eigenes Spiel in diesem Stil, mit eigenem Namen, eigener Welt und eigenem Code.

Starten: `index.html` über einen beliebigen Webserver öffnen (ES-Module), z. B. `npx http-server sonnenhain`.

## Steuerung
- **WASD** laufen, **Maus** umsehen, **Shift** rennen, **Leertaste** springen
- **Linksklick** schießen, **Rechtsklick halten** zielen, **R** nachladen
- **Q halten** Hologramm-Schnellmenü: Maus zum Feld bewegen, loslassen wählt (Zeitlupe, Rechtsklick bricht ab)
- **1 / Mausrad** nächste Waffe, **2** Stasisfeld, **3** Nanoheilung, **4** Impulswelle
- **V** Iso-Ansicht: Maus zielt, **Y/X** dreht die Kamera, **Mausrad** zoomt
- **L** Lampe, **B** nächstes Wetter, **N** Karte, **Tab** Ziel, **E** sprechen und sammeln, **G** Lichtstrahlen, **M** Ton
- Touch: links ziehen zum Laufen, rechts wischen zum Umsehen, Knöpfe für Feuer, Visier, Sprung, Menü und Ziel

## Unendliche Welt: Architektur

Eine glatte Mesh-Landschaft ohne Voxel, die in alle Richtungen endlos weitergeht. Alles ist eine reine
Funktion von `(seed, x, z)`: Dieselben Koordinaten ergeben immer dieselbe Höhe, dasselbe Biom und dieselben
Objekte, egal in welchem Thread und in welcher Reihenfolge die Chunks entstehen.

| Modul | Aufgabe |
|---|---|
| `js/gen/simplex.js` | Seeded 2D-Simplex-Noise, fBm, Ridged-Multifractal, Hash, Spline |
| `js/gen/biomes.js` | Biomtabelle (Ährenfeld, Tannwald, Glutsande, Dürrsteppe, Frostheide, Graufelsgebirge) und weiche Gewichtung im Klimaraum |
| `js/gen/terrain.js` | `TerrainGenerator`: Kontinent-Spline, Relief je Biom, Gebirge (Ridged-Noise mit Potenzkurve), Dorfplateau, Fluss, Wege, Oberflächenfarben |
| `js/gen/scatter.js` | Objektverteilung pro 4-m-Zelle nach Biom, Höhe und Hangneigung |
| `js/gen/jobs.js`, `worker.js` | Chunk- und Feldaufträge, laufen in Web Workern (oder notfalls zeitgeteilt im Hauptthread) |
| `js/engine/workerPool.js` | Prioritäts-Warteschlange über mehrere Module-Worker, abbrechbare Aufträge |
| `js/engine/chunks.js` | `ChunkManager`: Streaming, LOD-Ringe, Fernebene, Laden/Entladen |
| `js/engine/groundField.js` | Mitwanderndes 256-m-Bodenfeld (1 m) für GPU-Gras, Blumen und Minimap |
| `js/engine/scatterRender.js` | Instanzierte Bäume, Felsen und Kakteen mit Wind-Shader und Kollidern |
| `js/engine/sky.js` | Himmel mit Tag und Nacht: Sonne, Mond, Sterne, Raymarching-Wolken, Umgebungslicht |
| `js/engine/weather.js` | Wetter: Nebel, Regen, Sturm, Gewitter mit Blitzen; automatischer Wechsel |
| `js/engine/trigrid.js` | Dreiecksgitter für begehbare Gebäude: Boden, Wände, Treffer |
| `js/gen/sites.js` | Standorte der Megastrukturen: höchstens eine pro 1,5-km-Zelle, aus dem Seed |
| `js/engine/megastructures.js` | Lädt die Türme aus `assets/structures/` (Horizon, Corona, Orbit, Monolith), verteilt sie, leitet Kollision aus dem Mesh ab |
| `js/weapons.js` | Waffendaten (KITE K-17, HERON S-4, MERLIN P-9) und eingebaute Modelle |
| `js/wheel.js`, `js/topdown.js` | Hologramm-Schnellmenü; Iso-Ansicht mit Spielfigur |
| `js/gun.js` | Waffenverhalten: Feuerarten, Magazine, Treffer, Leuchtspur, Mündungsfeuer, Hülsen |
| `js/engine/water.js` | Wassersystem: Gerstner-Wellen fürs Meer, fließender Fluss, Lichtbrechung, Absorption, Kaustiken |

**Determinismus und Seed.** Ein globaler Seed (`world.js`, `SEED`) initialisiert acht unabhängige
Simplex-Permutationen: Kontinent, Temperatur, Feuchtigkeit, Gebirgsmaske, Relief, Grate, Detail, Domain-Warp.
Objekte nutzen einen Integer-Hash aus Seed und Zellkoordinate.

**Chunks und Streaming.** Nah-Chunks sind 64 m groß und liegen in Ringen um den Spieler: 1 m Vertexabstand
bis Ring 1, 2 m bis Ring 3, 4 m bis Ring 6, also rund 400 m Radius. Dahinter liegt eine Fernebene aus 512-m-Chunks
mit 16 m Abstand bis etwa 2,3 km; sie wird im Nahbereich per Shader verworfen. Jeder Chunk berechnet seine Höhen
mit einer Randreihe Überstand, deshalb sind Höhen und Normalen an Chunkgrenzen bitgenau gleich (getestet:
Abweichung 0). Zwischen unterschiedlichen LOD-Stufen verdeckt eine Schürze (Skirt) die Risse. Ein alter Chunk
bleibt sichtbar, bis seine neue Detailstufe fertig ist. Nicht mehr benötigte Aufträge werden abgebrochen.

**Terrain.** Die Kontinentalität (fBm mit großer Wellenlänge) läuft durch einen Spline: Meer, Küste, Ebene,
Hochland. Jedes Biom bringt eigenes Relief mit (Amplitude, Maßstab, Schärfe; in der Wüste Dünen). Gebirge
entstehen aus Ridged-Noise mit Potenzkurve: flache Täler, steile Grate. Dazu kommen Schnee über einer
klimaabhängigen Schneegrenze, Fels an steilen Hängen und Strand an der Küste.

**Biome.** Temperatur und Feuchtigkeit sind zwei eigene Noise-Karten mit Domain-Warp. Jedes Biom hat einen Punkt
im Klimaraum; die Gewichte fallen gaußförmig ab und werden normiert. Höhenparameter, Bodenfarben, Grasdichte,
Grasfarbe und Objektdichten werden mit diesen Gewichten gemischt, deshalb gibt es keine harten Grenzen.
Um den Startpunkt herum wird das Klima zum goldenen Ährenfeld gezogen.

**Vegetation und Objekte.** Pro 4-m-Zelle gibt es höchstens einen Kandidaten. Sein Typ hängt von den
gemischten Biomdichten ab. Danach wird gefiltert: keine Bäume an Steilhängen, unter Wasser, auf Wegen,
im Fluss oder im Dorf, und Schneegipfel tragen nur Felsen.

## Grafik
- **Himmel:** Ein Tag dauert 20 Minuten, die Nacht läuft doppelt so schnell. Die Wolken werden als Schicht
  zwischen 900 und 1750 m durchlaufen; dasselbe Wolkenfeld wirft die Schatten am Boden und spiegelt sich im Wasser.
- **Wetter:** Jede Wetterlage ist ein Satz Zahlen (Bewölkung, Nebel, Wind, Regen, Dunkelheit), der weich überblendet
  wird. Himmel, Licht, Gras, Bäume, Wasser und Ton lesen sie. Nasse Flächen glänzen, auf Wegen stehen Pfützen,
  Donner kommt je nach Entfernung verzögert. Im Orbit bleibt es trocken. Bei reduzierter Bewegung blitzt es sanft.
- **Tilt-Shift:** Unschärfe-Pass, der ober- und unterhalb der Schärfezone zunimmt (nur Iso-Ansicht, abschaltbar).
- **Volumetrisches Licht:** Raymarching von der Kamera durch die Schattenkarte der Sonne, mit
  Henyey-Greenstein-Phase und Jitter. Dazu Screen-Space-God-Rays vom Himmel und Bloom.
- **Weiche Schatten:** PCF-Soft-Shadowmap, die dem Spieler texelgenau folgt; dazu ziehende Wolkenschatten.
- **Wasser:** eigener Render-Pass nach der Szene. Das Meer ist ein feines Gitter um die Kamera mit fünf
  Gerstner-Wellen (echte Verschiebung und Normalen), dahinter eine flache Ebene. Der Fluss besteht aus
  Streifen pro Chunk mit Fließrichtung und Flow-Mapping. Beide lesen Farbe und Tiefe der Szene dahinter:
  Lichtbrechung, Absorption nach Wassertiefe (Rot verschwindet zuerst), Kaustiken am Grund,
  Fresnel-Spiegelung des Himmels, Sonnenglitzern, Ufer- und Wellenkamm-Schaum.
- **Megastrukturen:** Standorte deterministisch aus dem Seed; das Terrain wird unter ihnen geebnet,
  Bäume halten Abstand. Die vier Modelle werden je einmal geladen, pro Material zusammengefasst
  und dreifach vergrößert aufgestellt. Orbit steht im Maßstab 1:1 (205 m), weil seine Innenräume begehbar sind. Der Himmel spiegelt sich in den Hüllen.
  Von jedem Turm steht einer in Sichtweite des Startpunkts.
- **Dynamische Shader:** Wind in Gras, Blumen und Bäumen, Wellen und Fresnel-Spiegelung im Wasser,
  Uferschaum, Schneeglitzern, Felsschichten an Steilhängen.

## Eigene Waffe
`assets/weapon.glb` (aktuell: KITE K-17) ersetzt das eingebaute Gewehr. Größe und Laufrichtung erkennt der
Lader selbst, sofern Teile sprechend heißen (`Emitter`/`Barrel`/`Muzzle` vorne, `Stock` hinten). An `Grip` und
`Forebody` setzt er Handschuhe. Das erste bläulich leuchtende Material (oder eines namens `Cell`) pulsiert leicht. Beim Zielen
rückt das Glas eines Teils namens `Optic`/`Scope`/`Sight` auf die Blickachse.

## Technik
- **Pixel-Look (`post.js`):** Die Szene wird in niedriger Auflösung in ein HalfFloat-Rendertarget gezeichnet
  und per `image-rendering: pixelated` hochskaliert. Danach kommen ACES-Tonemapping, ein warmes Grading,
  eine Vignette und Ordered Dithering.
- **God Rays:** Screen-Space-Radial-Blur. Die Maske kommt aus dem Tiefenpuffer (Himmel) und der Helligkeit
  der Wolken nahe der Sonne.
- **Gras und Blumen (`vegetation.js`):** ~190 000 Halme als InstancedBufferGeometry. Die Instanzen liegen auf
  einem Gitter, das um die Kamera herumwickelt, daher steht jeder Halm fest in der Welt. Höhe, Grasdichte,
  Blumen und Wege liest der Shader aus einer HalfFloat-Datentextur. Wind, Abstoßung durch Spieler und Tiere,
  Gegenlicht-Schimmer und Schatten laufen über die Lambert-Materialien (`onBeforeCompile`).
  Die Blumen sind Pixel-Sprites aus einem prozedural gezeichneten Atlas (Fingerhut, Butterblume, Kornblume …).
- **Welt (`world.js`):** Fassade für die Spiellogik: Höhenabfragen, Wasser, Zonen, Kollisionen.
- **Dorf (`village.js`):** Langhäuser mit gehörnten Firsten, Palisade, Tor mit Bannern und Fackeln, Brücke,
  Brunnen, Marktstand, Laternen.
- **Kreaturen (`creatures.js`):** Bären, Keiler und der Elite-Keiler „Graufell“ aus Voxel-Blöcken, mit
  Laufanimation und KI (Umherstreifen, Aggro, Angriff, Leine, Respawn). Dazu Dorfbewohner.
- **Spiel (`main.js`):** Zauber, Projektile, Zielauswahl, Quests, EP und Stufen, Minimap, Namensschilder,
  Kampftext. Der Spielstand wird lokal gespeichert.
- **Audio (`audio.js`):** Wind, Vogelgezwitscher und Effekte, alles mit der WebAudio-API erzeugt.
