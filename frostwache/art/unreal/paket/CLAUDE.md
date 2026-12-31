# STILL HERE: Horde (Unreal Engine 5.8)

Horde-Spiel mit schräger Kamera von oben. Der Spieler hält sich gegen Wellen von Zombies,
am Ende 1.000 bis 1.500 gleichzeitig. Stufe eins spielt auf einer Wiese mit Blumen, Schnee kommt später.
Vorbild ist der Horde-Modus unseres fertigen Browserspiels „STILL HERE“ (Three.js). Das Browserspiel bleibt
bestehen; hier entsteht ein eigenes Projekt.

## Zusammenarbeit
- Immer **Deutsch** antworten, kurz und einfach. Der Nutzer ist kein Programmierer.
- Selbst entscheiden und machen, nur bei echten Weichenstellungen fragen.
- Nach jeder Stufe Bilder oder ein kurzes Video zeigen und sagen, was geprüft ist und was nicht.
- Controller und Spielgefühl testet der Nutzer selbst.
- Nichts als fertig melden, was nicht im Spiel angesehen wurde.

## Was der Nutzer mag
- Einfach und spaßig: keine knappe Munition, kein Hunger, kein Tank.
- Ultrarealistische, düstere Grafik. „Billig“ und „zu clean“ sind die häufigste Kritik.
- **Viel Blut**, das kleben bleibt, gern übertrieben. Abgetrennte Gliedmaßen, Ragdolls.
- Zombies als **Welle, die über alles klettert und springt**, mit unterschiedlichen Gangarten.
- Anzeigen **dezent und minimalistisch**. Hinweise klein, weiß, ein Wort.
- Alles, worüber man sichtbar hinwegschießen könnte, darf keine Kugel aufhalten.

## Was der Nutzer nicht will
- Keine übergroßen Zombies. Keine Zombies, die vor den Augen erscheinen oder verschwinden.
- Keine Autos, die ineinander stecken oder stark rutschen. Kein Ruckeln.
- Kein Fadenkreuz: Laserpointer und kleiner Kreis. Keine Kompassleiste.
- Später im Schnee: keine braunen Flecken.
- Nur flache Dächer sind begehbar, kein Hochziehen.
- **Kein Higgsfield.** Fremdes Material nur mit freier Lizenz (am besten CC0), Quelle in `Uebergabe/LIZENZEN.md` nachtragen.

## Unterlagen
- `Uebergabe/PLAN.md`: die fünf Stufen, mit Vorschlag zur Technik
- `Uebergabe/SPIELWERTE.md`: erprobte Zahlen aus dem Browserspiel
- `Uebergabe/MATERIAL.md`: was in `Rohdaten/` liegt und wie man es importiert
- `Uebergabe/Bilder/`: Vorbilder. `Uebergabe/Browser-Code/`: der alte Quelltext zum Nachlesen, nicht übernehmen

## Regeln fürs Projekt
- Zuerst prüfen, ob die MCP-Verbindung steht (`/mcp`). Fehlt sie, dem Nutzer Schritt für Schritt helfen.
- Kernlogik in C++, Werte in Data Assets oder Data Tables, damit man sie ohne Neubau ändern kann.
- Git mit LFS früh einrichten. `Rohdaten/`, `Intermediate/`, `Saved/` und `DerivedDataCache/` nicht einchecken.
- Erst messen, dann optimieren (`stat unit`, Unreal Insights). Ziel: 60 Bilder pro Sekunde auf dem PC des Nutzers.
