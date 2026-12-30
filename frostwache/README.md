# Frostwache · Pinebrook, Maine

Dies ist das bearbeitbare Projekt zu Version 50. Der entpackte Ordner `Frostwache` ist der Projektordner. In ihm liegen diese Datei, `CLAUDE.md`, `game/`, `tests/` und `bundle.py`.

## Mit Claude Code weiterarbeiten

1. Entpacke das gesamte Archiv. Öffne in Claude Code den Ordner, der diese Datei enthält. Im Terminal kannst du in diesem Ordner `claude` ausführen. [Offizielle Anleitung für die Installation](https://code.claude.com/docs/de/quickstart)
2. Verwende als erste Nachricht beispielsweise diesen Auftrag.

> Lies CLAUDE.md, README.md und Technik.md. Starte die aktuelle Pinebrook-Version lokal und prüfe sie mit den vorhandenen Tests. Gib mir eine kurze Übersicht über den Aufbau, die Testergebnisse und die größten Möglichkeiten für realistischere Beleuchtung und flüssigere Bewegung. Lass den Spielcode zunächst unverändert.

3. Öffne nach dem Start [das Spiel](http://127.0.0.1:3000/). Die Steuerung steht in [Liesmich.txt](Liesmich.txt).

Claude Code erhält die Dateien und deine neuen Nachrichten. Die bisherige Unterhaltung und lokal gespeicherte Spielstände werden nicht übertragen. Der Ordner ist eine Momentaufnahme ohne Git-Verlauf. Für eigene Zwischenstände kannst du darin ein Git-Repository anlegen.

## Spiel manuell starten

Führe die Befehle im Projektordner aus. Du brauchst Python 3 und einen aktuellen Browser mit Grafikbeschleunigung. Die Web-App ist statisch. Three.js und die Schrift sind enthalten. Es ist kein npm-Installationsschritt nötig.

**macOS oder Linux**

```sh
python3 -m http.server 3000 --bind 127.0.0.1 --directory game
```

**Windows mit Python-Launcher**

```powershell
py -3 -m http.server 3000 --bind 127.0.0.1 --directory game
```

Spiel im Browser unter <http://127.0.0.1:3000/> öffnen. Strg+C beendet den Server. Das Pausenmenü zeigt den aktiven Grafikpfad. Unter [vergleich.html](http://127.0.0.1:3000/vergleich.html) kannst du zwei aufgenommene Nachtansichten vergleichen. Der frühere 2D-Prototyp liegt unter [kreuzung.html](http://127.0.0.1:3000/kreuzung.html).

## Änderungen und Builds

Die aktiven Quelldateien liegen in `game/world/` und `game/`. Der Server lädt `game/index.html`. Für den Offline-Build liest `bundle.py` die identische Datei `game/pinebrook.html`. Bei Änderungen am HTML beide Dateien synchron halten. Das gilt auch für `Technik.md` und die Kopie in `game/`.

```sh
python3 bundle.py
```

Unter Windows kann `py -3` anstelle von `python3` verwendet werden. Das Skript erzeugt `Frostwache.html` sowie `game/Frostwache.zip` und prüft das Archiv. Diese beiden Dateien sind spielbare Ausgaben. Für eine weitere Übergabe stets den ganzen Projektordner mit den Quellen sichern.

## Tests

Die Logiktests laufen direkt mit Node.js, getestet mit Node 24. Sie benötigen keinen Server.

```sh
node tests/dualpad.cjs
node tests/controller.cjs
node tests/county.cjs
node tests/world.cjs
node tests/mall.cjs
node tests/wild.cjs
node tests/lurk.cjs
node tests/snow.cjs
node tests/gait.cjs
node tests/fire.cjs
```

Die optionalen Browsertests benötigen den lokalen Server auf Port 3000 und Python mit Playwright. In einem zweiten Terminal in einer Python-Umgebung ausführen.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
```

Die Tests wählen den Chromium-Pfad über die Umgebungsvariable `CHROMIUM`. Standard ist `/usr/bin/chromium`. Um den von Playwright installierten Browser zu verwenden, vor den Tests im selben Terminal den Pfad setzen.

**macOS oder Linux**

```sh
export CHROMIUM="$(python3 -c 'from playwright.sync_api import sync_playwright; p=sync_playwright().start(); print(p.chromium.executable_path); p.stop()')"
```

**Windows mit PowerShell**

```powershell
$env:CHROMIUM = py -3 -c "from playwright.sync_api import sync_playwright; p=sync_playwright().start(); print(p.chromium.executable_path); p.stop()"
```

Jetzt die drei Tests ausführen. Für den Touch-Test nach Quelländerungen zuerst den Offline-Build erneuern.

```sh
python3 tests/pinebrook.py
python3 tests/pad_browser.py
python3 tests/menu_browser.py
python3 tests/touch_pause.py
```

Optional verlangt `GPU=1 python3 tests/pinebrook.py` zusätzlich WebGPU. Unter PowerShell vorher `$env:GPU = "1"` setzen. Die Tests simulieren Controller-Eingaben. Bildrate, Vibration und Bluetooth-Verhalten auf echter Hardware separat prüfen.

## Frühere Fassung und Lizenzen

`bundle_legacy.py` baut die frühere Fassung Kreuzung. Ihre fertigen Figurenatlanten und die Hintergrundgrafik liegen in `game/assets/`. Die ursprüngliche PNG-Datei liegt in `generated_images/`. Zum optionalen erneuten Rendern der alten Figuren benötigt `art/render.sh` einen Ordner `scratch/`, g++ mit C++17 und ImageMagick mit `convert`. Das Skript überschreibt die Atlanten a0 bis a5. Für Pinebrook ist dieser Schritt überflüssig.

Die Lizenzen für Three.js und Barlow Condensed stehen in `game/world/THREE-LICENSE.txt` und `game/assets/OFL.txt`. Die technischen Quellen und Referenzen sind in [Technik.md](Technik.md) dokumentiert.
