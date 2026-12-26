# Frostwache · Die Winterwelt von Pinebrook

## Perspektive und Licht

Die orthografische Kamera schaut aus südöstlicher Richtung auf den Boden. Sie bleibt auf 45° um die Hochachse und rund 35,26° Neigung eingestellt. Beim Zoomen ändert sich der Maßstab. Beim Fahren wird der Bildausschnitt etwas größer. Ein weicher Ausschnitt blendet störende Objekte vor der Spielfigur aus. Der Tilt-Shift-Effekt hält die Mitte scharf und zeichnet Vordergrund und Hintergrund zunehmend unscharf.

Three.js r160 zeichnet die 3D-Geometrie mit WebGL. Bei verfügbarem WebGPU simuliert ein WGSL-Compute-Shader 2.688 zusätzliche Schneeflocken im Wind. Laternen und Scheinwerfer lassen sie aufleuchten. WebGPU berechnet außerdem Lichtstreuung über fünf Auflösungsstufen, Kantenglättung, Tilt-Shift, Farbkorrektur und Filmkorn. Bei fehlendem WebGPU bleiben die Welt, der verformbare Schnee, die Lichter und das Wasser spielbar. Die Randunschärfe kommt dann aus einem CSS-Filter. Im Pausenmenü steht, welcher Grafikpfad läuft.

## Nachtlicht und Schneefall

Die beiden nächsten Laternen und die beiden Scheinwerfer des Pickups erhalten je eine eigene Schattenkarte. So verändern sich die Schatten eines Zauns, einer Figur oder eines Baums mit dem Abstand zur Lichtquelle. Das Mondlicht hat eine eigene Schattenkarte. Deren Ausschnitt bewegt sich in ganzen Texelschritten mit der Kamera, damit die Kanten beim Fahren möglichst ruhig bleiben.

Auf Geräten mit passenden WebGL-2-Erweiterungen liegen die Farben bis zur Ausgabe als Gleitkommawerte vor. Das erlaubt helle Lampenkerne und dunkle Umgebungen im selben Bild. Ein Filter vergleicht benachbarte Tiefenwerte und dunkelt Ecken und Berührungspunkte ab. Für die beleuchtete Luft berechnet der Shader zehn Proben pro Sichtstrahl innerhalb des Lichtkegels und prüft an jeder Probe die Abschattung. Die Tiefenwerte der Szene begrenzen den Weg, auf dem Licht gestreut wird. Die Lichtkegel werden mit halber Höhe und Breite berechnet, um Rechenzeit zu sparen.

Für die Flocken in der Spielwelt berechnet Three.js aus Wind, Fallgeschwindigkeit und Taumelbewegung eine kleine kantige Form mit kurzer Bewegungsspur. Die Tiefenprüfung verdeckt Flocken hinter Wänden und Dächern. Mit WebGPU kommt davor eine zweite, separat simulierte Schicht hinzu. Ohne WebGPU deckt die erste Schicht auch den Vordergrund ab. Die Simulation reagiert auf die Beleuchtung durch die nächsten Laternen und die Scheinwerfer.

### Gelesene Three.js-Beispiele

- [Schneepartikel mit WebGPU](https://threejs.org/examples/webgpu_compute_particles_snow.html) zeigt, wie individuelle Geschwindigkeiten und seitliches Driften die Bewegung variieren.
- [Volumetrisches Licht](https://threejs.org/examples/webgpu_volume_lighting.html) und [Streuung im Nebel](https://threejs.org/examples/webgpu_custom_fog_scattering.html) behandeln die Lichtverteilung im Raum und die Wirkung von Distanz und Dichte.
- [Physikalische Lichtquellen](https://threejs.org/examples/webgpu_lights_physical.html) und [Scheinwerfer mit IES-Profilen](https://threejs.org/examples/webgpu_lights_ies_spotlight.html) zeigen den Einfluss von Abstrahlwinkel, Entfernung und Belichtung. Die Lichtverteilung im Spiel ist von Hand abgestimmt.
- [Umgebungsverdeckung](https://threejs.org/examples/webgpu_postprocessing_ao.html) und [Kontaktschatten](https://threejs.org/examples/webgpu_shadow_contact.html) zeigen verschiedene Ansätze, um die Nähe zwischen Objekten und Untergrund sichtbar zu machen.

## Wie sich Schnee verändert

Stiefel und vier Räder drücken die Schneedecke ein. Ein Rasterpunkt entspricht 6,25 cm. Jede Stelle speichert die Tiefe der Spur, den aufgeschobenen Schnee, die Verdichtung und die Glätte. Die Spielsimulation schreibt diese vier Werte auf der CPU. Der Vertex-Shader verändert damit die Höhe des Bodens. Der Material-Shader steuert Farbe, Glanz und die hellen Kanten der Rillen. Ein weiterer Shader biegt Grashalme im Wind und drückt sie in frischen Spuren nach unten.

Rund um die Spielfigur liegt ein 48 × 48 m großer Ausschnitt der Spuren als Textur im Grafikspeicher. Bis zu 768 berührte Flächen von je 8 × 8 m bleiben während der Sitzung im Arbeitsspeicher. Beim Wiederbesuch berücksichtigt das Spiel die verstrichene Spielzeit. Wind und Neuschnee ebnen die Ränder schneller ein als die Rillen. Festgefahrener Schnee bleibt am längsten erkennbar. Ein neuer Seitenaufruf setzt die Spuren zurück. Der lokale Spielstand speichert unter anderem Position, Vorräte, Fahrzeug und Wegpunkt.

## Referenzen aus der GitHub-Recherche

Die folgenden Projektbeschreibungen dienten als technische Anregung. Die Umsetzung in Frostwache ist eigenständig.

- [Snowflow](https://github.com/Noniv/snowflow_demo) verwendet Babylon.js und WebGPU. Besonders relevant waren die getrennten Zustände für Verdrängung, Verdichtung und Eis sowie das Nachfüllen alter Spuren. Die räumliche Auflösung und die Speicherstrategie in Pinebrook sind auf die isometrische Ansicht zugeschnitten.
- [WebGPU Snow Accumulation](https://github.com/Cryszzz/CIS-5650-WebGPU-SNOW) untersucht die Schneeansammlung auf großen Geländeformen. In Pinebrook füllt sich die Spur mit der Zeit. Ein vollständiger Schmelz- und Gefrierzyklus wäre ein weiterer Ausbau.
- [Poseidon](https://github.com/owenyuwono/poseidon) kombiniert Wellenspektren mit einer FFT auf der GPU. Pinebrook verwendet eine kleinere Überlagerung laufender Wellen, mehrerer Skalen von Oberflächenwellen und gerichteter Glanzlichter.
- [Swash](https://github.com/Zicore/swash) simuliert auslaufende Brandung und nassen Sand. Für Cape Haven steuern Küstenabstand, Wellenhöhe und Zeit die Schaumkante und den Glanz des Ufers. Es gibt keine vollständige Strömungssimulation.
- [WeedsJS](https://github.com/maxliebscher/WeedsJS) zeigt prozedurale Vegetation für Three.js. Grasbüschel, Sträucher und Bäume in Oak County nutzen dieselben Geometrien in vielen Größen und Drehungen.
- [Patagonia Hex](https://github.com/franpiaggio/patagonia-hex) zeigt den Miniatureffekt von Tilt-Shift bei einer Landschaft. Für Frostwache bleibt die Blickrichtung in allen Spielzuständen fest.

## Figur und Controller

Der linke Stick steuert die Geschwindigkeit über seinen Ausschlag. Eine kreisförmige Totzone von 14 Prozent filtert leichtes Driften. Darüber wird der gesamte verbleibende Weg genutzt. Mit vollem Ausschlag und genug Ausdauer erreicht die Figur im Freien 6,5 m/s. Im Haus liegt die Grenze bei 3,5 m/s. Der rechte Stick richtet Waffe und Taschenlampe unabhängig von der Laufrichtung aus. Die Eingabe nutzt die [Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API) mit Standardbelegung. Vibration hängt von Browser und Betriebssystem ab.

Die zurückgelegte Strecke bestimmt den Schrittzyklus. Die Hüfte verlagert sich zum Standbein, während das andere Bein abhebt. Inverse Kinematik berechnet die Stellung der Knie und Füße. Das Absetzen des Fußes löst das Schrittgeräusch aus und verdrängt im Freien Schnee.

## Licht und Häuser

Die Lampe am Gewehr besitzt einen eigenen beweglichen Schattenkegel. Die Lichtquelle folgt der animierten Linse. Bei Kontakt mit einer Wand rückt die Lichtquelle zur Schulter zurück. Wenn die Figur einsteigt, schaltet sich die Lampe ab. Beim Aussteigen gilt wieder die zuletzt gewählte Einstellung.

Für die Raumdarstellung diente die isometrische Ansicht von [Project Zomboid](https://projectzomboid.com/blog/the-game/) als Anregung. Die Grundrisse, Möbel, Modelle und Spielmechaniken sind für Pinebrook entstanden. Beim Betreten weichen Dach und Fassade einem eingerichteten Erdgeschoss. Vorderwände bleiben niedrig, aber ihre volle Höhe geht in die Schattenberechnung ein. Beide Schneeschichten und verdeckende Bäume werden entlang der Blickrichtung aus der Innenansicht ausgeblendet. Die gedämpften Außengeräusche und vier Varianten von Schritten auf Holzboden entstehen mit Web Audio.

## Umfang

Pinebrook liegt in einem frei erkundbaren, fiktiven Landstrich in Maine. Er enthält eine Vorstadt, Felder, elf Farmen, Wald, drei Brücken über den Elk River und die Küste von Cape Haven. Die 36 Wohnhäuser der Vorstadt und elf Farmhäuser verwenden vier Grundrissvarianten. Alle haben pro Erdgeschoss drei Vorratskisten. Zusammen mit 171 Kisten im Freien sind das 312 Fundorte. Scheunen sind von außen zu sehen. Eine Großstadt ist für später vorgesehen.

## Version 8: Tiefschnee, Fahrzeuge, Tageszeit und Wasser

- **Tiefschnee:** `driftDepth(x,z)` in terrain.js und `snowDepth()` im Shader lesen dieselben Gitterdaten. Verwehungen aus Value-Noise mit Domain-Warping, Wechten im Lee der Häuser, geräumte Straßen. Stiefel ziehen Rinnen, Reifen Furchen. Die Figur steht auf dem gepressten Grund (`floorAt`), das Schnee-Mesh verdeckt die Unterschenkel. Laufen in tiefem Pulver ist bis zu 55 % langsamer, flache Autos bremsen am Unterboden. Licht: Wrap-Diffuse, Transluzenz nach Barré-Brisebois (GDC 2011), Glitzern nach Wang & Bowles, Windriffel und Sastrugi als Normalen.
- **Fahrzeuge:** Acht Klassen teilen ein Reifenmodell mit Parametern je Klasse (`CLASSES` in play.js, Maße in `Actors.VEHICLES`). Ein skalierter Träger bringt die festen Scheinwerferpositionen auf die Lampen des aktiven Fahrzeugs.
- **Tageszeit:** `Daycycle` in scene.js mit realer Sonnenbahn für Maine Ende Dezember, erfundener Mondbahn und Farbverläufen je Sonnenhöhe. Laternen schalten per Lichtsensor. Sonne und Mond werfen kontaktverhärtende weiche Schatten (PCSS-Näherung), die AO-Abtastung ist pro Pixel gedreht, die Lichtkegel nutzen 8 Schritte mit Startversatz. Motion Blur nur als Kameraverschiebung ab etwa 50 km/h auf dem Desktop. Eine HDRI- bzw. PMREM-Umgebung und GTAO wurden geprüft und verworfen (Kosten, Nachtwirkung).
- **Wasser:** Sieben Gerstner-Wellen nach GPU Gems Kap. 1 mit Brandung, Tiefenfarbe und Fresnel. Der Elk River hat eine zweiphasige Flowmap nach Vlachos (SIGGRAPH 2010), Randeis und Schollen. `THREE.Reflector` funktioniert mit der Orthokamera nicht; Spiegelungen kommen analytisch von Mond, Sonne und Spotlights sowie aus einem Höhenfeld-Test.
- Recherche und Quellen: Recherche-Grafik.md.
