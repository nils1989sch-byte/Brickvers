extends RefCounted
## All level content for the 2.5D world.
## Every position is a fraction (u, v) of the painted world picture. v is the spot on the
## ground (feet); flying animals get an extra "alt" (height above ground in pixels).
## "h" is the on-screen height at the very front of the scene; things further back are
## automatically drawn smaller (perspective) and sorted by depth.
##
## walk:     [u_min, v_min, u_max, v_max] – area Lotti can walk in
## blockers: ellipses [u, v, radius_u, radius_v] Lotti walks around (pond, beds, …)
## props:    scenery Lotti can walk behind: [sprite, u, v, h, flip]

const ORDER := ["garden", "forest", "beach"]

const DATA := {
	"garden": {
		"name": "Sonnengarten",
		"bg": "res://assets/bg/world_garden.jpg",
		"fg": "res://assets/props/fg_garden.png",
		"walk": [0.02, 0.37, 0.98, 0.985],
		"far_scale": 0.62,
		"start": [0.5, 0.88],
		"blockers": [[0.09, 0.47, 0.12, 0.13], [0.895, 0.47, 0.12, 0.1], [0.12, 0.31, 0.1, 0.08]],
		"props": [
			["appletree", 0.35, 0.56, 380, false],
			["bush", 0.62, 0.42, 150, false],
			["sunflowers", 0.22, 0.80, 300, false],
			["wheelbarrow", 0.72, 0.80, 170, true],
			["bush", 0.93, 0.92, 190, false],
			["bush", 0.06, 0.78, 160, false],
		],
		"mote": Color(1.0, 0.96, 0.62, 0.8),
		"hello": "Komm, wir machen Fotos im Sonnengarten!",
		"targets": [
			{"id": "snail", "a": "eine", "name": "Schnecke", "clue": "Wer trägt sein Haus auf dem Rücken?", "u": 0.52, "v": 0.64, "h": 60, "move": "crawl"},
			{"id": "butterfly", "a": "ein", "name": "Schmetterling", "clue": "Wer tanzt um die Sonnenblumen?", "u": 0.25, "v": 0.81, "h": 66, "alt": 190, "move": "flutter"},
			{"id": "ladybug", "a": "ein", "name": "Marienkäfer", "clue": "Rot mit Punkten – auf einem Busch!", "u": 0.62, "v": 0.421, "h": 44, "alt": 95, "move": "crawl_small"},
			{"id": "hedgehog", "a": "ein", "name": "Igel", "clue": "Wer schleppt einen Apfel herum?", "u": 0.42, "v": 0.78, "h": 80, "move": "patrol"},
			{"id": "frog", "a": "ein", "name": "Frosch", "clue": "Wer hüpft im Teich?", "u": 0.87, "v": 0.47, "h": 72, "move": "hop"},
			{"id": "bunny", "a": "ein", "name": "Hase", "clue": "Psst! Wer nascht da Gemüse?", "u": 0.08, "v": 0.46, "h": 82, "move": "peek", "secret": true},
		],
	},
	"forest": {
		"name": "Waldzeltplatz",
		"bg": "res://assets/bg/world_forest.jpg",
		"fg": "res://assets/props/fg_forest.png",
		"walk": [0.02, 0.33, 0.8, 0.985],
		"far_scale": 0.62,
		"start": [0.35, 0.88],
		"blockers": [[0.09, 0.41, 0.07, 0.08], [0.86, 0.5, 0.08, 0.3], [0.78, 0.9, 0.06, 0.12]],
		"props": [
			["gumtree", 0.33, 0.58, 560, false],
			["tent", 0.24, 0.36, 210, false],
			["boulder", 0.55, 0.64, 170, false],
			["fern", 0.43, 0.93, 210, false],
			["fern", 0.66, 0.40, 150, true],
			["gumtree", 0.06, 0.86, 600, true],
			["boulder", 0.73, 0.93, 160, true],
		],
		"mote": Color(1.0, 0.84, 0.5, 0.7),
		"hello": "Im Wald ist es so gemütlich! Wer wohnt hier wohl?",
		"targets": [
			{"id": "owl", "a": "eine", "name": "Eule", "clue": "Wer sitzt müde oben im Baum?", "u": 0.333, "v": 0.581, "h": 74, "alt": 380, "move": "blink"},
			{"id": "raccoon", "a": "ein", "name": "Waschbär", "clue": "Wer röstet Marshmallows am Feuer?", "u": 0.15, "v": 0.44, "h": 96, "move": "bob"},
			{"id": "mushrooms", "a": "", "name": "Fliegenpilze", "clue": "Rote Hüte mit weißen Punkten …", "u": 0.47, "v": 0.47, "h": 70, "move": "wobble"},
			{"id": "squirrel", "a": "ein", "name": "Eichhörnchen", "clue": "Wer sammelt Eicheln?", "u": 0.55, "v": 0.83, "h": 76, "move": "hop"},
			{"id": "kingfisher", "a": "ein", "name": "Eisvogel", "clue": "Ein blauer Blitz über dem Bach!", "u": 0.84, "v": 0.6, "h": 60, "alt": 120, "move": "hover"},
			{"id": "heron", "a": "ein", "name": "Reiher", "clue": "Manchmal fliegt ein großer Vogel vorbei …", "u": 0.5, "v": 0.7, "h": 96, "alt": 420, "move": "flyby", "secret": true},
		],
	},
	"beach": {
		"name": "Leuchtturmstrand",
		"bg": "res://assets/bg/world_beach.jpg",
		"fg": "res://assets/props/fg_beach.png",
		"walk": [0.02, 0.38, 0.98, 0.985],
		"far_scale": 0.62,
		"start": [0.5, 0.88],
		"blockers": [[0.17, 0.93, 0.17, 0.09], [0.05, 0.42, 0.07, 0.13]],
		"props": [
			["umbrella", 0.30, 0.56, 300, false],
			["umbrella", 0.64, 0.45, 260, true],
			["rocks", 0.88, 0.64, 150, false],
			["dunegrass", 0.13, 0.67, 170, false],
			["boat", 0.33, 0.9, 150, false],
			["dunegrass", 0.95, 0.95, 190, true],
		],
		"mote": Color(1.0, 1.0, 1.0, 0.7),
		"hello": "Juhu, das Meer! Hier gibt es bestimmt tolle Fotos!",
		"targets": [
			{"id": "starfish", "a": "ein", "name": "Seestern", "clue": "Wer liegt im Felsentümpel?", "u": 0.19, "v": 0.9, "h": 56, "move": "wobble"},
			{"id": "crab", "a": "eine", "name": "Krabbe", "clue": "Wer läuft seitwärts?", "u": 0.40, "v": 0.70, "h": 70, "move": "scuttle"},
			{"id": "sandcastle", "a": "eine", "name": "Sandburg", "clue": "Ein Schloss aus Sand!", "u": 0.74, "v": 0.76, "h": 120, "move": "still"},
			{"id": "turtle", "a": "eine", "name": "Schildkröte", "clue": "Wer krabbelt langsam zum Wasser?", "u": 0.55, "v": 0.45, "h": 66, "move": "crawl"},
			{"id": "seagull", "a": "eine", "name": "Möwe", "clue": "Wer kreist kreischend über dem Strand?", "u": 0.5, "v": 0.6, "h": 70, "alt": 300, "move": "glide"},
			{"id": "seal", "a": "eine", "name": "Robbe", "clue": "Wer sonnt sich bei den Leuchtturm-Felsen?", "u": 0.89, "v": 0.235, "h": 70, "move": "peek", "secret": true},
		],
	},
}

## Birds and bugs that fly past during the car-ride minigame.
const RIDE_ANIMALS := ["duck", "heron", "kingfisher", "seagull", "butterfly"]


static func list_targets(id: String) -> Array:
	var out := []
	for t in DATA[id]["targets"]:
		if not t.get("secret", false):
			out.append(t)
	return out


static func secret_target(id: String) -> Dictionary:
	for t in DATA[id]["targets"]:
		if t.get("secret", false):
			return t
	return {}


static func next_level(id: String) -> String:
	var i := ORDER.find(id)
	if i >= 0 and i + 1 < ORDER.size():
		return ORDER[i + 1]
	return ""
