# Erprobte Werte aus dem Browserspiel

Meter und Sekunden (Unreal: mal 100). Direkt aus dem Quelltext abgelesen.

## Kamera
Orthografisch, echte Isometrie: 45° gedreht, Blick etwa 35° nach unten. Sichtbare Höhe 19,5 m zu Fuß,
im Auto das 1,19-Fache, im Horde-Modus das 1,75-Fache. In Unreal wirkt eine Perspektivkamera mit
kleinem Blickwinkel (etwa 15 bis 20°) und großem Abstand fast gleich und verträgt sich besser mit Lumen und Nebel. Das ist ein Vorschlag.

## Spieler
| | |
|---|---|
| Gehen / Sprinten | 4,15 / 6,5 m/s, Ausdauer unbegrenzt |
| Ducken | 2,1 m/s |
| Rolle | 0,66 s, Tempo 7,6 → 4,3 m/s, nächste nach 0,88 s |
| Leben | 100, nach 4 s Ruhe +12 pro Sekunde |
| Stick | halb gedrückt gehen, ab 72 % beginnt der Sprint |

## Waffen
Nachladen gehört dazu, die Reserve ist unbegrenzt.

| Waffe | Magazin | Nachladen | Schussabstand | Besonderes |
|---|---|---|---|---|
| Pistole | 15 | 1,25 s | 0,235 s | Schaden 1,5 |
| Schrotflinte | 8 | 2,1 s | 0,72 s | Kegel, 17 m, trifft bis zu 7, wirft zurück |
| Sturmgewehr | 30 | 1,6 s | 0,112 s | Schaden 1 |
| Axt | – | – | 0,5 s | 2,3 m, trifft bis zu 4 |

Granate: Wirkung bis 7,5 m, in der Horde tödlich unter 5 m und schleudert bis 8,5 m. Dem Werfer schadet sie höchstens 45, tötet ihn aber nie.
Molotow: rund 26 brennende Flecken von 0,72 m, brennen 7,5 bis 10,5 s, Feuer springt auf Zombies über.

## Zombies
| Art | Leben | Tempo m/s | Biss | |
|---|---|---|---|---|
| Schlurfer | 3 | 0,75–1,45 | 13 | die Masse |
| Läufer | 2 | 2,7–3,5 | 9 | nachts 30 %, tags 18 % |
| Springer | 2 | 3,2–3,7, Anlauf 4,2 | 9 | springt den Spieler an |

Im Horde-Modus: normale Zombies 2 Leben und 1,2–2 m/s, Läufer 1 Leben und 2,9–4 m/s. Größe 0,93–1,07.
Abstand zueinander knapp 1 m. Nach einem Biss ist der Spieler 0,65 s geschützt.
Sie erscheinen nur außerhalb des Bildes.

**Springer** (Lieblingsidee des Nutzers): rennt normal, schreit ab etwa 8,4 m, springt 0,4 s später unter 5,5 m aus vollem Lauf,
Sprungweite 3,2–5,2 m, 0,7 s in der Luft, rudert mit den Armen. Nur einer gleichzeitig.
Die Rolle ist der Ausweg: Er fliegt vorbei, rollt sich ab und steht wieder auf. Trifft er, liegt der Spieler auf dem Rücken
und wirft ihn durch schnelles Drücken ab (jeder Druck +15 %, −24 % pro Sekunde, 9 Leben Verlust pro Sekunde).

## Autos
| Auto | Masse t | Spitze Straße / Gelände m/s | Beschleunigung m/s² | Antrieb |
|---|---|---|---|---|
| Pickup | 2,2 | 25 / 14,5 | 7,4 | Allrad |
| Limousine | 1,5 | 33 / 12,5 | 8,6 | hinten |
| Kombi | 1,6 | 28 / 13,5 | 7,1 | vorn |
| SUV | 2,3 | 27 / 19,5 | 7,8 | Allrad |
| Polizei | 1,8 | 37 / 14 | 9,8 | hinten |
| Transporter | 4,2 | 23 / 13 | 6,2 | hinten |
| Bus | 11 | 20 / 12 | 4,6 | hinten |
| Armee-LKW | 10 | 22 / 16 | 5,6 | Allrad |
| Humvee | 3,6 | 26 / 21 | 7,6 | Allrad |
| Schneepflug | 9 | 19 / 15,5 | 5 | Allrad |

Die Autos sollen gut haften und nicht rutschen. Alles Weitere steht in `Browser-Code/play.js` unter `CLASSES`.

## Steuerung
| Aktion | PS5 / Xbox | Tastatur |
|---|---|---|
| Laufen, zielen | linker, rechter Stick | WASD, Maus |
| Feuern | R2 / RT | Linksklick |
| Werfen (halten: zielen) | L2 / LT | G |
| Waffe wechseln (halten: Waffenrad) | L1 / LB | X, oder 1, 2, 5 |
| Taschenlampe | R1 / RB | T |
| Springen | Dreieck / Y | Leertaste |
| Rolle | Kreis / B | Q |
| Aktion, Auto | Kreuz / A | E |
| Nachladen | Viereck / X | R |
| Ducken | L3 | C |
| Auto: Gas, Bremse, Handbremse | R2, L2, Kreis | W, S, Leertaste |

## Anzeige
Oben links Leben und Abschüsse, unten rechts Waffe und Schuss im Magazin, oben „HORDE 1.500“. Weiß, schmal, wenig.
