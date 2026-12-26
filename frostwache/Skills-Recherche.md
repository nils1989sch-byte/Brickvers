# Skills-Recherche für Frostwache

Stand: 26.12.2026. Gesucht mit SearchSkills, ListSkills und SearchPlugins. Die Suchbegriffe waren game development, game physics, vehicle physics, ragdoll, particles, VFX, shaders, three.js, WebGL, procedural generation, level design, game feel/juice, gore/blood, lighting und post-processing. Installiert oder aktiviert wurde nichts.

## 1. Gefundene Skills und Plugins

### Bereits aktiviert (lokal unter ~/.claude/plugins/synced/…)

| Skill | Quelle | Nutzen für Frostwache | Empfehlung |
|---|---|---|---|
| game-feel | gamedev-skills/awesome-gamedev-agent-skills (Apache 2.0) | Trauma-Screenshake, Hit-Stop, Easing, gestapeltes Feedback nach Wichtigkeitsstufen. Passt direkt zu Schuss, Treffer, Überfahren und Tod. | **Ja, Kernskill** |
| shader-programming | gleiche Quelle | GLSL-Grundlagen, Dissolve, Fresnel-Rim, Vignette, Farbkorrektur und die Warnung zu WebGPURenderer und TSL. Nützlich für Blutdecals, Schnee-Rim und Post-FX. | **Ja** |
| platformer | gleiche Quelle | Ein 2D-Sprung-Controller. Brauchbar sind nur die allgemeinen Regeln zu fester Zeitschrittweite, `dt`, Tunneling und weicher Kamera. | Nur am Rand |
| apple-design, animate, emil-design-eng, improve-animations | diverse | UI- und Web-Motion (Federn, Easing). Höchstens für HUD und Menüs relevant. | Nein, nicht für das 3D-Spiel |

Die Referenzdateien der drei Gamedev-Skills (`references/feedback-recipes.md`, `effects.md`, `feel-tuning.md`) fehlen in der lokalen Kopie. Die Skills verweisen außerdem auf Geschwister-Skills (`physics-tuning`, `camera-systems`, `procedural-gen`, `level-design`, `audio-design`), die hier **nicht** installiert sind. Sie wären im Upstream-Repo zu finden, im Katalog gibt es sie nicht.

### Im Plugin-Katalog verfügbar (nicht installiert)

| Plugin | Anbieter / Stufe | Inhalt | Empfehlung |
|---|---|---|---|
| **parallax-threejs** | Community (Directory-Review) | Three.js/GLSL-Debugging über MCP (threejs-devtools, Spector, Chrome DevTools, Playwright), visuelle Regressionstests, die Agenten `shader-reviewer` und `visual-debugger` sowie `/memcheck` und `/ship-check` | **Ja, am wertvollsten.** Es passt genau zu Three.js r160 und den parallelen Grafikänderungen und fängt Regressionen per Screenshot-Diff ab. Achtung: Es enthält einen PostToolUse-Hook und mehrere MCP-Server. |
| **Three.js Games and 3D Sites by Mint** | Community | Skill `threejs-game` (Licht, Größen, Kamera, Touch, Sound) und `free-3d-models` mit Suche über rund 700 CC0-Modelle per MCP | **Eher ja, für die Welt.** Echte CC0-Modelle für Requisiten, Bäume und Fahrzeuge sind möglich. Die Lizenz ist bei jedem Modell zu prüfen, und die Modelle passen nicht unbedingt zum eigenen Stil. |
| GameGene | Community | MCP mit belegten Design-Präzedenzfällen („was haben ausgelieferte Spiele gewählt“) | Optional, nur für Designfragen |
| Game Craft 2D | Community | 2D-Notizen für Unity (Game Feel, Physik, prozedurale Generierung) | Nein. Es ist auf Unity und 2D ausgelegt, game-feel deckt das schon ab. |
| PlayCanvas | Community | Skills für die PlayCanvas-Engine (Effekte, Licht backen, Draw Calls reduzieren) | Nein, andere Engine. Die Ideen zu Draw Calls und gebackenem Licht lassen sich aber übertragen. |
| Meta Discipline Physics | Community | Akademische Physik (klassische Mechanik usw.) | Nein, zu theoretisch |
| Game UI Design | Community | HUD-, Menü- und Inventar-Design (React/Tailwind) | Optional für das HUD |

Für **Ragdoll, Fahrzeugphysik, Gore/Blut und prozedurale Welt** gibt es **keinen** eigenen Skill und kein eigenes Plugin. Diese Bereiche müssen aus game-feel, shader-programming und eigenem Wissen abgeleitet werden.

## 2. Anwendbar auf Frostwache

Grep-Ergebnis: `game/world/*.js` enthält bisher **keinen** Screenshake, kein Trauma, keinen Hit-Stop und keine timeScale. Hier ist also alles neu.

### Gemeinsame Basis: Feedback-System (in play.js, vor der Kamerazuweisung)
- **Trauma-Shake**: `trauma` liegt zwischen 0 und 1, Treffer **addieren** und clampen. Die Wirkung ist `shake = trauma²`. Der Zerfall beträgt **1,2/s**. Statt Zufall pro Frame die Sinus-Werte `sin(t·30·1,7)` und `sin(t·30·2,3)` nutzen. Die Skill-Werte für 2D sind ein Versatz von bis zu **12/8 px** und ein Roll von **0,1 rad**. Für die orthografische Iso-Kamera heißt das: nur den Versatz im Bildraum verschieben (z. B. 0,15–0,35 Welteinheiten), Roll höchstens ~0,02 rad, weil Roll die Iso-Achse stört.
- Nur das **Kamera- bzw. visuelle Offset** wackeln lassen, nie Figur, Pickup oder Zielpunkt, sonst verschieben sich Kollision und Zielen.
- **Hit-Stop**: Die Spielzeit für **0,05–0,12 s** auf **0,05×** setzen und per Echtzeit (performance.now) zurücksetzen. Den Restore übernimmt nur der jüngste Aufruf, so stören sich überlappende Treffer nicht (id-Zähler). Eingaben laufen weiter in einen Puffer.
- **Stufen** nach Wichtigkeit:
  - *small* (Schuss abgefeuert, Streifen am Zaun): Trauma +0,15, kein Hit-Stop.
  - *medium* (Zombie-Treffer): Trauma +0,4, Hit-Stop 0,05 s, ~6 Partikel.
  - *large* (Kill per Kopfschuss, Zombie überfahren, Crash): Trauma +0,8, Hit-Stop 0,12 s, ~30 Partikel, Weißblitz 0,06 s.
- Ein Ereignis besteht aus **5–8 Reaktionen innerhalb von ~100 ms** (Ton, Partikel, Stop, Blitz, Knockback, Shake). Mit 2–3 anfangen und ergänzen, bis es sitzt.
- Alles kehrt zur Ruhe zurück. Ein Optionsschalter „Bildschirmwackeln/Blitze reduzieren“ gehört zur Barrierefreiheit.

### Fahrphysik (play.js, physics.js)
- Die Physik läuft mit **festem Zeitschritt** (z. B. 1/60 oder 1/120 s mit Akkumulator), nicht mit dem Render-`dt`. So verhält sich der Pickup bei jeder Bildrate gleich.
- **Tunneling vermeiden**: Bei hohem Tempo Substeps verwenden oder einen Swept-Test (Strahl von der alten zur neuen Position) gegen Zombies und Zäune.
- **Asymmetrie wie bei der „fall gravity“**: Bremsen bzw. Verzögern schärfer als Beschleunigen (Skill: 1,5–2,0×). Das wirkt weniger schwammig.
- **Ansprechverhalten**: Die Tabelle nennt 0,05–0,1 s bis zur Höchstgeschwindigkeit für Figuren. Beim Pickup bewusst langsamer, aber Lenken und Bremsen ohne Verzögerung.
- **Juice**: Federweg und Karosserie-Neigung als Squash/Stretch (Schlenker ~0,18 s mit Overshoot/Back-Ease), Trauma beim Aufprall proportional zum Impuls, kleines Trauma bei Schlaglöchern und Schneewehen.
- **Kamera**: weich folgen (lerp), Deadzone, kleiner Look-ahead in Fahrtrichtung, kein hartes Einrasten. Das passt zur festen Iso-Kamera, die nur Ausschnitt und Maßstab ändert.

### Ragdoll beim Überfahren (physics.js, actors.js)
- Den Übergang Animation → Ragdoll als **large**-Ereignis auslösen: Hit-Stop 0,12 s, Trauma +0,8, dazu ein Blutspritzer.
- Den Impuls aus der Fahrzeuggeschwindigkeit übernehmen (Knockback). Feste Zeitschritte und Substeps für die Gelenk-Constraints verhindern explodierende Ragdolls.
- Die Ragdoll ist reine Optik und darf Kollision und Zielen des Spielers nicht beeinflussen. Nach kurzer Zeit in Ruhe einfrieren (statischer Körper), um CPU zu sparen.

### Blut und VFX (gore.js)
- **Treffer = medium-Bündel**: ~6 Blutpartikel, Hit-Stop 0,05 s, Trauma +0,4, kurzer Rotblitz bzw. Rot-Tönung des Zombies. Die Tönung per Multiply im Shader (`c * tint`) ist nicht destruktiv.
- **Dissolve-Shader** zum Ausblenden von Leichen und Blutflecken über Zeit: `cut = amount·(1+edge) − edge`, `edge ≈ 0,05`, Rand dunkelrot (`edge_color`). Nicht direkt an `amount` schwellen, sonst bleiben bei 0 Sprenkel stehen.
- **Blut im Schnee**: Decals mit Rauschtextur für unregelmäßige Ränder. `smoothstep` und `mix` sind besser als `if`. `discard` sparsam einsetzen, weil es Early-Z verhindert.
- **GLSL ES / WebGL2**: `precision highp float;` setzen und Uniform-Defaults im JS setzen, nicht im Shader. Unter WebGPURenderer laufen nur Node- bzw. TSL-Materialien. Eigene `ShaderMaterial` funktionieren also nur auf dem WebGL-Pfad. Das ist für gpu.js wichtig.

### Welt und Grafik (scene, lighting, atmosphere, gpu, terrain, flora)
- **Fresnel-Rim** `pow(1 − dot(N,V), 3,0)` für Schneekanten, Mondlicht-Silhouetten von Zombies und Frost auf Dächern. N und V müssen im gleichen Raum liegen und normalisiert sein.
- **Vignette und Farbkorrektur** im Post-Pass: kalte Schatten, warme Laternen. Ergänzt Tilt-Shift und HDR in atmosphere.js.
- **Scrollende UVs** mit echter `time`-Uniform (nicht pro Frame aufsummieren), `fract(uv + speed·time)`: Schneeverwehungen über Straßen, Fluss- und Brandungsschaum.
- Die Zeit-Uniform hält bei langen Sitzungen nur mit `highp` ohne Flimmern. Sonst Zeit modulo z. B. 1000 s rechnen.
- Wenige Textur-Samples pro Pixel, weil sie die Kosten dominieren. Für Welt-Requisiten optional CC0-Modelle aus dem Mint-Plugin, Draw Calls per Instancing klein halten (Idee aus dem PlayCanvas-Plugin).
- Die Vorgehensweise „eine Mechanik pro Gebiet einführen“ aus dem Platformer-Skill lässt sich auf das Level-Pacing übertragen: erst ruhige Vorstadt, dann Farm und Fluss mit dichteren Horden.

## 3. Empfehlung zur Installation
1. **parallax-threejs**: für visuelle Regressionstests und Shader-Review während der parallelen Grafikarbeit (vor der Installation Hook und MCP-Berechtigungen prüfen).
2. **Three.js Games and 3D Sites by Mint**: optional für CC0-Modelle in der schöneren Welt.
3. Optional die fehlenden Upstream-Skills `physics-tuning`, `camera-systems` und `procedural-gen` aus awesome-gamedev-agent-skills (Apache 2.0) als lokale Skills übernehmen.
Alles Übrige ist nicht nötig: game-feel und shader-programming sind schon aktiv.
