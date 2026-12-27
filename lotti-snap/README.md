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
| **Erkunden** | 2,5D-Seitenansicht wie in einem Bilderbuch. Lotti läuft mit A/D, den Pfeiltasten oder per Mausklick. Tiere reagieren, wenn sie vorbeikommt, und noch nicht geknipste Tiere funkeln leise als Hinweis. |
| **Kamera** | Leertaste, Rechtsklick oder der grüne Kamera-Knopf öffnen die Ich-Perspektive mit Sucher (grauer Rahmen, weiße Eckwinkel). Mit Maus oder Pfeilen schaust du dich um, das Mausrad zoomt. Werden die Eckwinkel grün, ist ein neues Tier im Bild. |
| **Foto** | Klick: Auslöser-Geräusch, weißer Blitz, das Polaroid fliegt in die Mitte, dahinter dreht sich ein Strahlenkranz. Bei neuen Tieren gibt es einen Sticker mit Konfetti. |
| **Fotoliste** | Pro Ort fünf Tiere als Silhouetten. Ein Tipp auf ein Tier zeigt einen Rätsel-Hinweis. Ein zusätzliches **Geheimfoto** (?) ist versteckt: Es guckt nur ab und zu hervor oder fliegt selten vorbei. |
| **Ausflug** | Ist die Liste voll, fährt die Familie zum nächsten Ort. Durch das Autofenster fliegen 40 Sekunden lang Vögel und Schmetterlinge vorbei. Knipse so viele wie möglich: 4, 9 und 14 Fotos bringen je einen Stern und Vogel-Sticker. |
| **Fotoalbum** | Ein Scrapbook mit einer Doppelseite pro Ort: echte Spielfotos mit Washi-Tape links, Sticker-Sammlung rechts. Ein Klick vergrößert ein Foto. |

**Orte:** Sonnengarten → Waldzeltplatz → Leuchtturmstrand (jeweils 5 Tiere + 1 Geheimfoto).
Der Spielstand und alle Fotos werden automatisch gespeichert (`user://`).

## Starten

1. **Godot 4.3** (oder neuer, Standard-Version, nicht .NET) installieren: https://godotengine.org/download
2. In Godot **Importieren** wählen, `lotti-snap/project.godot` öffnen und **F5** drücken.

Steuerung: **A/D/Pfeile** = laufen · **Leertaste/E** = Kamera und Foto · **Mausrad/R/F** = Zoom ·
**Esc/Q** = zurück. Gamepads werden ebenfalls unterstützt (A = Foto, B = zurück, Schultertasten = Zoom).

## Grafik und Ton

* **Alle Bilder** (Figur und Posen, 20 Tiere, 4 Hintergründe, Titelbild, Logo, Scrapbook,
  Washi-Tape) wurden mit **Nano Banana 3** (Google) erzeugt, über Higgsfield. Stil: flache
  2D-Vorschul-Trickfilm-Optik, weiche runde Formen, warme Pastellfarben, keine schwarzen Konturen.
  Lottis weitere Posen sind mit ihrem ersten Bild als Referenz entstanden, damit sie überall
  gleich aussieht.
* **Musik und Geräusche** (Ukulele-Loop, Glockenspiel, Auslöser, Pop) sind per Code synthetisiert.
* **Schrift:** Fredoka (SIL Open Font License, siehe `assets/fonts/OFL.txt`).

## Projektstruktur

```
scripts/game.gd        Autoload: Speicherstand, Bildschirmwechsel, Theme, Sounds, UI-Helfer
scripts/levels.gd      Alle Orte, Tiere, Positionen, Bewegungsarten, Hinweise
scripts/level.gd       Erkunden + Kamera + Fotoerkennung + Fotoliste
scripts/player.gd      Lotti (Laufen, Kamera-Pose, Jubeln)
scripts/animal.gd      Tierverhalten (krabbeln, flattern, hüpfen, gucken, vorbeifliegen …)
scripts/ride.gd        Ausflug-Minispiel
scripts/album.gd       Fotoalbum / Scrapbook
scripts/map.gd         Ortsauswahl
scripts/title.gd       Titelbildschirm
scripts/ui/*           Sucher, Polaroid, Enthüllung, Fotoliste, Kamera-Knopf, Effekte
assets/shaders/        Sticker-Umriss + Sucher-Rahmen
```

### Neue Tiere oder Orte hinzufügen

In `scripts/levels.gd` einen Eintrag ergänzen: `u`/`v` sind Positionen als Anteil des
Hintergrundbilds, `h` ist die Höhe auf dem Bildschirm, und `move` ist eines von
`crawl, crawl_small, flutter, hover, glide, hop, patrol, blink, bob, wobble, scuttle, peek, flyby, still`.
Das Sprite kommt als PNG mit transparentem Hintergrund und 28 px Rand nach `assets/sprites/<id>.png`.

## Screenshots

| | |
|---|---|
| ![Garten](docs/garden.jpg) | ![Sucher](docs/viewfinder.jpg) |
| ![Foto](docs/photo.jpg) | ![Geschafft](docs/done.jpg) |
| ![Karte](docs/map.jpg) | ![Album](docs/album.jpg) |
| ![Ausflug](docs/ride.jpg) | |
