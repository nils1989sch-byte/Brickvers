# Plan

Weglassen: Geschichte, Inventar, begehbare Häuser, große Karte. Eine Arena von etwa 130 × 130 m reicht.
Die Technikvorschläge sind ein Startpunkt. Sie sind in Unreal noch nicht ausprobiert.

## Stufe 1: Wiese und Figur
- Wiese mit rissiger Straße, Blumen, Felsen und Waldrand. Vorbild: `Bilder/wiese.jpg`.
- Bodenmaterial **von Anfang an mit Schneeregler** 0 (Wiese) bis 1 (Tiefschnee) als Material Parameter Collection.
- Schräge Kamera wie im Vorbild, folgt der Figur, Zoom. Bäume vor der Figur werden durchsichtig.
- Laufen, zielen, Rolle. Controller und Tastatur über Enhanced Input.
- Fertig, wenn: Figur läuft weich, zielt unabhängig von der Laufrichtung, und die Wiese gefällt dem Nutzer.

## Stufe 2: Kampf
- Pistole, dann Schrotflinte. 20 bis 50 Zombies mit verschiedenen Gangarten.
- Treffer, Blutspritzer, bleibende Blutflecken, Ragdoll, abgetrennte Glieder.
- Fertig, wenn: Schießen allein schon Spaß macht.

## Stufe 3: Horde
- Schrittweise 100, 300, 1.000, 1.500 und nach jedem Schritt messen.
- Nahe Zombies: Skelettfiguren mit Ragdoll. Ferne: MassEntity mit instanzierten Meshes, Animation als Textur (AnimToTexture).
  Wichtig ist der unsichtbare Wechsel zwischen beiden.
- Weg: **ein Flussfeld** für alle (Abstand zum Spieler über ein Gitter von 0,6 m), nicht je Zombie eine Wegsuche. Hat sich bewährt.
- Haufen: Wer nicht weiterkommt, bleibt stehen und wird zur Stufe. Jede Zelle zählt ihre Körper, der nächste darf einen Körper höher.
  So klettern sie auf Autos und Dächer. Vorbild: `Bilder/horde-haufen.png`.

## Stufe 4: Spielspaß
- Wellen, Punkte, Sturmgewehr, Axt, Granaten, Molotows, explodierende rote Fässer.
- Ein Auto zum Umfahren (Chaos Vehicles). Springer mit Festhalten und schnellem Drücken.

## Stufe 5: Schnee
- Regler hochziehen, Schneefall, Fußspuren und Reifenspuren (Render Target), Schnee auf Autos und Bäumen.
