# Frostwache · Übergabe an Claude Code

Sprich mit dem Nutzer auf Deutsch. Aktueller Stand ist Pinebrook v11. Lies für Start, Build und Tests zuerst README.md. Technik.md beschreibt Rendering und Referenzen, Liesmich.txt die Spielersteuerung.

## Gestaltungsziele des Nutzers

- Eigenständiges Survival-Spiel im verschneiten Maine mit amerikanischer Vorstadt, offenen Feldern, Farmen, Fluss und Küste. Eine größere Stadt ist ein späterer Wunsch.
- Ausschließlich feste isometrische Perspektive mit Tilt-Shift. Die Kamera blickt aus Südosten auf die Szene. Nur Maßstab und Bildausschnitt ändern sich.
- Ziel sind glaubwürdiges Licht und tiefe Schatten, warme Straßenlaternen und Fenster, kaltes Mondlicht, sichtbare Lichtkegel im Schneetreiben, feine kantige Flocken und dauerhaft nachvollziehbare Fuß- und Reifenspuren während der Sitzung. Die Screenshots game/Pinebrook.jpg und game/Wohnhaus.jpg zeigen den übergebenen Stand.
- Project Zomboid war eine Referenz für lesbare Innenräume und das Erkunden der Welt. Alle Grundrisse und Modelle in Pinebrook sind eigene Umsetzungen.
- Desktop und WebGPU sind vorrangig. DualSense, Maus und Tastatur sowie die vorhandene Touch-Steuerung sind funktionsfähig. Regression vermeiden, bei der Laufen und Schießen auf Touch-Geräten die Pause auslösen.

## Wo Änderungen hingehören

- Aktive Version in game/world/. game/world6/ enthält die ältere Version. game/kreuzung.html, game/game.js, game/render.js und game/nav.js gehören zum älteren 2D-Spiel. game/style.css und game/audio.js werden von beiden Fassungen benutzt.
- game/index.html und game/pinebrook.html sind identische HTML-Einstiege für Server und Offline-Build. Skripte laden als klassische Skripte in definierter Reihenfolge und teilen sich globale Bindungen. Neue Dateien an beiden Stellen einbinden. Bei Änderungen an Pfaden oder dem Einbettungsformat auch bundle.py prüfen. Die gebündelte Frostwache.html wird generiert.
- play.js enthält Start, Zeitschritte, Kampf, Bewegung, Fahrzeug, Inventar, Moduswechsel und Speichern. gamepad.js liest Standard-Gamepads. input.js verbindet Controller, Menüs, Türwechsel und Licht. actors.js erzeugt Figuren, Laufanimation mit inverser Kinematik, Lampenmodell und Pickup.
- county.js erzeugt und streamt die Welt, prüft Kollisionen und schaltet beim Betreten zwischen Fassade und Innenansicht um. houses.js modelliert Außenansichten, interiors.js erzeugt Räume, Möbel, Kollisionsflächen und Fundorte. map.js verwaltet die Kartenansicht. flora.js liefert Vegetation, ocean.js Wasser.
- scene.js koordiniert Three.js r160 mit WebGL, orthografische Kamera und Schatten. lighting.js positioniert Lampen, beams.js berechnet Streulicht, atmosphere.js kombiniert HDR, Kontaktschatten und Nebel. gpu.js ergänzt die WebGPU-Nachbearbeitung. weather.js enthält beide Schneepartikelpfade. terrain.js verknüpft verformbare Schneedecke und Material. Der gesamte Renderer ist derzeit hybrid. WebGL bleibt für die 3D-Szene erforderlich.
- physics.js enthält Verlet-Ragdolls (`Ragdoll`) und gepoolte Splitter (`Shards`). Die Fahrphysik mit Reifenmodell, Wandabprall und Schadenszonen (`car.damage`, `car.lights`) steht in play.js, das sichtbare Schadensmodell in `Actors.truck()`. Über `crashHandlers` in play.js hängen sich weitere Systeme an Unfälle, etwa die umknickenden Laternen (`county.knock`, `county.topple`, `county.restorePosts`).
- Tageszeit: `Daycycle` in scene.js (`?zeit=12` in der Adresse, Taste N). Tiefschnee-API in terrain.js: `v.snow.cover/depthAt/sinkAt/floorAt/surfaceAt`. Fahrzeugklassen in play.js `CLASSES`, aktive Flotte in `fleet`, Speicherstand mit `active`, `fleet` und `day`.
- deform.js verformt Karosserien ortsgenau (Dellen gespeichert als `dents`), eingeschneite fahrbare Autos haben IDs `snow:kind@x,z`. horde.js steuert Zombie-Typen und Horden. Kein Tank, kein Inventar; Magazin 30 mit Nachladen (R), Reserve unbegrenzt. Neues Spiel startet im Haus bei x=0, z=-13 mit weitester Zoomstufe (`homeStart`, Tests setzen es auf false). Zombies erscheinen nur außerhalb des Bildes (`inSight`, `spawnHidden`). Schneewälle sind Teil des Schneefelds (`Berms`, `bermDepth` in terrain.js). Umwerfbare Requisiten: `County.looseProp/sweep`, Starrkörper `Tumble` in physics.js, Test tests/knockdown.cjs.
- **Straßen:** roads.js ist die einzige Quelle für das Straßennetz (`Roads.list`, Klassen 0 Straße, 1 Autobahn, 2 Waldweg; `Roads.areas` für Flächen). `roadDist` in JS und `roadAt()` in GLSL lesen dasselbe Zellgitter. Keine festen Straßenkoordinaten mehr annehmen, sondern `Roads.walk(road, schritt, cb)` benutzen. Weltgrenzen: `WORLD` in terrain.js, eingeebnete Baufelder: `sites`, benannte Orte: `places`.
- **Orte:** places.js baut Millbrook (HELP-Dächer), Mall, Bunker, Feuerturm, Friedhof, Absturzstelle und den Stau (`County.jam`). Begehbare Hallen stehen in `county.halls` (`hall:true`, eigene Maße, `doors`, `crowd`), der Turm in `county.perches`, die zwei Upgrades in `county.gifts`. Materialien im Inneren dürfen nicht mit der Außenansicht geteilt werden (`insideMat`, `insideLit`), sonst blendet der Schnitt-Shader sie aus.
- **Tage:** `dayCount()`, `pressure()`, `crowd()`, `lurkers()` und `newDay()` in play.js steuern den Zuwachs, horde.js skaliert Horden mit. Test: tests/world.cjs.
- gore.js zeichnet Blutspritzer, Nebel, dauerhafte Bodenflecken und das Mündungsfeuer. scene.js bietet `v.shake(0..1)` für Kamerawackeln.
- props.js baut Requisiten (eingeschneite Autos, Schneewälle, Strommasten, Tankstellen, Imbissbuden, Haltestellen, Farm- und Küstendetails) zellweise zusammengefasst. county.js platziert sie über `County.dress()` mit eigenem Zufall, damit Fundort-IDs stabil bleiben.
- game/audio.js synthetisiert Geräusche mit Web Audio. game/world/engine.js steuert Motor und Brandung. HUD-Stile in game/world/ui.css ergänzen game/style.css.

## Prüfpunkte für die Weiterentwicklung

- Speichern erfolgt im localStorage unter `frostwache.maine.1`. Der Standort und die stabilen IDs der Fundorte sind für ältere Spielstände relevant. Die ersten 171 Außenfunde und 141 Innenfunde der 47 alten Häuser behalten ihre IDs; neue Funde werden nur angehängt. Insgesamt 65 begehbare Erdgeschosse und zwei Hallen. Scheunen haben noch keinen Innenraum.
- Am frischen Start steht die Figur im Haus mit roter Tür (Mittelpunkt x = 0, z = -13), der Pickup steht draußen. Auf der Treppe E oder Kreuz drücken. Prüfe, dass das Dach verschwindet, Licht an Wänden stoppt, Vorräte erreichbar sind und beim Verlassen die Fassade zurückkommt.
- Der linke Stick regelt das Tempo vom Schleichen bis zum Sprint. Der rechte Stick zielt. L1 oder T schaltet die Taschenlampe. R2 feuert oder gibt im Pickup Gas. Während der Fahrt ist die Handlampe aus. Steuerung inklusive Fokuswechsel, Reconnect und Menüs testen.
- Als Ausgangslage wurden Logik, Hauszugänge, WebGPU im Testbrowser, WebGL, die Offline-Fassung und simulierte Controller-Eingaben geprüft. Ein physischer DualSense und die Bildrate auf dem Rechner des Nutzers wurden noch nicht geprüft.
- Mögliche nächste Arbeiten sind ein Test auf echter Hardware, mehr Variation der derzeit vier Grundrisse sowie eine spätere Stadterweiterung. Sie sind Ideen für die Abstimmung mit dem Nutzer.
