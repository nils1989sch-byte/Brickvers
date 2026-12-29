# Trailer

Regie, Musik und Schnitt des Ingame-Trailers. Alle Dateien nach `$S/tr/` kopieren, dazu
`game/assets/logo.webp` und `barlow.ttf`, dann den Testserver auf Port 3000 starten.

- `shots.js`: Szenen (Ort, Uhrzeit, Wetter, Kamera); `stage.py <szene> 1920x804 film` rendert sie Bild für Bild
- `stage_ev.py <szene> 320x136 events`: Zeitpunkte von Schüssen und Treffern für den Ton
- `cut.py`: Schnittliste, `score.py`: Musik und Geräusche, `edit.py`: Bildlook, Tafeln, Titel
- `cutall.sh`: Endschnitt; erwartet `mix.wav` (die mit ffmpeg abgemischte `score.wav`)
