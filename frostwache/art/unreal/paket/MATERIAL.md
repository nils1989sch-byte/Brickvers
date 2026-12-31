# Rohdaten

Alles in `Rohdaten/`. Die Dateien sind aus den Originalen des Nutzers verkleinert. Die großen Originale (GLB von Meshy, 30 bis 290 MB)
hat der Nutzer noch, falls ein Modell mehr Details braucht.

## Figuren (`Figuren/`)
`hero` ist der Spieler (40.000 Dreiecke), dazu zehn Zombies (bis 30.000): walker, flannel, leather, prisoner, teen, heavy, tank, officer, infantry, camo.

- **Alle elf teilen dasselbe Skelett** mit exakt gleicher A-Haltung. Eine Animation passt also auf alle. Beim ersten Import ein Skelett anlegen, bei den anderen dieses auswählen.
- Knochennamen wie beim Unreal-Mannequin (pelvis, spine_01 bis spine_03, neck_01, head, clavicle, upperarm, lowerarm, hand, thigh, calf, foot, ball, jeweils _l und _r), aber **weniger Knochen**: keine Finger, keine Twist-Knochen. Die Achsen der Knochen weichen vom Mannequin ab, deshalb Animationen über IK Rig und IK Retargeter übertragen, nicht einfach das Skelett tauschen.
- Animationen liegen nicht bei. Quellen: Epics kostenlose Pakete (z. B. Game Animation Sample) und Mixamo für Zombies. Bei Mixamo lässt sich `SK_walker.fbx` hochladen.
- Der Spieler hat die Hände leer. Waffen an einen Socket von `hand_r`, die linke Hand per IK an den Vorderschaft.
- Der Spieler trägt Winterkleidung mit Schneeresten. Auf der Wiese stört das vielleicht, den Nutzer fragen.

## Waffen (`Waffen/`)
rifle, pistol, shotgun, axe, frag, molotov, ammobox, shells. Der Drehpunkt liegt unten in der Mitte, nicht am Griff. Mündungen zeigen nach +X, die Schneide der Axt liegt am −X-Ende. Die Pistole hat bewusst 150.000 Dreiecke (sonst wird sie zackig), also mit Nanite importieren.

## Fahrzeuge (`Fahrzeuge/`)
pickup, classic, merc, scarlet, wagon, police, suv, van, bus, ambulance, army, humvee, plough. Vorn ist +X. Räder sind eigene Teile
(`Wheel_VL` vorn links, `VR`, `HL`, `HR`, bei drei Achsen auch `ML`, `MR`), Mitten und Radius stehen in `raeder.json`.
Es sind einfache Körper ohne Innenraum und ohne Skelett. Für Chaos Vehicles daraus ein kleines Skelett mit vier Radknochen bauen. Karosserien mit Nanite.

## Natur (`Natur/`, Poly Haven)
`Modelle/`: Gräser, Löwenzahn, Scharbockskraut, weitere Blumen, Farn, Büsche, junge Fichten und Kiefern, ein Laubbaum, Felsen, Stämme.
Die Maße stimmen in echten Metern. Die höchste Fichte misst 8,7 m, der Laubbaum nur 3,4 m: **hohe Bäume für den Waldrand fehlen noch.**
Eine FBX enthält oft mehrere Varianten nebeneinander: beim Import **nicht zusammenfassen** (Combine Meshes aus). Für Foliage ist eine eigene LOD- oder Nanite-Prüfung nötig, manche sind sehr fein.
`Boden/`: Wiese, Waldboden, Schlamm, Spuren und drei Schneesorten als 2K-Material.
Mehr davon: https://polyhaven.com (CC0). Große Bäume und Wiesen gibt es auch kostenlos auf Fab, Lizenz jeweils prüfen.

## Texturen
| Endung | Inhalt | Einstellung in Unreal |
|---|---|---|
| `_D`, `_diff` | Farbe | sRGB an |
| `_N`, `_nor_dx` | Normale, schon im DirectX-Format | Normalmap, Grün **nicht** umdrehen |
| `_ORM`, `_arm` | Rot Umgebungsschatten, Grün Rauheit, Blau Metall | sRGB **aus**, Masks |
| `_rough`, `_alpha`, `_mask` | Einzelkanal | sRGB aus |

Die Materialien aus den FBX sind nur Platzhalter. Besser zwei Mastermaterialien (feste Objekte, Pflanzen) und Instanzen daraus.
Einheit ist überall Zentimeter, beim Import Skalierung 1. Der walker ist 1,76 m hoch, daran lässt es sich prüfen.

## Geräusche (`Geraeusche/`)
55 MP3. Unreal braucht WAV: `for %f in (*.mp3) do ffmpeg -i "%f" "%~nf.wav"`.
