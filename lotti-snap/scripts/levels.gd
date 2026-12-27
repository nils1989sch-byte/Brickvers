extends RefCounted
## All level content. The world is real 3D (meters): x = right, z = towards the camera,
## y = up. Animals are flat 2D cut-outs standing in that world.
## h = height of the animal in meters, alt = how high above the ground it flies/sits.
## bounds = [x_min, z_min, x_max, z_max] of the area Lotti can walk in.
## bg is only used as painted thumbnail on the map.

const ORDER := ["garden", "forest", "beach"]

const DATA := {
	"garden": {
		"name": "Sonnengarten",
		"bg": "res://assets/bg/world_garden.jpg",
		"bounds": [-15.0, -10.0, 15.0, 10.5],
		"start": [0.0, 8.5],
		"mote": Color(1.0, 0.96, 0.62, 0.8),
		"hello": "Komm, wir machen Fotos im Sonnengarten!",
		"targets": [
			{"id": "snail", "a": "eine", "name": "Schnecke", "clue": "Wer trägt sein Haus auf dem Rücken?", "x": -3.2, "z": 5.0, "h": 0.38, "move": "crawl"},
			{"id": "butterfly", "a": "ein", "name": "Schmetterling", "clue": "Wer tanzt um die Sonnenblumen?", "x": -6.6, "z": 3.2, "h": 0.38, "alt": 1.6, "move": "flutter"},
			{"id": "ladybug", "a": "ein", "name": "Marienkäfer", "clue": "Rot mit Punkten – auf einem Busch!", "x": 3.5, "z": 2.85, "h": 0.2, "alt": 0.98, "move": "crawl_small"},
			{"id": "hedgehog", "a": "ein", "name": "Igel", "clue": "Wer schleppt einen Apfel herum?", "x": 3.0, "z": 6.0, "h": 0.5, "move": "patrol"},
			{"id": "frog", "a": "ein", "name": "Frosch", "clue": "Wer hüpft im Teich?", "x": 8.7, "z": -0.8, "h": 0.45, "alt": 0.08, "move": "hop"},
			{"id": "bunny", "a": "ein", "name": "Hase", "clue": "Psst! Wer nascht da Gemüse?", "x": -10.6, "z": -2.0, "h": 0.55, "alt": 0.28, "move": "peek", "secret": true},
		],
	},
	"forest": {
		"name": "Waldzeltplatz",
		"bg": "res://assets/bg/world_forest.jpg",
		"bounds": [-14.0, -10.0, 11.5, 10.5],
		"start": [0.0, 8.0],
		"mote": Color(1.0, 0.84, 0.5, 0.7),
		"hello": "Im Wald ist es so gemütlich! Wer wohnt hier wohl?",
		"targets": [
			{"id": "owl", "a": "eine", "name": "Eule", "clue": "Wer sitzt müde oben im Baum?", "x": 2.55, "z": -4.7, "h": 0.55, "alt": 3.3, "move": "blink"},
			{"id": "raccoon", "a": "ein", "name": "Waschbär", "clue": "Wer röstet Marshmallows am Feuer?", "x": -7.6, "z": -2.6, "h": 0.75, "move": "bob"},
			{"id": "mushrooms", "a": "", "name": "Fliegenpilze", "clue": "Rote Hüte mit weißen Punkten …", "x": -1.6, "z": 0.55, "h": 0.45, "move": "wobble"},
			{"id": "squirrel", "a": "ein", "name": "Eichhörnchen", "clue": "Wer sammelt Eicheln?", "x": 4.0, "z": 5.0, "h": 0.5, "move": "hop"},
			{"id": "kingfisher", "a": "ein", "name": "Eisvogel", "clue": "Ein blauer Blitz über dem Bach!", "x": 12.4, "z": -1.5, "h": 0.38, "alt": 1.1, "move": "hover"},
			{"id": "heron", "a": "ein", "name": "Reiher", "clue": "Manchmal fliegt ein großer Vogel vorbei …", "x": 0, "z": -2, "h": 1.0, "alt": 6.5, "move": "flyby", "secret": true},
		],
	},
	"beach": {
		"name": "Leuchtturmstrand",
		"bg": "res://assets/bg/world_beach.jpg",
		"bounds": [-15.5, -8.0, 15.5, 10.5],
		"start": [0.0, 8.0],
		"mote": Color(1.0, 1.0, 1.0, 0.7),
		"hello": "Juhu, das Meer! Hier gibt es bestimmt tolle Fotos!",
		"targets": [
			{"id": "starfish", "a": "ein", "name": "Seestern", "clue": "Wer liegt im Felsentümpel?", "x": -10.5, "z": 5.0, "h": 0.36, "alt": 0.06, "move": "wobble"},
			{"id": "crab", "a": "eine", "name": "Krabbe", "clue": "Wer läuft seitwärts?", "x": -2.0, "z": 3.5, "h": 0.42, "move": "scuttle"},
			{"id": "sandcastle", "a": "eine", "name": "Sandburg", "clue": "Ein Schloss aus Sand!", "x": 7.0, "z": 4.0, "h": 0.85, "move": "still"},
			{"id": "turtle", "a": "eine", "name": "Schildkröte", "clue": "Wer krabbelt langsam zum Wasser?", "x": 1.0, "z": -6.0, "h": 0.45, "move": "crawl"},
			{"id": "seagull", "a": "eine", "name": "Möwe", "clue": "Wer kreist kreischend über dem Strand?", "x": 0, "z": -1, "h": 0.55, "alt": 3.6, "move": "glide"},
			{"id": "seal", "a": "eine", "name": "Robbe", "clue": "Wer sonnt sich bei den Leuchtturm-Felsen?", "x": 10.3, "z": -8.4, "h": 0.7, "alt": 0.9, "move": "peek", "secret": true},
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
