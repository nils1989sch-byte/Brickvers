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
- **Wasser:** Sieben Gerstner-Wellen nach GPU Gems Kap. 1 mit Brandung, Tiefenfarbe und Fresnel. Der Elk River hat eine zweiphasige Flowmap nach Vlachos (SIGGRAPH 2010), Randeis und Schollen. `THREE.Reflector` funktioniert mit der Orthokamera nicht; Spiegelungen kommen analytisch von Mond, Sonne und Spotlights sowie aus einem Höhenfeld-Test. Überarbeitet in Version 10 (siehe unten).
- Recherche und Quellen: Recherche-Grafik.md.

## Version 9: Materialien und Licht

- **Schneeschicht auf allen Objekten:** `Materials.snowify(material, opts)` in game/world/materials.js hängt sich per `onBeforeCompile` an die vorhandenen Three.js-Materialien (Häuser, Requisiten, Zäune, Vegetation, Brücken- und Schilderteile). Die Maske kommt aus der Weltnormalen (nach oben zeigende Flächen), zwei Oktaven Value-Noise brechen den Rand, vereinzelte Kristalle glitzern nur im direkten Licht. Die Stärke `fwSnowCover` wächst langsam, solange `Daycycle.snowfall` über einem leichten Schneetreiben liegt, und geht zurück, wenn es kaum noch schneit. Bereits modellierter Schnee (bläulich-weiße Vertexfarben) wird nicht ein zweites Mal aufgehellt. Wände überspringen die Rechnung ganz.
- **Fahrzeuge:** Jedes Fahrzeug bekommt eigene Kopien von Lack und Zierteilen (wenige Materialien, aber dieselben zwei Shaderprogramme). Der Lack ist ein `MeshPhysicalMaterial` mit Klarlack (`clearcoat`); Himmel, Horizontband und die zwei nächsten Straßenlaternen spiegeln analytisch wie bisher (ohne PMREM). Pro Fahrzeug laufen `fwLoad` (Schnee: steht → wächst, fährt → weht ab) und `fwRime` (Raureif auf den Scheiben, die schräge Frontscheibe am stärksten; das Gebläse taut sie beim Fahren in rund 20 s frei). Unten am Wagen liegt Streusalz-Schmutz aus der Rost-Detailtextur. deform.js bleibt unverändert: es tauscht nur Geometrie, die Materialien bleiben.
- **Zombies:** Treffer lassen das getroffene Modell 0,13 s hell aufblitzen; Leichen brennen in ihren letzten 1,6 s mit glühendem Rand und Glutfunken weg, statt zu verschwinden. Pro Zombie eine Materialkopie aus einem Pool (ein Programm für alle).
- **Lichtpool:** `Lights` hält genau vier schattenlose PointLights. Jedes Bild melden Systeme Wünsche an (`Lights.request(x,y,z,farbe,stärke,radius,priorität)`), die stärksten in der Nähe bekommen einen Platz, die übrigen bleiben dunkel. Die Anzahl ändert sich nie, also wird kein Shader neu übersetzt. Nutzer: Blaulicht/Rotlicht der Streifenwagen (auch geparkt bei Nacht, jeder Wagen mit eigener Phase), Bernsteinleuchten von Pflug und Traktor im Betrieb, brennende Wracks und Funken. Zusätzlich überspringt der Shader die BRDF für Punktlichter ohne Reichweite (`directLight.visible`), das gleicht die Mehrkosten großteils aus. Etwa jede siebte Laterne hat ein flackerndes Vorschaltgerät (`Lights.flicker`, über `lamp.dim`, damit Spot, Lichtkegel und Halo mitflackern).
- **Nasse Straße:** Punktlichter erzeugen auf nassem Asphalt dieselben gestreckten Spiegelungen wie die Laternen. Flache Matschpfützen in ungesalzenen Fahrspuren sind dunkler und glänzen fast wie ein Spiegel.
- **Partikel (physics.js `Fx`):** Flammen, Glut und Rußrauch an Wracks mit schwerem Frontschaden, Abgaswolken am Auspuff des gefahrenen Fahrzeugs in der Kälte, Funken bei Crashs (über `crashHandlers`). Höchstens drei Draw Calls, feste Puffer.
- **Wind:** Bäume und Sträucher wiegen sich im Vertex-Shader (Hauptbiegung mit der Höhe plus Flattern, nach Sousa, GPU Gems 3 Kap. 16); die Schattenkarten nutzen dieselbe Verschiebung.
- **Texturen:** Fünf CC0-Detailtexturen von ambientCG in game/assets/textures (Asphalt, Holzverschalung, Dachziegel, Backstein, Rost; 256–512 px, je 16–80 KB, Lizenz in LICENSE.txt). Kanal R moduliert die Vertexfarbe leicht, G/B biegen die Normale. Mipmaps und anisotrope Filterung verhindern Flimmern in der Schrägansicht. bundle.py bettet sie als Base64 in Frostwache.html ein (~1,5 MB gesamt).
- **Kosten (Software-Rendering, 1280×720, gleiche Szene):** Straße bei Tag +8,6 %, Nacht +8 %, Streifenwagen mit Blaulicht +5 %. Drei Shaderprogramme mehr (26–27 → 29–30).
- Quellen: Three.js-Dokumentation zu MeshPhysicalMaterial und das Beispiel webgl_materials_physical_clearcoat; three.js-Forum „Point lights and performance, revisited“ (https://discourse.threejs.org/t/point-lights-and-performance-revisited/49316) zum festen Lichtpool; GPU Gems 3, Kap. 16 (Sousa, Vegetation in Crysis) für den Wind; Lagarde zu nassen Oberflächen (fxguide, „Game environments – Part C“) und Jensen, Legakis, Dorsey, „Rendering of Wet Materials“; Dissolve mit glühendem Rand nach Xibanyas Shader-Tutorial Teil 12; ambientCG (https://ambientcg.com, CC0) für die Texturen.

## Version 10: Wasser und Winterstrand

- **Virtuelles Auge für Spiegelungen:** In der Orthoansicht ist der Blickvektor überall gleich. Liegt der Mond (wie meist) fast in Spiegelrichtung, glitzerte deshalb die ganze Wasserfläche gleichzeitig – der Fluss wirkte nachts hell wie Sand mit Riffelmuster, die nicht glitzernden Eisschollen darauf wie schwarze Löcher. ocean.js rechnet Fresnel, Himmelsspiegelung, Mond-/Sonnenglitzer und Lampenreflexe jetzt mit einem gedachten Perspektivauge auf der Kameraachse (2,6 Bildhöhen entfernt, Uniform `eyePos`). So entsteht eine Glitzerbahn statt einer gleichmäßig hellen Fläche. Refraktion und Geometrie benutzen weiter den echten Orthostrahl.
- **Wasserkörper:** Analytische Refraktion statt Bildschirmtextur: Der gebrochene Blickstrahl (IOR 1,33) trifft den Grund im Höhenfeld (eine zusätzliche Abfrage, nur auf hoher Stufe). Beer-Lambert-Absorption entlang Blick- und Lichtweg, Einfachstreuung mit Tiefensättigung. Meer: kaltes Küstenwasser, Rot wird zuerst geschluckt (flach grünlich-türkis über Sand, tief dunkelblau). Fluss: tanninbraunes Maine-Wasser, Grund aus dunklem Kies. Kaustiken am Grund (zwei verzerrte, gegeneinander laufende Voronoi-Kantenebenen, Minimum) nur bei Sonnenlicht, in 0,05–4 m Tiefe und nur auf hoher Stufe.
- **Weiche Ränder:** Das Wassermaterial ist vormultipliziert transparent (`renderOrder −1`, vor Schneeflocken). Unter 0,22 m Tiefe scheint der echte Boden durch, die Fresnel-Spiegelung bleibt. Damit gibt es keine harte Wasserkante mehr.
- **Brandung und Swash:** Nach dem Brechen läuft jede Welle als dünner Wasserfilm den Strand hinauf (`runup()`, Periode ~7,3 s, Reichweite 1–4 m, entlang der Küste versetzt) und fließt zurück. Der Vertex-Shader legt dafür im 6,5-m-Streifen eine Lage 4 cm über den Sand; der Fragment-Shader verwirft alles jenseits der aktuellen Front sofort (spart Rechenzeit). Vorn eine Blasenlinie, beim Rücklauf zerreißt sie in Schaumspitzen; der Film spiegelt den Himmel und dunkelt den Sand leicht ab.
- **Flusseis:** Randeis und Schollen tragen Schnee (hell, matt), zum offenen Wasser hin dünneres graublaues Eis mit unregelmäßigem, durchscheinend grünlichem Saum; um Schollen ein leicht dunklerer Wasserring. Nachts wird das Eis wie der Schnee angehoben (keine schwarzen Flecken mehr). Blasenstreifen entlang der Strömung zeigen das Fließen.
- **Winterstrand (terrain.js, Sandteil):** Nasser dunkler Sand bis ~4,5 m über der Wasserlinie (glänzt, Himmelsreflex), darüber eine unterbrochene Flutsaumlinie aus Tang und Treibgut mit Eis-/Salzkruste, trockener Sand mit Kieseln und eingewehten Schneeflecken, ab ~6–10 m geschlossene Schneedecke mit Schneelicht. Der ganze Block läuft nur, wo Sand liegt (Verzweigung).
- **Dunkler Fleck am Brückenende:** Der Straßenasphalt (Maske aus `road()`) lief unter den Brücken die Uferböschung hinab bis ins Flussbett, und Uferhänge unter ~3 m hatten keine Schneebeleuchtung (Maske nur aus der Schneegeometrie). Zusammen mit dem Mondschatten der Brücke ergab das eine große dunkle, flache Fläche. Jetzt endet der Asphalt 1–3 m vor der Böschung, die Ufer sind bis knapp an die Wasserlinie verschneit (Licht wie Schnee), an der Wasserlinie liegt ein schmaler Saum aus nassem Kies.
- **Qualitätsstufen:** `v.low` (Telefone, Software-GL) behält `LOW`: ohne Refraktions-Abfrage, Kaustiken und Schneeflocken-Ringe, 3 Spotlights, 2 Höhenfeld-Schritte.
- **Kosten (SwiftShader, 1280×720, gleiche Szene, Bestwert aus 2 Läufen):** Brücke Nacht ±0–4 %, Strand Tag +11 %, Strand Nacht +13 % (inkl. Strand-Terrain). Kein zusätzliches Shaderprogramm.
- Quellen: GPU Gems 1 Kap. 1 (Gerstner); Catlike Coding, „Looking Through Water“ (Unterwassernebel/Tiefe, Konzept); Dan Greenheck, threejs-water-shader (Demo mit Fresnel, Umgebungsspiegelung, Kaustiken – nur als Ideenquelle, keine Lizenzdatei, daher kein Code übernommen; sein kommerzielles „Three.js Water Pro“ ebenfalls nicht); Evan Wallace, webgl-water (MIT, Kaustik-Konzept); Lagarde zu nassen Oberflächen; Hash von Dave Hoskins (MIT). Alle Shader sind eigene Umsetzungen.

## Größeres County (v11)

- **Straßennetz:** 26 Straßen (22 km) als Polylinien mit ausgerundeten Ecken, daraus rund 3.150 Segmente. Eine Zellentabelle (1024², 2 m) nennt pro Zelle die vier nächsten Segmente. JavaScript und Shader rechnen damit dieselbe Entfernung aus, Kosten unabhängig von der Zahl der Straßen.
- **Gelände:** 2.048 m Kantenlänge. Höhen, Schnee und Brücken folgen dem Netz; Rampen sind so geglättet, dass keine Straße steiler als 28 % ist (Test).
- **Hallen:** Der Schnitt-Shader kennt die Raumgröße (`roomCode`: halbe Breite und Tiefe in einer Zahl). Laternenlicht wird drinnen auf die drei nächsten Hallenlampen verteilt.
- **Stau:** rund 400 Autos in wandernden Lücken. tests/world.cjs prüft per Flutfüllung, dass ein Auto von Rand zu Rand durchkommt.
- **Kosten:** Zeichenaufrufe und Dreiecke in Pinebrook unverändert (526 zu 531 Aufrufe). Start im Software-Renderer 8,5 statt 6,5 s.

## Version 12: Neue Autos und Wetterwechsel

- **Automodelle:** Elf vom Nutzer mit Meshy erzeugte Modelle (je 0,3 bis 2,1 Mio. Dreiecke) werden von `art/autos/prep.py` auf 4400 bis 6100 Dreiecke vereinfacht, neu abgewickelt und auf je eine 1024er Textur gebacken. Räder werden erkannt und abgetrennt. `pack.py` teilt Motorhaube und Stoßstangen ab und schreibt `game/world/autos-data.js` (rund 4 MB, Texturen als WebP).
- **Lack:** Der Alphakanal der Textur markiert Lackflächen. Der Shader ersetzt dort die Farbe und behält die gebackene Schattierung.
- **Schneehauben:** Jedes Modell bringt ein Raster seiner Oberkante (41 × 15) mit. Daraus entsteht die Schneedecke, dick auf Dach und Haube, dünn auf schrägen Scheiben.
- **Wracks:** Rund 600 Autos in Stau und auf Parkplätzen liegen als `InstancedMesh` je Modell vor. Nur Fahrzeuge im Bild werden gezeichnet. Einige haben freie Bahn und sind fahrbar, dazu neu Kastenwagen und Linienbus.
- **Schaden:** deform.js verformt die texturierten Netze ohne weitere Unterteilung. Normalen werden über Texturnähte hinweg gemittelt.
- **Wetter:** `climate.js` wechselt alle zweieinhalb Spielstunden zwischen klar, leichtem Schnee, Schneefall, Schneesturm, Nebel und Bodennebel und blendet etwa eine halbe Minute über. Wind wirkt über einen aufsummierten Weg, damit Flocken und Schwaden nie springen. Nebel und Bodennebel entstehen im Atmosphären-Durchgang aus der rekonstruierten Weltposition. Nebel und Sturm verkürzen die Entfernung, in der Infizierte den Spieler bemerken, um bis zu 40 %.
- **Kosten (SwiftShader, gleiche Szene, v11 zu v12):** Start 8,4 zu 8,1 s. Pinebrook 497 zu 461 Zeichenaufrufe, Stau 78 zu 111, Parkplatz der Mall 128 zu 293 bei 0,5 zu 0,8 Mio. Dreiecken.

## Version 13: Autobahn, Stau, Szenen und Klettern

- **Autobahn:** zwei Fahrbahnen mit verschneitem Mittelstreifen, je zwei Spuren, Standstreifen und Leitplanken auf einem 2 m hohen Damm. 14 Anschlüsse mit Rampen (Hermite-Kurven, danach Beschleunigungsstreifen). Das Gelände ist ein Höhenfeld, deshalb gibt es keine befahrbaren Brücken über die Autobahn. Quer geht es durch Lücken im Mittelstreifen.
- **Stau:** knapp 2000 Fahrzeuge, alle vier Spuren zu über 80 % belegt. Rand und Standstreifen bleiben passierbar (tests/world.cjs).
- **Szenen:** Krankenwagen auf der Seite, Linienbus durch das Brückengeländer, umgekippter Auflieger, Polizeisperre, Massenunfall, Wagenburg, Evakuierungspunkt, Auto am Baum.
- **Klettern:** `Climb.find` tastet die Blickrichtung ab und liefert Aufstieg, Klimmzug (ab 1,9 m, bis 3,35 m), Sprung, Abstieg oder Überklettern. Die Bewegung ist eine feste Bahn, die Höhe auf Autos kommt aus dem Oberkantenraster der Modelle. Schüsse von oben gehen über niedrigere Hindernisse hinweg.
- **Kosten (SwiftShader, weitester Zoom):** Stau 151 Zeichenaufrufe und 1,07 Mio. Dreiecke. Geparkte Autos werfen Schatten über einfache Hüllen, vorher waren es 1,79 Mio.

## Version 14: Springen, flache Dächer, See, Zugunglück, mehr Schnee

- **Springen:** freie Flugbahn mit Schwung, 0,7 m beim Antippen, 1,0 m beim Halten. Knapp verfehlte Kanten werden gegriffen. Von hohen Dächern fällt man nicht aus Versehen, nur mit einem Sprung.
- **Flache Dächer:** die vier Läden in Millbrook und die Mall, erreichbar über Leitern, mit Vorräten und einem Lager auf der Mall. Giebeldächer sind nicht begehbar.
- **Moose Lake:** ebene Eisfläche mit Plattenrissen (Voronoi im Bodenshader), Insel, Angelhütten, Steg. Fahrzeuge belasten das Eis je nach Masse, im Stand etwa siebenmal so schnell wie in Fahrt. Nach drei Warnungen brechen sie ein und stehen danach wieder an ihrem ersten Standort. Das Loch friert über Nacht zu.
- **Zugunglück:** Bahnlinie mit geglättetem Gleisbett im Westen, entgleister Güterzug mit Lok und brennendem Kesselwagen.
- **Schnee:** bis zu 0,6 m zusätzlich, nach drei Tagen etwa die Hälfte. Fahrbahnen wehen zu, Autos und Wracks tragen dickere Hauben.

## Horde-Modus (Version 15)

Der Startbildschirm bietet das Spiel und den Horde-Modus. Der Horde-Modus läuft auf einem eigenen Testgelände mit einem Laden mit Flachdach, zwei Häusern, Fahrzeugen, Schneepflug und roten Fässern. Er zeigt 500, 1.000 oder 1.500 Infizierte und verändert den Spielstand nicht.

- **Darstellung:** Zwei Instanz-Meshes statt acht Meshes je Figur, 728 Dreiecke nah und 248 fern. Laufen, Greifen und Klettern rechnet der Vertex-Shader aus Phase, Schrittweite und Armhaltung.
- **Bewegung:** Eine einzige Suche vom Spieler aus (Zellen von 0,6 m, Klettern kostet extra) gilt für alle. Im Freien laufen sie direkt auf den Spieler zu, damit sie von allen Seiten kommen.
- **Haufen:** Wer vor einer zu hohen Wand steht, bleibt stehen und wird zur Stufe. Jede Lage hebt die Zelle um 0,56 m, bis der Haufen die Dachkante erreicht. Schüsse und Explosionen reißen Lücken, und steile Nachbarn rutschen nach. Verlässt der Spieler das Dach, löst sich der Haufen auf.
- **Leistung:** Etwa 1,7 ms Rechenzeit je Bild für 1.500 Infizierte (gemessen in Node). Fällt die Bildrate länger unter etwa 27 Bilder je Sekunde, verkleinert das Spiel die Menge und meldet das.

## Version 16: Zombiemodell, Tannen und einheitlicher Schnee

- **Zombie:** Das Meshy-Modell „The Hollow Walker“ kam ohne Skelett in T-Pose. art/zombie/prep.py senkt die Arme, berechnet Gewichte für elf Knochen und erzeugt drei Stufen (3.600, 1.300 und 420 Dreiecke) mit eigener Textur. Eine Figur braucht einen Zeichenaufruf statt acht. Laufen, Treffer, Auflösen und Ragdoll nutzen dieselben Gliedergruppen wie vorher.
- **Schnee:** Dächer, Autos, Bäume und Requisiten haben Farbe, Windriffel, blaues Streulicht und Kristallglitzern des Bodens.
- **Tannen:** Äste mit echten Zweigtexturen, eine zweite hängende Lage für Tiefe und gewölbte Schneepolster. Stämme tragen eine Rindentextur.
- **Kosten (SwiftShader, weitester Zoom):** Pinebrook 469 Zeichenaufrufe und 0,96 Mio. Dreiecke, Wald 67 und 0,78 Mio., Horde mit 1.500 Infizierten 337 und 4,6 Mio.

## Version 17: Acht verschiedene Infizierte

- **Figuren:** Hemdträger, Flanellhemd, Lederjacke, Häftling, Jugendlicher, die Schwere, Unterhemd und Polizist. Drei davon stammen aus einem gemeinsamen Modell und werden beim Aufbereiten getrennt.
- **Aufbereitung:** Je Figur sind die Gelenkpunkte in ihrer eigenen Haltung angegeben. Jeder Knochen wird auf das Gelenk des Spielskeletts gedreht und gestreckt. So steht auch der Polizist gerade, dessen Modell mitten im Schritt eingefroren war.
- **Verteilung:** Brocken sind meist die Schwere, Läufer meist der Jugendliche oder das Unterhemd. In der Horde kommt jede Figur in jedem Block von 16 mit festem Anteil vor.
- **Kosten (SwiftShader):** Horde mit 1.500 Infizierten je nach Zoom 281 bis 394 Zeichenaufrufe und 2,8 bis 4,6 Mio. Dreiecke, also kaum mehr als mit einer Figur. Nur der benutzte Teil der Instanzpuffer wird übertragen. zombie-data.js ist 2,9 MB groß.

## Version 18: Züge, Verkehrsflugzeug, Krankenwagen und flüssigeres Bild

- **Unsichtbare Zombies behoben:** Die Sichtprüfung nahm für neue Zombies die Höhe 0 an. Auf Hügeln blieben sie dadurch verborgen, obwohl sie angriffen. Ein Test im Browser prüft das jetzt auf 17 m Höhe.
- **Weniger Last:** Zombies werden nur noch in Schattenkarten gezeichnet, deren Licht sie erreicht. Gemessen mit 32 Zombies: nachts 1,77 auf 1,43 Mio. Dreiecke, tags 1,34 auf 1,02 Mio. Die entfernte Horde wirft nur noch in der Sonne Schatten, das spart dort rund ein Drittel.
- **Weniger Hänger:** Shader und Texturen aller Zombies werden hinter dem Ladebildschirm vorbereitet.
- **Automatische Auflösung:** Unter 48 Bildern pro Sekunde sinkt sie stufenweise bis auf 63 %, nach längerer ruhiger Zeit steigt sie wieder.
- **Flugzeug:** 42 m lang, 40 m Spannweite, 4,2 m Rumpfdurchmesser. Die Flügel sind begehbar, durch das aufgerissene Dach gelangt man in die Kabine mit Sitzen und einer Kiste.
- **Züge:** Lokomotive, Reisezugwagen, Kesselwagen und ein ausgebrannter Triebwagen am Zugunglück, 11,6 bis 20,8 m lang.
- **Krankenwagen:** steht an der Unfallstelle westlich von Pinebrook, kommt im Verkehr vor und lässt sich fahren.

## Version 19: Zweite Waffe, Einstellungen, neue Spielfigur und Armee

- **Waffen:** Sturmgewehr (30 Schuss) und Schrotflinte (8 Schuss), beide mit unbegrenzter Reserve. Schrot trifft bis zu sieben Ziele im Kegel bis 17 m, aus der Nähe mit fünffachem, am Ende mit einfachem Schaden, und wirft sie zurück. Deckung hält Schrot auf. Im Horde-Modus trifft eine Ladung bis zu 16 Körper.
- **Einstellungen:** im Startbildschirm und im Pausemenü, bedienbar mit Maus, Finger, Tastatur und Controller. „Grafik: Automatisch“ regelt die Auflösung wie bisher selbst, die festen Stufen schalten das ab.
- **Spielfigur:** 7.000 Dreiecke, 1.024er-Textur, 13 Knochen. Die Laufanimation mit inverser Kinematik ist dieselbe geblieben.
- **Zombies:** zwei Soldaten im normalen Gedränge. Die übergroßen Zombies sind auf Wunsch wieder entfernt.
- **Fahrzeuge:** Der Schneepflug ist jetzt der Pickup mit Räumschild. Militärlaster (dreiachsig) und Humvee stehen an Straßensperre, Bunker, Evakuierungspunkt und Zeltplatz, einige davon fahrbereit.
- **Kleinteile:** Zelte (neuer Zeltplatz, Malldach, Evakuierungspunkt, Insel), Müllcontainer hinter den Läden, Mülltonnen und Säcke an den Häusern.

## Version 20: Hologramm-Karte, Waffenrad, Laser und mehr Blut

- **Hologramm-Karte (holo.js):** Straßen, Ufer, Höhenlinien, Häuser, Brücken und Wald sind rund 28.000 Liniensegmente in einem einzigen Zeichenaufruf. Der Vertex-Shader verkleinert das County um den Spieler, hebt es aus dem Boden und hält die Linien in Pixeln gleich breit. Beim Verschieben und Zoomen wird nichts neu gebaut. Beschriftungen sind echter Text, der per Matrix auf den Boden gelegt wird. Die Umgebung wird abgedunkelt, die Uhr steht.
- **Waffenrad (wheel.js):** Die Zeit läuft mit 12 Prozent. Tippen lässt das Rad offen, Halten wählt beim Loslassen.
- **Laser und Richtungskreis (aim.js):** Der Laser endet genau dort, wo der nächste Gewehrschuss träfe, auch in der Horde.
- **Blut:** fünf Stufen, voreingestellt „Viel“ mit doppelt so vielen Tropfen, zusätzlichen Spritzern und größeren Lachen.
- **Zombies:** Die übergroßen Zombies sind entfernt.

## Version 21: STILL HERE, Titelfilm und neue Menüs

- **Titelfilm:** aus einem Standbild mit Muse Video 2.0 (Higgsfield) erzeugt, 10 Sekunden, dann mit 1,5 Sekunden Überblendung zu einer Schleife von 8,5 Sekunden geschnitten (H.264, 1280 x 720, 0,6 MB). Kann ein Browser den Film nicht abspielen, bleibt das Standbild.
- **Schriftzug (title.js):** 23 einzelne Striche, die nacheinander aufscheinen.
- **Menüs:** Start, Pause und Ende sind schlichte, leicht in den Raum gedrehte Listen für Pfeiltasten, Maus, Controller und Touch. Im Startmenü ruht die 3D-Szene.

## Version 22: Schärferer Titelfilm, Ladebildschirm und Visiere

- Der Titelfilm ist neu geschärft und kodiert. Vor dem Startmenü läuft ein Ladebildschirm mit Balken und Tipps. Einstellungen, Steuerung und Pause sehen aus wie das Startmenü, Klicken und Darüberfahren haben eigene Töne.
- Der Richtungskreis liegt immer über dem Schnee, sein Pfeil ist weiß, die Stärke ist einstellbar. Als Visier gibt es Kreuz, Kreis mit Punkt oder nur einen Punkt.
- Die toten Bäume sind durch die Baummodelle des Nutzers ersetzt.

## Version 23: Feuer, Granaten, Molotows, schiebbare Autos, Kompass und neue Karten

- **Partikel (fx.js):** Jede Flamme ist eine zur Kamera gedrehte Karte, deren Shader laufendes Rauschen wegätzt: unten breit, oben zerrissen, Farbe nach Hitze. Rauch, Staub, Feuerball, Glut, Funken und Patronenhülsen teilen sich drei Zeichenaufrufe mit festen Puffern. Treffer werfen je nach Ziel Schnee, Späne oder Funken auf. Leuchtspuren sind Bänder mit hellem Kopf.
- **Brennende Flächen (blaze.js):** Ein Molotow legt 7 brennende Felder an, die sich in rund zwei Sekunden auf bis zu 33 ausbreiten, 8 bis 10 Sekunden brennen und den Schnee schmelzen. Bäume fangen Feuer, geben es an Nachbarn weiter und bleiben verkohlt stehen. Fahrzeuge im Feuer explodieren. Infizierte brennen und stecken andere an.
- **Werfen (toss.js):** Halten zeigt Flugbogen und Wirkkreis, Loslassen wirft. Granaten prallen ab und haben einen Zünder. Munitionskisten füllen sich nach vier Minuten wieder.
- **Geparkte Autos (parked.js):** Rund 2.200 Wracks sind Körper mit Masse. Sie schlafen, bis ein Fahrzeug oder eine Explosion sie anstößt, dann laufen sie durch dieselbe Stoßrechnung wie die fahrbaren Wagen. Verschobene Wracks stehen im Spielstand.
- **Kompass und Minikarte (radar.js):** Beide sind Canvas 2D. Die Minikarte zeichnet Häuser, Bäume, Autos und Infizierte als kleine Körper auf einer gekippten Scheibe, von hinten nach vorn sortiert, rund 15-mal je Sekunde.
- **Flache Karte (map.js):** `Route` sucht mit Dijkstra auf den Straßenpunkten, Ausweichrouten entstehen durch Aufschlag auf die Hauptroute. `Atlas` zeichnet Höhenlinien, Grundstücke und Straßen als fertige Pfade in Metern. ZEIT ist echte Spielzeit, ANKUNFT die Uhrzeit im Spiel.
- **Hologramm:** Eine Welle läuft nach außen und das Land federt aus dem Boden. Alles rechnet der Vertex-Shader aus der Zeit seit dem Öffnen.

## Version 24: Simulierte Flammen, neues Mündungsfeuer, Leuchtspuren

- **Vorbild:** [Three.js Fire Pro](https://github.com/dgreenheck/threejs-fire-pro) (MIT) rechnet Feuer live als Strömung. Es braucht ein neueres Three.js und eine starke Grafikkarte. Hier läuft dasselbe Prinzip vorab, übernommen wurde kein Code.
- **Flammen und Explosion:** `art/fire/sim.c` rechnet Verbrennung in einem 3D-Gitter (Auftrieb, Wirbel, Druck, Abkühlung) und fotografiert sie im Blickwinkel der Spielkamera. `art/fire/pack.py` legt 64 endlose Bilder einer Flamme, 64 einer brennenden Lache und 32 einer Explosion samt Ruß in `fire.webp` ab (rund 230 KB). fx.js blendet zwischen den Bildern über und färbt die Hitze.
- **Mündungsfeuer (gore.js):** weißer Kern, gezackte Zunge entlang des Laufs, seitliche Stöße, weiter Schein. Jeder Schuss sieht anders aus, die Schrotflinte größer.
- **Leuchtspuren (play.js):** Ring aus 48 Bändern mit weißem Kern und orangem Hof. Sie beleuchten den Schnee unterwegs und am Einschlag.
- **Rauch und Hülsen (fx.js):** Der Lauf raucht nach einer Salve weiter (`Fx.vent`). Hülsen fliegen glühend aus der Waffe, ziehen einen Rauchfaden und bleiben 7 bis 10 Sekunden liegen.
- **Hologramm-Karte:** ohne Tropfen, nur die Welle.

## Version 25: Ducken, Feuerwehraxt, Controller-Anzeige und neuer Startbildschirm

- **Ducken:** Geduckt hören die Infizierten den Spieler ab 2,2 statt 4,7 bis 15 m, die Taschenlampe fällt ab 5 statt 11 m auf. Wer ihn verfolgt, verliert ihn nach rund drei Sekunden ohne Sicht. Im Horde-Modus kennt die Masse den Spieler immer.
- **Feuerwehraxt:** 1.800 Dreiecke, der Stiel läuft durch beide Hände. Ein Schlag dauert 0,54 Sekunden, trifft nach 0,24 Sekunden bis zu vier Ziele auf 2,3 m (in der Horde sechs) und wechselt die Seite. Er ist lautlos für die Infizierten.
- **Springen statt Hochziehen:** Was ein Sprung nicht erreicht (über 1,75 m), bleibt unerreichbar. Leitern und Zäune bleiben.
- **Tastenbilder (glyphs.js):** Controller- und Maustasten sind gezeichnete SVG-Symbole, für Xbox-Controller mit deren Buchstaben. Sie stehen in den Hinweisen, in den Menüs und direkt neben den Anzeigen. „Tastenhilfe“ in den Einstellungen schaltet die Leiste unten.
- **Nachladen:** Der Richtungskreis füllt sich orange im Uhrzeigersinn.
- **Startbildschirm und Laden:** der Schriftzug auf Schwarz mit leichtem Schnee, beim Laden nur ein drehender Ring. Der Titelfilm entfällt, die Einzeldatei wird dadurch kleiner.
- **Autobahn:** Im Stau brennt kein Licht mehr.

## Version 26: Axthaltung, Gangarten und Stimmen

- **Axt:** Die Arme der Spielfigur haben jetzt Schulter und Ellenbogen. Die Axt läuft durch Schlüsselbilder (quer vor der Brust, über die Schulter, Einschlag, Durchziehen), beide Hände folgen per inverser Kinematik. Die rechte Hand rutscht beim Schlag zum Stielende. Beim Rennen und Ducken liegt die Axt anders.
- **Gangarten:** elf Arten, darunter Schlurfen, Hinken, Bein nachziehen, Taumeln, gebückt, steif und mit ausgestrecktem Arm, für schnelle Infizierte drei eigene. Jede Figur weicht zusätzlich zufällig ab. Kurze Schritte kommen schneller, Hinkende gehen ungleichmäßig. In der Horde rechnet das der Vertex-Shader.
- **Stimmen:** fünf Einzellaute und eine endlose Menge von 29,7 Sekunden, geschnitten aus den Aufnahmen des Nutzers, zusammen rund 300 KB. Jeder Infizierte hat seine eigene Tonhöhe. Richtung und Entfernung sind zu hören, Wände dämpfen. Höchstens sieben Stimmen gleichzeitig.

## Version 27: Körperteile, Lücken im Stau, Durchsuchen und Bauen, Alarmanlagen, Leistung

**Körperteile** (`limbs.js`). Schrot, Axt, Explosionen und schnelle Fahrzeuge trennen Kopf, Arme, Unterarme, Beine und Unterschenkel ab. Der Knochen schrumpft auf einen Punkt, darüber sitzt ein roter Stumpf. `Zombie.part` schneidet dasselbe Stück einmal je Modell als eigene Geometrie aus, es fliegt als Körper von `Tumble`, blutet und bleibt 40 s liegen (höchstens 36 Teile, wiederverwendet). Wer ein Bein verliert und lebt, kriecht (`e.crawl`), ohne Arm beißt er schwächer. In der Horde steht die Maske fehlender Glieder in `look.r`, der Shader zieht sie ein. Schalter „Körperteile“ in den Einstellungen.

**Lücken im Stau.** Fußgänger werden gegen den echten, gedrehten Umriss der Autos geprüft statt gegen achsparallele Kästen, mit schmalen Schultern (`SLIM`, `SQUEEZE`). Infizierte suchen seitlich die nächste offene Richtung und klettern nach gut einer Sekunde ohne Fortschritt über Autos, Leitplanken und Zäune (`vault`, `clamber`). Gemessen an drei Stellen der Interstate: 2 statt 10 von 42 Lücken sind zu, 44 statt 20 von 48 Infizierten erreichen den Spieler in 22 s.

**Durchsuchen und Bauen** (`loot.js`). Fundorte: alle Wracks aus `Parked`, Möbel (benannte Blöcke in interiors.js), Regale und Kisten der Hallen (`county.finds`), Mülltonnen. Vier Materialien, acht Baupläne in `PLANS`, alles dauerhaft. Spielstand in `player.mats`, `made`, `looted`. `built(id)` fragt eine Verbesserung ab.

**Alarm und Lärm.** Etwa jedes dreizehnte Wrack ist scharf (`Loot.armed`). `Loot.ring` legt eine Lärmquelle an, `Loot.noise` gibt sie den Infizierten als Ziel. Der Lockwecker (`toss.js`, `lure`) nutzt dasselbe.

**Funken.** Jedes Feuer wirft kleine aufsteigende Funken, gelegentlich eine Handvoll auf einmal. Viele Feuer teilen sich ein Budget.

**Leistung.** Die drei Bodengitter folgen dem Spieler und wurden immer ganz gezeichnet. `land.view` schickt nur noch die Kacheln im Bild: 194.000 statt 258.000 Dreiecke, an fünf Orten pixelgleich. Schattenkarten der Laternen und Scheinwerfer werden nur jedes zweite Bild neu gezeichnet, wenn sich im Licht etwas bewegt, sonst jedes sechste: im Mittel rund halb so viele Aufrufe. Geprüft und verworfen: ruhende Weltmatrizen (0,60 ms mit und ohne).

| Verfahren | Stand |
|---|---|
| Frustum Culling | vorhanden für Gebäude, Autos, Zombies, neu für den Boden |
| Backface Culling | vorhanden, doppelseitig nur wo die Modelle es brauchen |
| Chunk Loading | vorhanden, 20-m-Zellen |
| LOD | vorhanden für Zombies. Nach Entfernung bringt es sonst nichts: Die isometrische Kamera sieht alles gleich groß |
| GPU Instancing | vorhanden für Bäume, Gras, Autos, Horde |
| Mipmapping, Texturatlas | vorhanden |
| Object Pooling | vorhanden für Blut, Funken, Geschosse, neu für Körperteile |
| Sichtweite und Nebel | vorhanden, die Kamera begrenzt die Sicht ohnehin |
| Occlusion Culling | lohnt nicht: von schräg oben verdeckt kaum etwas ganze Objekte, die Prüfung kostet mehr |
| Billboards | lohnt nicht: keine Ferne, flache Bäume fielen sofort auf |
| Baked Lighting | passt nicht zu Tageszeit, Taschenlampe und Feuer |

## Version 28: Inventar mit Figur und Kacheln, Kleidung

**Inventar** (`bag.js`). Links die Figur in 3D, rechts Kacheln für Waffen, Kleidung, Materialien und Baupläne. Solange die Seite offen ist, zeichnet der Haupt-Renderer nur diese kleine Bühne auf die Spielfläche und die Welt ruht. Es gibt also keinen zweiten WebGL-Kontext und keine doppelten Texturen. Jede Kachel zeigt ein echtes Modell, einmal vom selben Renderer fotografiert (`photo`, `snap`), bei Kleidung einen Ausschnitt der Figur. Pfeiltasten und Steuerkreuz springen zur optisch nächsten Kachel (`Bag.move`).

**Eigene Modelle für Kacheln.** `Autos.D[id]` ersetzt das eingebaute Modell ohne weitere Änderung. Namen: `metal`, `tape`, `tech`, `chem`, `silencer`, `drum`, `quick`, `dragon`, `blade`, `vest`, `ram`, `lure`, dazu `helmet` und `goggles` an der Figur. Weg: GLB durch `art/autos/prep.py` und `pack.py`, die Namen dort eintragen.

**Kleidung** (`wear.js`). Die Figur ist ein Modell mit einer Textur. Mütze, Jacke, Hose, Rucksack, Armbinde und Sturmhaube färbt der Shader ein: Er erkennt das Kleidungsstück an seiner Farbe und an der Höhe auf dem ruhenden Körper (`vRest`), Falten und Schnee bleiben. Die jeweils erste Wahl ist das unveränderte Original. Helm und Skibrille hängen am Kopfknochen, die Schutzweste ist die nach außen geschobene Brust des Modells und erscheint, sobald sie gebaut ist. Neue Farbe: ein Eintrag in `SLOTS`. Spielstand in `player.wear` und `player.closet`. Anders geschnittene Kleidung braucht ein ganzes Figurenmodell wie die jetzige Figur (`art/zombie/prep.py`).

## Version 29: Flüssig auf dem Handy, Rucksack mit Fächern

**Ursache des Einbruchs beim Laufen.** Jeder Fußabdruck (Spieler und jeder Infizierte) schickte die ganze Spurenkarte von 768 × 768 Texeln neu an die Grafikkarte, 2,4 MB. Dazu zeichnete `NightLights.due` unter 45 Bildern pro Sekunde alle Lampenschatten in jedem Bild: Wurde das Handy langsam, bekam es mehr Arbeit. Und die Kachelauswahl des Bodens aus Version 27 schickte bei jeder Verschiebung 2,2 MB Index.

**Jetzt.** Die Spurenkarte ist ringförmig: Eine 8-m-Kachel liegt immer an derselben Stelle (Nummer modulo 6), `Snowpack.flush` überträgt nur geänderte Kacheln zu je 64 KB, am Handy höchstens jedes zweite Bild. Der Bodenindex ist fest und nach Bildtiefe sortiert, `land.view` wählt nur einen Abschnitt. Am Handy wechseln sich Himmelsschatten (gerade Bilder) und je eine Lampe (ungerade) ab, die Kontaktkarte wird halb so oft gerechnet. Reicht gröbere Auflösung nicht (unter 40 Bilder pro Sekunde) oder steht die Grafik auf „Niedrig“, gilt `v.lean`: Lampenschatten noch seltener, halb so viel Gras. Gemessen im Handyprofil beim Laufen auf der Straße: Texturdaten 210.000 → 31.000 Texel je Bild, Zeichenaufrufe 727 → 435, Dreiecke 1,49 → 0,96 Mio.

**Regel:** Nie `needsUpdate` auf einer großen Textur oder einem großen Puffer im Spielbetrieb. Nie mehr Arbeit, wenn das Bild langsamer wird.

**Rucksack** (`pack.js`). Vier Spalten, vier bis sechs Reihen. Die Mengen stehen weiter in `player.frag`, `molotov` und `mats`, `player.pack` hält nur die Lage der Stapel, `Pack.sync` gleicht beides ab. Zugang nur über `Pack.add` und `Pack.take`. Reste am Fundort stehen in `player.left`, Abgelegtes in `player.sacks`. Lockwecker, Kleiderwahl und Kleiderfunde sind wieder entfernt (Stand davor: Commit 41b92ad), `wear.js` enthält nur noch die Schutzweste.

## Version 30: Version des Nutzers als Grundlage, Funken, Spuren, Steuerungsseite

**Grundlage** ist `Frostwache-Realismus.html` des Nutzers: neue Gangarten, Sprung, Rolle und Wurf (actors.js, climb.js, toss.js), Verhalten der Infizierten (`InfectedActs` in play.js, swarm.js), frei verschiebbare Touch-Tasten (`TouchLayout` in settings.js), Grafikprofile und Export/Import des Spielstands (`StoryFiles` in play.js).

**Funken** (fx.js). Eigener Topf `sys.ember`, damit sie keine Flammen verdrängen. Größe in `emit` auf 2,8 cm begrenzt, im Shader mindestens rund 1,5 Pixel Radius (vorher über 3, dadurch wirkten alle gleich groß und wie Kugeln). Farbe kühlt von Gelb über Orange nach Dunkelrot ab. Beim Auflösen steigen sie von den Gliedmaßen auf (`Materials.dissolve`), das Muster ist feiner.

**Schneespuren.** Das Fenster der Spurenkarte rückt in Schritten von 8 m nach. Die Shader blendeten an seinem Rand aus, also sprang die Kante beim Weiterrücken um 8 m und sichtbare Spuren verschwanden in einem Bild. Jetzt zählt der Abstand zum Spieler, und das Fenster ist größer: 96 m, am Handy 64 m (`new Snowpack(12|8)`, Uniform `packSpan`). `cell` gibt nur noch die am längsten nicht gesehene Kachel auf. Das Zuschneien selbst (`drift`) ist unverändert.

**Steuerungsseite** (controls.js). Gezeichneter PS5- oder Xbox-Controller, Linien zu jeder Funktion, zu Fuß und im Auto, dazu Tastatur und Touch. Neue Tastenbelegung: `FOOT`, `RIDE` und `KEYS` dort anpassen. Mit Controller in der Hand leuchtet der gedrückte Knopf auf. Ersetzt die Liste im Pausemenü. Der Punkt „Karte“ im Pausemenü ist entfernt, M, ↑ und die Minikarte öffnen sie weiter.

## Version 31: Dezente Hinweise, umherwandernde Zombies, Controller als Umriss

**Hinweise** (`hint()` in play.js). Eine kleine weiße Taste und ein Wort, an den Gegenstand projiziert (`--x`, `--y` an `#enter`). Bei Fahrzeugen erst unter 1,5 m Abstand zur Karosserie, E wirkt wie bisher auch etwas weiter. Auf dem Handy bleibt die verschiebbare Taste, nur schlanker.

**Durchsuchbare Autos.** `Loot.full`: jedes Auto mit Alarmanlage und etwa 30 Prozent der übrigen, fest je Auto.

**Alarm.** Lärm zieht an, aber wer den Spieler sieht (bei jedem Nachdenken geprüft: 22 m, geduckt 6 m, Blickrichtung, freie Sicht), verfolgt ihn und behält ihn vier Sekunden im Auge (`e.eye`).

**Umherwandern** (`roam` in play.js). Ohne Ziel suchen Zombies nach Pausen einen freien Punkt in der Nähe, mit gut halbem Tempo und höchstens rund 18 m von ihrem Ausgangspunkt weg. Marschierende Horden und der Horde-Modus sind nicht betroffen.

**Werfen.** Weiße Punkte und ein dünner Kreis wie um die Figur; der Laser ruht beim Zielen.

**Steuerungsseite.** Controller nur aus Linien, je Knopf eine Zeile mit Symbol. L1 wechselt die Waffe und öffnet gehalten das Waffenrad, R1 schaltet die Taschenlampe.

## Version 32: Rolle statt Ausweichschritt

**Ablauf** (`dodge`, `rolling`, `tumbled` in play.js). 0,66 s, rund 3,5 m, danach kurze Pause (`DODGE_COOL` ab Beginn). Fast über die ganze Dauer unverwundbar. Schuss und Sprung während der Rolle warten in `player.after` bis zum Aufstehen. Kleine Infizierte im Weg fallen (`InfectedActs.fall`, im Horde-Modus `Swarm.shove`), Brocken bleiben stehen.

**Leitplanken.** Sperren mit `gap` haben unten Luft: `beneath()` misst den Weg darunter, die Rolle geht hindurch.

**Animation** (`somersault` in actors.js). Liegt über der normalen Bewegung: Hechtsprung, Rolle um eine schräge Achse über die Schulter, Aufstehen aus der Hocke. Die Hüfthöhe ergibt sich aus dem tiefsten Punkt des Körpers (`TOUCH`), deshalb sinkt nichts ein. `Snowpack.press` drückt eine flache Mulde.

## Version 33: Springer

**Wer springt.** Die Art `leaper` in `Horde.TYPES`: alle zehn Modelle (`MIX` in zombie.js), aschfahl eingefärbt (`tint`, `glow`). Zwei je Horde, ab dem dritten Tag drei. Einzeln nachts oder ab dem zweiten Tag, etwa jeder fünfte Läufer. Nicht im Horde-Modus mit 1500 Zombies.

**Ablauf** (leaper.js). `hunt` wählt immer nur einen: Er sprintet, faucht (`Voices.say(e,'leap')`) und springt aus vollem Lauf aus 3,4 bis 5,5 m Entfernung auf den Punkt, an dem der Spieler beim Absprung steht. Die anderen Springer lauern außer Reichweite. Er springt nicht auf Fahrzeuge, in Häuser, auf Dächer oder über parkende Autos hinweg.

**Zustand.** Er bleibt immer in `enemies`; solange `e.leap` gesetzt ist, führt ihn leaper.js, `hostiles` und `crowdLOD` lassen ihn aus. Schüsse, Granaten, Feuer und Radar treffen ihn deshalb wie jeden anderen. Stirbt er im Flug, behält die Ragdoll sein Tempo.

**Daneben.** Der Sturz ist eine Ragdoll mit zufälligem Drehimpuls (`fall`) und angezogenen Gliedern (`muscles`), jedes Mal anders. `b.grip` und `b.snow` in physics.js lassen ihn auf dem Schnee rutschen. Danach steht er aus Bauch- oder Rückenlage auf (`rise`, `getUp`).

**Festhalten.** Trifft er, liegt der Spieler unter ihm (`Leaper.held`) und hält ihn mit der Waffe auf Abstand, auch mit dem Axtstiel. Jeder Druck auf eine Aktionstaste, Maustaste, Controllertaste oder den Bildschirm füllt den Ring (`mash`, sechs bis acht schnelle Drücke), pro Sekunde kostet es 9 Leben, mit Weste die Hälfte. Der Tritt wirft ihn 3 bis 5 m weit, die Richtung bestimmt der Stick; wer dicht dabeisteht, fällt oder taumelt. Solange halten die anderen Abstand.

Test: `tests/leaper_browser.py`.

## Version 34: Treffer, Axtfolge, Absprung, Schneehügel, Fund als Hologramm

**Treffer** (hurt.js). `Hurt.zone` wählt die getroffene Stelle, seitliche Treffer gehen in die Schulter. `Hurt.hit` stößt gedämpfte Federn an (Kopf, Rumpf, Arme, Knie), `Hurt.pose` legt sie nach der normalen Animation auf das Skelett. Beintreffer lassen einknicken und einige Sekunden hinken, Rennende stürzen oft. `Hurt.fell` gibt denselben Stoß an die Ragdoll eines Getöteten weiter. Das alte Zurückzucken (`shock` in actors.js) läuft dabei nur zu einem Viertel mit.

**Axt.** Ein Schlag zieht 1 ab, der dritte einer Folge (`player.chain`, über den Kopf, `OVER` in actors.js) 2 und wirft Überlebende um. Ein normaler Zombie braucht drei Schläge, mit der geschliffenen Axt zwei. Zuschlagen im Sprung ergibt den Sprungangriff: 3 Schaden rundum, sobald die Füße aufkommen.

**Abspringen** (`bail` in play.js). Aussteigen über 2,6 m/s: Der Spieler rollt seitlich ab, ab 9 m/s kostet es etwas Gesundheit. Das Auto (`car.loose`) rollt in `coast` allein aus und überfährt, was im Weg steht.

**Tote.** Statt des Auflösens legt sich Schnee auf die Körper (`Materials.bury`), darunter sinken sie ein, `Mounds` (hurt.js, eine Instanz-Mesh) zeichnet die Wehe, die am Ende verstreicht. In Häusern bleiben sie liegen, bis niemand hinsieht.

**Fund** (trove.js). Nach dem Durchsuchen schwebt ein Raster über Auto oder Schrank, das Spiel läuft weiter. 2 Fächer bei den kleinsten Autos, 4 bei Limousinen, 6 bei SUV, Pick-up und Transporter, 8 bei Bus und Lkw. Klick, E oder ✕ nimmt ein Teil, R oder □ alles. ○, Esc, ein Klick daneben oder Weggehen schließt. Der Rest bleibt in `player.left`.

**Rucksack** (pack.js). Raster 6 × 5, je Ausbau eine Reihe mehr. Jede Art hat eine Form (`w`, `h`) und lässt sich drehen (`r`). `Pack.move` räumt um, was im Weg liegt, oder lehnt ab. Alte Spielstände werden neu gepackt; was nicht passt, liegt in einem Beutel zu Füßen.

**Weg:** Kompass oben. **Tastenleiste:** nur noch An oder Aus (`help`), anfangs aus.

Tests: `tests/combat_browser.py`, `tests/trove_browser.py`.

## Version 35: Inventar im feinen Raster, Möbel in Häusern und Mall

- **Rucksack** (`pack.js`): 12 Fächer breit, 8 Reihen, jeder größere Rucksack bringt zwei Reihen mehr (höchstens 12 × 12; die gesperrten Reihen sind auf großen Bildschirmen dunkel zu sehen). Waffen belegen 4 × 2 Fächer, Schrott 2 × 2, Elektronik 2 × 1, Chemikalien und Molotows 1 × 2, Granaten und Klebeband 1 × 1. `player.shapes` = 2; ältere Spielstände werden neu gepackt, Überzähliges liegt in einem Beutel neben der Figur.
- **Seite** (`bag.js`): Neben der Figur stehen die Waffen als Kacheln (`[data-gun]`), ein Druck nimmt sie in die Hand. Die Baupläne sitzen als Rad am rechten Rand und fahren bei Maus, Fokus oder Tippen herein; der erste Tipp baut noch nichts.
- **Fund** (`trove.js`): dasselbe Raster, flach über dem Auto oder Schrank: 3 × 2, 3 × 3, 4 × 3, 4 × 4 oder 6 × 4 Fächer, je nach Größe.
- **Möbel** (`home-data.js`): 16 Modelle des Nutzers, mit `art/autos/prep.py` von zusammen 1,1 GB auf 2,9 MB verkleinert, gepackt mit `python3 pack.py <Ordner> home`. `Interiors.make` stellt in jedes Haus Sofa, Sessel, Stühle und Pflanzen; welche, hängt von der Nummer des Hauses ab. In der Mall setzt `Autos.set` Kassen, Einkaufswagen, Kartenautomaten, Sitzgruppen und Pflanzen als Instanzen.
- **Behoben:** Das Lagerfeuer auf dem Dach der Mall schien durch die Decke in den Brunnen.

## Version 36: Inventar und Fund neu gestaltet

- **Szene** (`bag.js`, `build`, `sky`): Die Figur steht nachts im Schnee neben einer flackernden Laterne, dahinter Tannen im Nebel und fallende Flocken. Die Seite nutzt eigene Filmkurve (`film`, ACES); danach gilt wieder die Einstellung der Spielwelt.
- **Fotos** (`snap`): Jedes Modell wird einmal vor Schwarz und einmal vor Weiß gerendert. Aus dem Unterschied entsteht ein freigestelltes Bild mit weichem Schatten, das seine Kachel ausfüllt. Eine kleine Umgebung aus Leuchtflächen (`PMREMGenerator`) gibt Metall und Lack Spiegelungen.
- **Modelle:** Schrott, Klebeband, Elektronik, Chemikalien und alle Umbauten sind neu gebaut, mit gerundeten Kanten und gezeichneten Oberflächen (`sheet`).
- **Betrachter** (`inspect`, `#bagLook`): Das Ausgewählte dreht sich rechts in 3D. Darunter stehen Name, Beschreibung, bei Waffen Schaden, Tempo, Reichweite und Lautstärke (`STATS`), bei Umbauten die Kosten. „Bauen“ ist immer sichtbar.
- **Fund** (`trove.js`): dieselben Kacheln in einer Tafel über dem Auto oder Schrank. Funde erscheinen nacheinander und fliegen beim Nehmen zur Figur (`fly`).
- `prefers-reduced-motion` schaltet Flocken, Drehung und Flug ab.

## Version 37: Räume mit echten Oberflächen

Alle 65 Häuser und die Mall haben neue Einrichtung. Drei Bausteine teilen sich die Arbeit:

- **Oberflächen** (`game/assets/textures/rooms.webp`): zwölf Materialien (Holz, Leinen, Samt, Leder, Teppich, Putz, Terrazzo, Metall, Stein, Beton …) aus CC0-Quellen, als Helligkeit, Normale und Rauheit. `Room.finish(material)` in room.js legt sie räumlich auf jede Fläche. Welche Fläche was ist, steht je Eckpunkt im Attribut `surf`. In interiors.js wählt es `use('wood',achse)`, in `Props.Yard` (nur bei `fine`) `y.use(...)`.
- **Gegenstände** (`room-data.js`, erzeugt mit art/room: `fetch.py`, `kit.py bake`, `kit.py pack`): Modelle von Poly Haven, vereinfacht und auf zwei gemeinsame Bildtafeln gebacken. `Room.set(liste)` verschmilzt alles einer Zelle zu je einem Mesh pro Tafel. Glasteile fallen beim Backen weg.
- **Spuren und Licht**: `Room.stains` (Blut, Schleifspuren, Papier, Scherben, Laub), `Room.screens` (Rauschen, Testbild, Meldung, Filmstart), `Room.flicker` (Leuchtschilder), dazu Staub im Raum über `Room.frame`.

Die Möbel eines Hauses entstehen erst beim ersten Betreten (`Room.furnish`), nur die letzten drei Häuser bleiben im Speicher. Die Mall setzt nach dem Einrichten den Zufallszustand fest, damit der Parkplatz davor bleibt, wie er war. Der Christbaum ist die Tanne aus flora.js ohne ihre Schneepolster.

Nebenbei behoben: Das dunkle Lampenglas der Straßenlaternen schwebte tagsüber in geöffneten Häusern.

## Version 38: Pine Ridge Mall auf zwei Ebenen, Licht in Räumen

- **Aufbau** (`mall.js`): 100 × 68 m, siebzehn Bereiche als eigene Funktionen in `zones`. Ein Bereich zeichnet mit den Werkzeugen aus `tools()` (Wand, Regal, Rollladen, Schaufenster, Puppe, Lampe, Schild …) in lokalen Koordinaten. Beim Start läuft jeder Bereich nur trocken: Kollision, Fundorte und Lampen entstehen, Geometrie nicht. Wer sich nähert (`county.approach`), löst den echten Aufbau aus, ein Bereich je Bild (`hall.raise`).
- **Zwei Ebenen:** `hall.level(x,z)` liefert die Bodenhöhe über dem Hallenboden (0, Rampe oder 4,2 m). Es gibt je Punkt nur eine begehbare Höhe; die Galerie liegt hinten über den Schaufenstern, nicht über begehbarer Fläche. Alles, was Höhe braucht, nimmt `county.walkY`. Kollisionskörper mit `rail` sind Geländer: Der Spieler springt mit der Leertaste hinunter (climb.js), Infizierte fallen darüber (`leapRail`, `plunge` in play.js), Kugeln gehen darüber hinweg (`county.stops`).
- **Wege der Infizierten:** `Paths` in mall.js hält ein Wegfeld vom Spieler aus, damit sie Rolltreppen und Treppe finden.
- **Lichtkarte** (`glow.js`): Beim Betreten rechnet `Glow.prepare` je Raum eine kleine Karte aus Lampen, Wänden und Möbeln: Dauerlicht und Verschattung in einer Textur, Neon, Notlicht und Himmelslicht in der zweiten. Der Shader liest nur diese zwei Texturen, egal wie viele Lampen es gibt. So entstehen Kontaktschatten und dunkle Ecken ohne laufende Kosten. `Glow.shafts` zeichnet Lichtbahnen mit Staub, `Glow.cones` Lampenkegel, `Glow.mirror` den spiegelnden Boden.
- **Häuser:** `h.power` folgt fest aus dem Ort des Hauses: `on`, `tired` (flackert), `dark` oder `red` (Notlicht). Häuser ohne Strom haben auch außen dunkle Fenster (`Buildings.deadMat`). Laternen, die im geöffneten Raum ins Bild hängen würden, bekommen `lamp.veiled`.
- **Fund-IDs:** Alle 456 bisherigen Fundorte behalten ihre ID, 16 neue sind angehängt. Die Funde der Mall liegen an neuen Stellen.

## Version 39: Eine lebendigere Außenwelt

- **Fassaden** (`art/facades.py`, `facades.webp`, houses.js, materials.js): lackierte Bretter, Zedernschindeln, roter und geschlämmter Backstein, Putz mit abgeplatzten Stellen, Bruchstein am Sockel. Acht CC0-Materialien von Poly Haven als Texturfeld mit Farbe, Relief und Rauheit; auf dem Handy in halber Größe. Regenspuren, Spritzwasser und Reif kommen im Shader dazu. Manche hohen Häuser stehen auf einem gemauerten Erdgeschoss, Mauerwerk hat Eckquader.
- **Schnee und Eis** (houses.js, terrain.js): Verwehungen an Haus- und Ladenwänden als eigene Form, gefrorene Pfützen mit Rissen in Straßen und vereiste Ränder. Das Fahrverhalten bleibt gleich.
- **Wind** (wild.js): Zeitungen, Flugblätter und Tüten wehen über Straßen, bleiben liegen und werden von Böen oder Autos wieder aufgewirbelt. Stromleitungen schwingen im Shader, Ampeln und Straßenschilder an zwei Kreuzungen und die Ladenschilder in Millbrook an Gelenken, Verkehrsschilder zittern am Pfosten.
- **Gullydeckel**: 24 Stück in Pinebrook und Millbrook mit Dampf, der nachts das Licht der Laternen annimmt.
- **Tiere**: Krähen sitzen auf Masten und am Boden und fliegen bei lauten Schüssen, Explosionen oder Annäherung auf (nicht beim Schalldämpfer). Bis zu drei Rehe äsen selten im Wald und flüchten im Galopp mit Spuren im Schnee. Beide lassen sich weder verletzen noch einsammeln.
- **Orte**: drei Evakuierungsstellen (Feldbetten, Warteschlangen, Vermisstentafel, Gepäck) und acht Lager mit Zelten, Schlafsäcken und erloschenen Feuern, dazu 12 neue Funde.
- **Autos** (hinges.js): ein Teil der verlassenen Wagen hat offene Türen, Kofferräume, Heckklappen oder Ladeklappen, aus den vorhandenen Modellen geschnitten.

## Version 40: Echte Pfützen und Rehe

- **Pfützen** (terrain.js, atmosphere.js): Das Wasser sammelt sich am Bordstein und in den Fahrspuren, die Kante läuft zwischen den Körnern des Asphalts, außen herum ist die Straße feucht. Klares Eis zeigt den Boden und wird zur Tiefe hin dunkel, am Ufer liegen helle Kruste und Luftbänder. Im letzten Bilddurchgang spiegeln die Pfützen, was darüber steht: Autos, Häuser, Laternen, Figuren, sonst den Himmel. Das kostet nur an Pfützen Rechenzeit; auf dem Handy mit weniger Schritten.
- **Rehe** (`art/deer.py`, `deer-data.js`, `deer.webp`, wild.js): Hirsch und Ricke als geriggte Modelle mit Fell-Texturen (OpenGameArt, CC0), dazu ein Jungtier. Äsen, Umsehen und Galopp sind die Animationen der Modelle, weich ineinander gemischt. Das Fell ist zum Winter hin entsättigt.
- Der Dampf über den Gullys hat kein Rautenmuster mehr.

## Version 41: Verlassene Häuser und Infizierte, die warten

- **Kein Strom** (houses.js, county.js, places.js, props.js, interiors.js): Fenster, Lichterketten, Verandalampen, Läden, Tankstellen, Scheunen und Bildschirme sind aus, kein Schornstein raucht mehr. Die Scheiben sind dunkles Glas, in dem sich Laternen und Taschenlampe spiegeln. Innen bleiben Mond- oder Tageslicht durch die Fenster und die Taschenlampe. Straßenlaternen, Feuer und die Notbeleuchtung der Mall leuchten weiter.
- **Gullys** (wild.js): flacher, langsamer Nebel, der aus dem Deckel quillt und etwa kniehoch über die Straße kriecht, statt einer Dampfsäule.
- **Schläfer** (lurk.js): sechs Szenen an festen Orten.
  - An Wänden zusammengesunken: in Häusern, außen an Hauswänden, in der Mall. Sie wachen von Schritten, Schüssen oder der Taschenlampe im Gesicht auf und stemmen sich hoch.
  - Scheinbar tot unter dem Esstisch: reagiert nicht auf Lärm, erst auf Nähe oder wenn man gerade vorbei ist, und zieht sich dann hervor.
  - Vor Schaufenstern: schlägt mit den Fäusten gegen die Scheibe, man hört es, blutige Handabdrücke bleiben.
  - Über einem Körper kauernd: frisst, hebt den Kopf, steht auf.
  - Aus dunklen Zimmern: steht hinten im Haus und kommt kurz nach dem Eintreten.
  - Eingefroren im Schnee: mitten im Schritt erstarrt, manche bis zur Hüfte eingeschneit. Ein Teil taut auf, wenn man nah herankommt, die übrigen sind tot. Treffer lassen Eis splittern.
- Wer geduckt ohne Licht schleicht, kommt an den meisten vorbei. Schläfer erscheinen nie im Bild, fehlen auf der Karte, zählen nicht zur Menge und sind je Ort einmal am Tag da. Auf dem Handy sind höchstens sechs zugleich in der Nähe, sonst zwölf.

## Version 42: Hügel, Felswände und das Ende der Karte

- **Relief** (terrain.js, `Relief`): Rund um Städte, Straßen, Fluss und See erheben sich bis zu 50 m hohe Hügel, nach Westen, Norden und Süden die Berge. Die Hänge zur Kamera hin sind steil und felsig, die abgewandten flach, damit die Figur nie hinter dem Boden verschwindet. Die Straßen sind in die Hänge eingeebnet. Bergauf gehen Figur und Infizierte langsamer, Autos spüren die Steigung.
- **Feuerwachturm** (borders.js, stairs.js): Die acht Treppen führen Stufe für Stufe hinauf, frei begehbar. Oben gibt es den weiten Blick, eine kleine Wachstube und einen Fund. Infizierte steigen einzeln hintereinander nach. Alte Spielstände auf dem Turm bleiben oben.
- **Kartenrand** (borders.js): Die Autobahn endet im Westen und Norden an gesperrten Tunneln, in deren Röhren die Autoschlange verschwindet (nicht betretbar). Im Süden steht eine Militärsperre aus Containern, Panzersperren und Stacheldraht, die Bahn liegt unter Felsstürzen, dazwischen verläuft der Zaun des Sperrgebiets.
- **Oberflächen** (`art/ground.py`, `ground.webp`, terrain.js, materials.js): zehn CC0-Materialien von Poly Haven mit Farbe, Relief, Rauheit und Höhe: geschichtete Felswand, Bruchgestein, rissiger und grober Asphalt, Schnee, Schotter, fleckiger Beton, verwittertes Holz, Containerblech und Rost. Schnee liegt nach der Höhenkarte auf Kanten und in Fugen, am Straßenrand liegt Schotter. Zwei Ausschnitte der Felswand treffen sich an den Fugen, damit sich nichts wiederholt. Requisiten wissen über das Attribut `earth`, ob sie aus Stein, Beton oder Holz sind und wie die Maserung läuft. Auf dem Handy halbe Größe.
- **Fund-IDs:** Alle bisherigen Fundorte behalten ihre ID.

## Version 52: Kapitel 3 mit echten Modellen und Materialien

- **Oberflächen:** zwölf fotografierte Materialien (abgeplatzter Putz, Ölsockel, Fliesen, Betonplatten, rissiger Boden, Riffelblech, Rost) mit Relief und Rauheit; Laufspuren, Rost, fehlende Fliesen und nasse Stellen rechnet der Shader dazu.
- **Gegenstände:** rund 60 freie Modelle statt gebauter Kisten und Zylinder: Rohre mit Flanschen, Schaltschränke, Kompressoren, Fässer, Bettgestelle, Regale, Werkzeug, Kanäle, Rolltore, Kartons.
- **Selbst modelliert**, weil es nichts Freies gab: Lüfter mit Gehäuse, Stahltür, Handrad, Hebelschalter, bezogene Betten.
- **Familie:** Figuren aus MakeHuman, die Decke ist als Stoff über die Kinder gefallen. Keine Wunden zu sehen.
- **Lampen** etwas kräftiger, Lücke am oberen Ende der Treppe geschlossen.

## Version 51: Kapitel 3, „Die Kreidepfeile“

- **Strecke:** rund 210 m Wartungsgänge hinter dem Notausgang: Dampf aus geplatzten Rohren (Ventil im Schaltraum), überfluteter Pumpenraum, Schutzraum der Familie, Lüfterhalle, Treppe, letzter Raum. Fünf Speicherpunkte, zwei neue Zettel von Claire.
- **Wasser:** bremst die Schritte, plätschert, schlägt Ringe und ist für Schlafende weiter zu hören, außer man schleicht.
- **Lüfterhalle:** Der Hebel gibt Strom. Licht und Sirene gehen an, die Rolltore auf, 40 Sekunden lang kommen sie von zwei Seiten, bis der Lüfter steht. Solange er dreht, tötet er Infizierte und verletzt den Spieler.
- **Ende:** Claire, Ben und Lucy liegen vor der letzten Tür, ihr fehlte nur der Strom, den der Spieler gerade eingeschaltet hat.
- **Grundriss:** Wände, Kollision, schwarzer Fels und Schattenkörper werden aus einer Liste von Rechtecken erzeugt.
- **Geräusche:** acht freie Aufnahmen (CC0) von freesound.org, siehe game/assets/sounds/LICENSE.txt.
- **Prüfung:** shaft.cjs läuft den ganzen Weg ab, sucht Lücken in den Wänden und spielt Kampf, Ende und Speicherstände durch; story_browser.py bedient das Kapitel mit Tasten.

## Version 50: Blut nach allen Seiten, freie Schüsse im Tunnel

- **Blut:** Ein Fächer von Blicken rund um den Getroffenen (`around`) sucht Autos, Wände und Zäune auf jeder Höhe und setzt dort Spritzer; dazu pulsierende Fontänen (`jet`), rote Fußabdrücke nach dem Gang durch Lachen, 4.200 statt 1.100 Flecken, die 7 bis 15 Minuten bleiben. Nur geänderte Stellen der Puffer gehen an die Grafikkarte.
- **Tunnel:** Auf einem Auto bleibt die Halle sichtbar. Die Autos des Staus haben ihr gemessenes Profil, Schüsse gehen über Hauben und Limousinendächer hinweg, auch während der Verfolgung.

## Version 49: Pistole, Munition, Nebel auf dem Gelände, mehr Blut

- **Waffen in der Story:** Kapitel 1 beginnt mit Axt und Pistole mit 15 Schuss. Schachteln mit Munition fallen von Infizierten (rund 30 %, bei fast leerer Waffe rund 60 %), die Schrotflinte liegt am Armeeposten vor dem Tunnel. Das freie Spiel behält unbegrenzte Reserve.
- **Schüsse und Höhe:** Jedes Hindernis hat eine Höhe. Über Leitplanken, Betonteiler, Zäune, Sofas, Tische, Feuerstellen und Motorhauben gehen Schüsse hinweg, Wände halten sie auf.
- **Bodennebel:** Eine Höhenkarte mit 64 × 64 Punkten im Abstand von 2,5 m, geglättet und um die Kamera gelegt, bestimmt, wo der Nebel liegt. Er sammelt sich in Senken und wirbelt an den letzten Schritten der Figur auf. In der Story zieht er über 38 s auf.
- **Schneefall:** Das Volumen der Flocken wächst mit Bildformat und Kamerahöhe.
- **Tunnel:** Springen auf Autos wie draußen, Nebelschwaden, am Ende dichter Rauch mit durchscheinendem Ausgang statt Feuer. Hinter der geschlossenen Tür ist nur noch die Kammer zu sehen.
- **Horde:** Sechs Laufstile, vier Flughaltungen, vier von zehn klettern über ein Auto, statt es zu überspringen, manche stürzen bei der Landung.
- **Blut:** Spritzer mit Läufern an Wänden, Autos und Zäunen, Flecken auf Hauben, Blut am eigenen Wagen, liegende Fetzen, größere Lachen.
- **Geräusche:** Radio mit Bandbegrenzung, Übersteuerung, Rauschen, Knacken, Aussetzern und Senderwahl; neue Krähen, Flügelschläge und Pistole (art/sounds/birds_radio.py).

## Version 48: Studiologo, Welle im Tunnel, Auffahrt

Vor dem Startbildschirm läuft die Animation des Studios BitCap: ein weißer Tropfen wächst, teilt sich, blinzelt mit den Augen des Capybaras, springt, schiebt die Buchstaben hoch und wird zum Kopf des Capybaras. Die Tropfen sind Abstandsfelder, die ineinanderlaufen (Umriss per Marching Squares), die Endform sind die nachgezeichneten Vektorpfade des Logos. Sie kommt einmal pro Besuch und lässt sich mit jeder Taste überspringen.

**Horde im Tunnel.** Alle Verfolger benutzen jetzt die Laufbewegung mit längeren Schritten statt schnellerer Füße. Hindernisse bis 2,75 m überspringen sie aus vollem Lauf: Absprung nach Höhe der Kante, Flug mit fester Geschwindigkeit, Landung mit Stauchen; am Ende eines Dachs springen sie weiter zum nächsten. Ein Teil springt zu kurz und zieht sich hoch. Zu hören sind nur noch die vorhandenen Zombie-Aufnahmen.

**Auffahrt in Kapitel 1.** Der umgekippte LKW liegt vor der falschen Rampe, Autos bilden links und rechts zwei Reihen bis zur Autobahn.

## Version 47: Eröffnung ohne Bruch, unsichtbarer Rand, neue Geräusche, Kapitel 2

- **Eröffnung:** Fahrt, Ausweichen, Überschlag und Aussteigen laufen als eine Szene ab. Weg und Richtung sind geglättet, der Überschlag übernimmt Tempo und Drehung aus dem Schleudern. E überspringt bis nach dem Unfall.
- **Rand:** Keine Zäune mehr. `Story.wall` hält nur den Spieler auf und lässt ihn am Rand entlanggleiten; Zombies kommen auch von außerhalb. Die andere Fahrbahn versperrt ein umgekippter Lastwagen. Zur Mitte hin werden die Gruppen größer, auf der Autobahn zieht Bodennebel auf.
- **Geräusche:** 34 neue Aufnahmen für Waffen, Schritte, Treffer, Unfall, Motor, Wind und Tunnel. Zombiestimmen werden mit der Entfernung leiser und dumpfer, auch während sie laufen. Im Tunnel liegt ein Hall auf allem.
- **Kapitel 2:** 566 m Tunnel bis zum Notausgang. In der Mitte fällt das Licht Abschnitt für Abschnitt aus, dann kommen am PC 1150 Infizierte (am Handy 450) von hinten. Das Wegfeld der Horde rechnet dafür auf einem langen Gitter statt auf dem Quadrat der Arena. Ihr Tempo hängt vom Abstand ab, damit sie nah bleiben und die Flucht trotzdem gelingt.
- **Tunnelwände:** Fliesen, nasser Beton, Putz und Asphalt sind Fotomaterialien von Poly Haven (CC0). Ruß, Wasserläufe, Rost, abgefallene Fliesen, Öl und Pfützen rechnet der Shader aus dem Ort, deshalb wiederholt sich nichts sichtbar.

## Version 46: Story-Modus, Kapitel 1

- **Eröffnung:** Der Jeep fährt von selbst durch den Schneefall, im Radio läuft der Funkspruch (`radio.mp3`, mit künstlicher Stimme erzeugt, Untertitel nach Zeitmarken). Danach lenkt der Spieler selbst. Überspringen mit E, Enter, Klick oder A.
- **Unfall:** Ein Zombie steht auf der Straße. Geskriptetes Ausweichen, dann `Flip.tumble`: eine volle Rolle, der Jeep bleibt immer auf der Seite liegen. Ab hier geht es zu Fuß weiter.
- **Strecke:** rund 800 m von der Main Street über die Auffahrt und die verstopfte Interstate 95 bis zum Moose-Ridge-Tunnel. Schneezäune, Betonsperren, Leitplanken und Schneehaufen schließen die Seiten. Brennende Tonnen zeigen den Weg.
- **Gegner:** zehn Gruppen mit höchstens vier Zombies, sie entstehen außerhalb des Bildes. Fünf Speicherpunkte; nach dem Tod geht es am letzten weiter.
- **Tagebuch:** zwei Zettel von Claire (Handschrift Caveat, OFL), nachlesbar in der Pause. Fußspuren einer Erwachsenen und zweier Kinder und ein gelber Kreidepfeil führen zum Tunnel.
- **Getrennt vom freien Spiel:** eigener Spielstand, eigene Uhrzeit und eigenes Wetter.
- **Prüfung:** story.cjs fährt und läuft das ganze Kapitel ab und sucht nach Lücken in den Zäunen, story_browser.py bedient es mit Maus und Tasten.

## Version 45: Hütte, Jeep, Überschläge und ein Schnee für alles

- **Start:** Eine Blockhütte steht allein am westlichen Rand von Pinebrook, davor ein Jeep. `County.cabin()` baut sie als Letztes, damit alte Spielstände gültig bleiben. Der Pickup steht weiter in der Stadt.
- **Haustür:** Die Figur geht sichtbar durch die Tür. Das Haus löst sich vom First nach unten auf, Kamera, Licht und Nebel gleiten mit (`County.ease`, `stepIn`). Die Einrichtung wird geladen, bevor man an der Tür ist.
- **Überschläge** (flip.js): Körper in der Querebene mit Höhe, Rollwinkel und acht Kontaktpunkten. Auslöser sind seitliches Rutschen in den Schnee, steile Böschungen, ein Rammstoß in die Flanke, ein schräger Frontalaufprall und Explosionen. Lenken oder Gas richtet den Wagen wieder auf, von außen „Aufrichten“. Kurven auf der Straße lösen nie einen Überschlag aus.
- **Schnee:** Verwehungen, Dächer, Autos, Zäune und Kisten haben dasselbe fotografierte Relief wie der Boden. Die Verwehungen an den Häusern sind flacher und laufen weich aus.
- **Oberflächen:** Laternen aus verzinktem Stahl mit Rost, Strommasten aus Holz mit Bändern und Steigeisen, Holzmaserung unter der Farbe von Zäunen, Veranden und Fensterrahmen.

## Version 44: Klippen, Eis und flüssigeres Bild

- **Klippen** (`Cliffs` in terrain.js): ein Bit je Quadratmeter, gebaut aus derselben Höhenkarte wie das Bild. Steiler als `LIMIT` ist für Figur, Zombies und Autos eine Wand; hinunterspringen geht nicht. Steile Hänge sind in `Relief.at` zu Stufen aus Fels gebrochen. Straßen und alle Orte bleiben erreichbar.
- **Feste Körper:** Felsbrocken, Tunnel- und Bahnfelsen, Pfeiler der Mall. `County.crates()` läuft als Letztes und macht jede Kiste im Freien fest, der niemand einen Kollisionskörper gab (`Yard.boxes`).
- **Eis:** fotografiertes Eis (ambientCG Ice003, CC0) in zwei Größen, leichte Spiegelung; die Figur rutscht auf dem Moose Lake (`ice` in `walk`).
- **Räder:** `trueWheel` in autos.js schneidet die heile untere Hälfte des gescannten Rades aus, macht sie rund und spiegelt sie nach oben. Vorher drehten sich Reste der Radkästen mit.
- **Offene Türen:** der Innenraum folgt der Kabine; die dunkle Füllung ist nur noch von innen zu sehen. **Tunnel:** 15 m begehbar aussehende Röhre hinter jedem Portal, der Eingang bleibt versperrt.
- **Waffen:** kein Rauch an der Mündung, kleinere Hülsen mit dünnem Rauchfaden. Das Sturmgewehr trennt gelegentlich ein einzelnes Körperteil ab, die Schrotflinte lässt Zombies auf kurze Entfernung manchmal zerplatzen (`Limbs.burst`). Mehr Springer.
- **Sonnenstrahlen** (atmosphere.js, `rays`, nur PC): zehn Blicke in die Schattenkarte je Bildpunkt in halber Auflösung, stärker bei Nebel und tiefer Sonne. Der Bodennebel richtet sich nach dem Boden (`fogLevel`), nicht nach der springenden Figur.
- **Kein Zucken mehr:** Die Schattenkarte deckt das ganze Bild ab, die Bodengitter gehen weich ineinander über, und das zurückgeworfene Licht trifft die Tiefenkarte genau auf einem Bildpunkt (vorher wanderten feine Querstreifen über den Schnee).
- **Leistung:** Der Boden ist der teuerste Teil des Bildes. Abseits der Straßen wird nichts mehr von der Fahrbahn berechnet, das innere Bodengitter hat weniger Punkte, Ultra rechnet mit 1,2-facher Auflösung und senkt sie bei Bedarf selbst, bei großen Bildern genügt zweifache Kantenglättung.

## Version 43: Grafik-Update

- **Echte Oberflächen für alle Modelle** (`art/skin/bake.py`, `skin-data.js`, `skin.js`): Relief, Rauheit und Metall der hochaufgelösten Originale sind auf die Spielmodelle übertragen: Figur (1024), Gewehr (1024), Schrotflinte (768), Fahrzeuge, Züge und Flugzeug (640–768), zehn Zombies (512), Möbel und Pflanzen (384). Eine Textur je Modell: Normale x/y, Rauheit, Metall. Handys laden die halbe Größe.
- **Figur:** 14.000 Dreiecke und ein Farbbild mit 2048 Pixeln.
- **Spiegelung der Umgebung:** Alles Glänzende spiegelt Schnee, Horizont und Himmel, berechnet aus dem Himmelslicht. Tag, Nacht, Wetter und Innenräume stimmen damit von selbst.
- **Zurückgeworfenes Licht** (atmosphere.js, nur PC): zwölf Blicke um jeden Punkt in halber Auflösung, über 4 x 4 Pixel geglättet. Ecken und Unterseiten werden dunkler, farbige Flächen färben ihre Nachbarn.
- **Sonnenschatten** mit 4096 statt 2048 Punkten am PC und breiterem weichem Rand.
- **Bild:** klarere Luft bei Sonne, kühlere Schatten, wärmere Sonne, Kontrast wie Film, Schärfe für feine Strukturen, weniger Unschärfe am Bildrand. Dunkle Bildteile bleiben vom Kontrast unberührt, damit Zombies nachts zu sehen sind.
- **Schnee:** mehr Kristalle, dunklere Tiefe und schärfere Wände in Spuren.
- **Einfarbiges:** Lack mit Abplatzern, Eisen und Glas draußen (`ground.webp`); `Room.wrap` gibt Weste, Trümmern, Fässern, abgetrennten Körperteilen und Gegenständen im Inventar Stoff, Leder oder Metall.
- **Grafikprofil Ultra** (nur PC): 1,4-fache Bildauflösung (seit Version 44 1,2-fach). Wird das Bild im automatischen Modus zu langsam, fallen erst die Auflösung, dann das zurückgeworfene Licht und die feinen Schatten weg.
