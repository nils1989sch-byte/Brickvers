extends RefCounted
## All level content: where every animal lives, how it moves and the clue that hints at it.
## Positions are fractions (u, v) of the background picture; v is the feet line for
## ground animals and the centre for flying ones. h = on-screen height in pixels.

const ORDER := ["garden", "forest", "beach"]

const DATA := {
	"garden": {
		"name": "Sonnengarten",
		"bg": "res://assets/bg/bg_garden.jpg",
		"ground": 0.925,
		"mote": Color(1.0, 0.96, 0.62, 0.8),
		"hello": "Komm, wir machen Fotos im Sonnengarten!",
		"targets": [
			{"id": "snail", "a": "eine", "name": "Schnecke", "clue": "Wer trägt sein Haus auf dem Rücken?", "u": 0.16, "v": 0.885, "h": 64, "move": "crawl"},
			{"id": "butterfly", "a": "ein", "name": "Schmetterling", "clue": "Wer tanzt um die Sonnenblumen?", "u": 0.29, "v": 0.40, "h": 70, "move": "flutter"},
			{"id": "ladybug", "a": "ein", "name": "Marienkäfer", "clue": "Rot mit schwarzen Punkten – ganz klein!", "u": 0.245, "v": 0.655, "h": 34, "move": "crawl_small"},
			{"id": "hedgehog", "a": "ein", "name": "Igel", "clue": "Wer schleppt einen Apfel herum?", "u": 0.47, "v": 0.86, "h": 84, "move": "patrol"},
			{"id": "frog", "a": "ein", "name": "Frosch", "clue": "Wer hüpft am Teich?", "u": 0.585, "v": 0.705, "h": 78, "move": "hop"},
			{"id": "bunny", "a": "ein", "name": "Hase", "clue": "Psst! Wer nascht da Gemüse?", "u": 0.115, "v": 0.735, "h": 82, "move": "peek", "secret": true},
		],
	},
	"forest": {
		"name": "Waldzeltplatz",
		"bg": "res://assets/bg/bg_forest.jpg",
		"ground": 0.93,
		"mote": Color(1.0, 0.84, 0.5, 0.7),
		"hello": "Im Wald ist es so gemütlich! Wer wohnt hier wohl?",
		"targets": [
			{"id": "owl", "a": "eine", "name": "Eule", "clue": "Wer sitzt müde oben im Baum?", "u": 0.205, "v": 0.30, "h": 86, "move": "blink", "anchor": "center"},
			{"id": "raccoon", "a": "ein", "name": "Waschbär", "clue": "Wer röstet Marshmallows am Feuer?", "u": 0.385, "v": 0.82, "h": 100, "move": "bob"},
			{"id": "mushrooms", "a": "", "name": "Fliegenpilze", "clue": "Rote Hüte mit weißen Punkten …", "u": 0.505, "v": 0.86, "h": 70, "move": "wobble"},
			{"id": "squirrel", "a": "ein", "name": "Eichhörnchen", "clue": "Wer sammelt Eicheln?", "u": 0.585, "v": 0.83, "h": 78, "move": "hop"},
			{"id": "kingfisher", "a": "ein", "name": "Eisvogel", "clue": "Ein blauer Blitz über dem Bach!", "u": 0.675, "v": 0.50, "h": 62, "move": "hover", "anchor": "center"},
			{"id": "heron", "a": "ein", "name": "Reiher", "clue": "Manchmal fliegt ein großer Vogel vorbei …", "u": 0.5, "v": 0.18, "h": 96, "move": "flyby", "anchor": "center", "secret": true},
		],
	},
	"beach": {
		"name": "Leuchtturmstrand",
		"bg": "res://assets/bg/bg_beach.jpg",
		"ground": 0.93,
		"mote": Color(1.0, 1.0, 1.0, 0.7),
		"hello": "Juhu, das Meer! Hier gibt es bestimmt tolle Fotos!",
		"targets": [
			{"id": "starfish", "a": "ein", "name": "Seestern", "clue": "Wer liegt im Felsentümpel?", "u": 0.085, "v": 0.735, "h": 58, "move": "wobble"},
			{"id": "crab", "a": "eine", "name": "Krabbe", "clue": "Wer läuft seitwärts?", "u": 0.24, "v": 0.89, "h": 72, "move": "scuttle"},
			{"id": "sandcastle", "a": "eine", "name": "Sandburg", "clue": "Ein Schloss aus Sand!", "u": 0.43, "v": 0.86, "h": 104, "move": "still"},
			{"id": "turtle", "a": "eine", "name": "Schildkröte", "clue": "Wer krabbelt langsam zum Wasser?", "u": 0.64, "v": 0.83, "h": 56, "move": "crawl"},
			{"id": "seagull", "a": "eine", "name": "Möwe", "clue": "Wer kreist kreischend über dem Meer?", "u": 0.74, "v": 0.26, "h": 70, "move": "glide", "anchor": "center"},
			{"id": "seal", "a": "eine", "name": "Robbe", "clue": "Wer sonnt sich bei den Leuchtturm-Felsen?", "u": 0.925, "v": 0.445, "h": 44, "move": "peek", "secret": true},
		],
	},
}

## Birds and bugs that fly past during the car-ride minigame.
const RIDE_ANIMALS := ["duck", "heron", "kingfisher", "seagull", "butterfly"]


static func level(id: String) -> Dictionary:
	return DATA[id]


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
