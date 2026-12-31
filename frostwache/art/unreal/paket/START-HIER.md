# So startest du (für dich)

1. **Unreal Engine 5.8** über den Epic Games Launcher installieren.
2. **Visual Studio 2022** (17.14 oder neuer) mit „Desktopentwicklung mit C++“ und „Spieleentwicklung mit C++“ installieren, **Claude Code** auf dem PC installieren und anmelden, falls noch nicht da.
3. In Unreal ein neues Projekt anlegen: *Games → Top Down*, C++, ohne Starter Content.
   Name: `StillHereHorde`. Lege es auf eine SSD mit mindestens 100 GB frei.

4. **Alle ZIP-Teile in den Projektordner entpacken**, also dorthin, wo `StillHereHorde.uproject` liegt.
   Danach liegen dort `CLAUDE.md`, `Uebergabe/` und `Rohdaten/`.
5. In Unreal: *Edit → Plugins*, „Unreal MCP“ und „All Toolsets“ einschalten, Unreal neu starten.
   Dann in den Einstellungen nach „Model Context Protocol“ suchen, Claude Code auswählen und
   „Generate Client Config“ drücken. Das legt im Projekt eine Datei `.mcp.json` an.
6. Unreal offen lassen, im Projektordner ein Terminal öffnen und `claude` starten.
   Mit `/mcp` siehst du, ob die Verbindung steht.
7. Diesen Text in den neuen Chat kopieren:

> Lies CLAUDE.md und alles in Uebergabe/. Sieh dir auch die Bilder in Uebergabe/Bilder an.
> Prüfe dann, ob die Unreal-Verbindung über MCP funktioniert, und schau nach, welche
> Grafikkarte und wie viel RAM dieser PC hat. Fasse mir kurz zusammen, was du verstanden hast,
> und fang dann mit Stufe 1 an.

Schritt 5 habe ich nach Epics Anleitung geschrieben, aber nicht selbst ausprobieren können.
Das Plugin ist noch experimentell. Wenn etwas anders heißt, hilft dir der neue Chat:
https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-mcp-in-unreal-editor
