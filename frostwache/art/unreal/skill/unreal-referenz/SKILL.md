---
name: unreal-referenz
description: Nachschlagewerk für Unreal Engine 5.8 (geänderte und veraltete APIs, bewährte Vorgehensweisen, Rendering, Animation, Physik, Navigation, Eingabe, UI, Audio, PCG). Vor jedem Unreal-C++-Code, vor Projekt- und Plugin-Einstellungen und bei Kompilierfehlern verwenden.
---
# Unreal 5.8 nachschlagen

Vieles in 5.4 bis 5.8 ist neuer als das Modellwissen. Deshalb vor dem Schreiben kurz nachsehen, nur die passende Datei lesen:

| Frage | Datei |
|---|---|
| Welche Version, was ist neu | `referenz/VERSION.md` |
| Gibt es diese API noch | `referenz/deprecated-apis.md`, `referenz/breaking-changes.md` |
| Wie macht man es heute, Bauen und Testen per Befehlszeile | `referenz/current-best-practices.md` |
| Welches Plugin, wie reif | `referenz/PLUGINS.md` |
| Ein Bereich | `referenz/modules/` (rendering, animation, physics, navigation, input, ui, audio) |
| Größere Systeme | `referenz/plugins/` (pcg, common-ui, gameplay-camera-system, gameplay-ability-system) |

- Zuerst die installierte Unreal-Version feststellen. Weicht sie ab, gelten Epics Dokumentation und die Header der Installation.
- Steht etwas nicht in den Dateien, in den Engine-Headern nachsehen statt raten.
- Die Dateien sind Nachschlagewerk, keine Vorgabe. Wie gearbeitet wird und was gebaut wird, steht in der `CLAUDE.md` des Projekts. Das Gameplay Ability System braucht dieses Spiel nicht.
- `.uasset` und `.umap` nie als Datei bearbeiten, nur über den Editor (MCP, Python, Commandlet).

Referenz aus https://github.com/Donchitos/Claude-Code-Game-Studios (MIT, siehe `LICENSE`), ohne das Netzwerk-Kapitel.
