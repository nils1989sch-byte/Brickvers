# Lottis Knipsabenteuer

Ein gemütliches Foto-Abenteuer für Kinder, gebaut mit **Godot 4.3**.
Inspiriert vom Spielprinzip von Foto-Safari-Spielen wie *Bluey's Happy Snaps*,
aber mit eigener Figur, eigener Welt und eigener Grafik.

![Titel](docs/title.jpg)

## Spielkonzept

**Lotti**, ein kleiner Roter Panda mit gelbem Schal und mintgrüner Sofortbildkamera,
erkundet das sonnige Tal und füllt ihr Fotoalbum.

| Baustein | So funktioniert es |
|---|---|
| **Erkunden** | Eine echte **3D-Welt** im Toon-Look (Hügel, Bäume, Zäune, Teich, Bach, Lagerfeuer, Meer, Leuchtturm, Licht und Schatten). Die Kamera folgt Lotti schräg von oben. **Lotti und die Tiere sind 2D-Figuren**, die im 3D-Raum stehen und sich immer zur Kamera drehen (wie Papierfiguren). Lotti läuft frei in alle Richtungen (WASD, Pfeiltasten oder Mausklick auf den Boden) und hat Seiten-, Vorder- und Rückansicht. Tiere reagieren, wenn sie vorbeikommt, und noch nicht geknipste Tiere funkeln leise als Hinweis. |
| **Kamera** | Leertaste, Rechtsklick oder der grüne Kamera-Knopf öffnen die Ich-Perspektive mit Sucher (grauer Rahmen, weiße Eckwinkel). Die Kamera wechselt in Lottis Augenhöhe; mit Maus oder Pfeilen schaust du dich in der 3D-Welt um, das Mausrad zoomt (Sichtfeld). Werden die Eckwinkel grün, ist ein neues Tier im Bild. |
| **Foto** | Klick: Auslöser-Geräusch, weißer Blitz, das Polaroid fliegt in die Mitte, dahinter dreht sich ein Strahlenkranz. Bei neuen Tieren gibt es einen Sticker mit Konfetti. |
| **Fotoliste** | Pro Ort fünf Tiere als Silhouetten. Ein Tipp auf ein Tier zeigt einen Rätsel-Hinweis. Ein zusätzliches **Geheimfoto** (?) ist versteckt: Es guckt nur ab und zu hervor oder fliegt selten vorbei. |
| **Ausflug** | Ist die Liste voll, fährt die Familie zum nächsten Ort. Durch das Autofenster fliegen 40 Sekunden lang Vögel und Schmetterlinge vorbei. Knipse so viele wie möglich: 4, 9 und 14 Fotos bringen je einen Stern und Vogel-Sticker. |
| **Fotoalbum** | Ein Scrapbook mit einer Doppelseite pro Ort: echte Spielfotos mit Washi-Tape links, Sticker-Sammlung rechts. Ein Klick vergrößert ein Foto. |

**Orte:** Sonnengarten → Waldzeltplatz → Leuchtturmstrand (jeweils 5 Tiere + 1 Geheimfoto).
Der Spielstand und alle Fotos werden automatisch gespeichert (`user://`).

## Starten

1. **Godot 4.3** (oder neuer, Standard-Version, nicht .NET) installieren: https://godotengine.org/download
2. In Godot **Importieren** wählen, `lotti-snap/project.godot` öffnen und **F5** drücken.

Steuerung: **WASD/Pfeile** = laufen · **Leertaste/E** = Kamera und Foto · **Mausrad/R/F** = Zoom ·
**Esc/Q** = zurück. Gamepads werden ebenfalls unterstützt (A = Foto, B = zurück, Schultertasten = Zoom).

## Grafik und Ton

* **Alle 2D-Bilder** (Figur und Posen, 20 Tiere, Boden-Texturen, Karten- und Fahrt-Hintergründe,
  Titelbild, Logo, Scrapbook, Washi-Tape) wurden mit **Nano Banana 3** (Google) erzeugt, über Higgsfield. Stil: flache
  2D-Vorschul-Trickfilm-Optik, weiche runde Formen, warme Pastellfarben, keine schwarzen Konturen.
  Lottis weitere Posen sind mit ihrem ersten Bild als Referenz entstanden, damit sie überall
  gleich aussieht.
* **Die 3D-Welt** ist in Godot aus Grundformen gebaut (`scripts/world3d/`): Toon-Shading, dunkle
  Umrisslinie (Inverted Hull), weiche Kontaktschatten, Wasser-Shader, Himmel und Sonne.
* **Musik und Geräusche** (Ukulele-Loop, Glockenspiel, Auslöser, Pop) sind per Code synthetisiert.
* **Schrift:** Fredoka (SIL Open Font License, siehe `assets/fonts/OFL.txt`).

## Projektstruktur

```
scripts/game.gd        Autoload: Speicherstand, Bildschirmwechsel, Theme, Sounds, UI-Helfer
scripts/levels.gd      Alle Orte, Tiere, Positionen (Meter), Bewegungsarten, Hinweise
scripts/level.gd       3D-Erkunden, Folgekamera, Ich-Perspektive, Fotoerkennung, Fotoliste
scripts/player.gd      Lotti als 2D-Billboard (Laufen in alle Richtungen, Kamera-Pose, Jubeln)
scripts/animal.gd      Tiere als 2D-Billboards (krabbeln, flattern, hüpfen, gucken, vorbeifliegen …)
scripts/world3d/       3D-Welt: toon.gd (Materialien, Schatten, Billboards), props.gd (Bäume,
                       Zaun, Teich, Zelt, Leuchtturm …), builder.gd (Aufbau der drei Orte)
scripts/ride.gd        Ausflug-Minispiel
scripts/album.gd       Fotoalbum / Scrapbook
scripts/map.gd         Ortsauswahl
scripts/title.gd       Titelbildschirm
scripts/ui/*           Sucher, Polaroid, Enthüllung, Fotoliste, Kamera-Knopf, Effekte
assets/shaders/        Sticker-Umriss, Sucher-Rahmen, Wasser
assets/tex/            Boden-Texturen (Gras, Sand, Waldboden, Weg)
```

### Neue Tiere oder Orte hinzufügen

In `scripts/levels.gd` einen Eintrag ergänzen: `x`/`z` sind die Position in Metern, `h` ist die
Größe in Metern, `alt` die Höhe über dem Boden (für Vögel, Tiere auf Ästen), und `move` ist eines von
`crawl, crawl_small, flutter, hover, glide, hop, patrol, blink, bob, wobble, scuttle, peek, flyby, still`.
Das Sprite kommt als PNG mit transparentem Hintergrund und 28 px Rand nach `assets/sprites/<id>.png`.

## Screenshots

| | |
|---|---|
| ![Garten](docs/garden.jpg) | ![Sucher](docs/viewfinder.jpg) |
| ![Foto](docs/photo.jpg) | ![Geschafft](docs/done.jpg) |
| ![Karte](docs/map.jpg) | ![Album](docs/album.jpg) |
| ![Ausflug](docs/ride.jpg) | ![Wald](docs/forest.jpg) |
| ![Strand](docs/beach.jpg) | |
