# Sonnenhain

Ein kleines First-Person-Fantasy-RPG im Browser, mit Three.js (r160) und WebGL2.
Pixeliger, malerischer Look: goldene Wiesen voller Gras, das sich im Wind wiegt, Fingerhut-Felder,
Lichtstrahlen durch die Wolken, ein Holzdorf am Bach und dunstige Berge am Horizont.
Ein eigenes Spiel in diesem Stil, mit eigenem Namen, eigener Welt und eigenem Code.

Starten: `index.html` über einen beliebigen Webserver öffnen (ES-Module), z. B. `npx http-server sonnenhain`.

## Steuerung
- **WASD** laufen, **Maus** umsehen, **Shift** rennen, **Leertaste** springen
- **Linksklick / 1** Dornenblitz, **2** Rankengriff, **3** Waldsegen, **4** Sonnenstoß
- **Tab / Rechtsklick** Ziel wechseln, **E** sprechen und Kräuter sammeln, **G** Lichtstrahlen an/aus, **M** Ton
- Touch: links ziehen zum Laufen, rechts wischen zum Umsehen, Gegner antippen, Zauberleiste antippen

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
- **Welt (`world.js`):** prozedurales Höhenfeld mit Wegen, Bach, Dorfplateau, Felsen, Bäumen und einem
  Bergring mit Luftperspektive.
- **Dorf (`village.js`):** Langhäuser mit gehörnten Firsten, Palisade, Tor mit Bannern und Fackeln, Brücke,
  Brunnen, Marktstand, Laternen.
- **Kreaturen (`creatures.js`):** Bären, Keiler und der Elite-Keiler „Graufell“ aus Voxel-Blöcken, mit
  Laufanimation und KI (Umherstreifen, Aggro, Angriff, Leine, Respawn). Dazu Dorfbewohner.
- **Spiel (`main.js`):** Zauber, Projektile, Zielauswahl, Quests, EP und Stufen, Minimap, Namensschilder,
  Kampftext. Der Spielstand wird lokal gespeichert.
- **Audio (`audio.js`):** Wind, Vogelgezwitscher und Effekte, alles mit der WebAudio-API erzeugt.
