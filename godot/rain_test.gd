extends SceneTree
## Checks that the rain clouds and their rainbows come in the same rounds and at the same times as in the web game, against
## the examples in rainbow.json, which a test of it writes (client/components/godotRainbow.test.ts). Run with:
## godot --headless --path godot --script rain_test.gd


func _initialize() -> void:
	var failed := 0
	var checked := 0
	for each in Rain.bows.rounds:
		checked += 1
		if Rain.rains_in(each) != each.rains:
			failed += 1
			printerr("Not the same rain: ", each.sky, " ", each.seed)
		for told in each.get("weather", []):
			var now := Rain.weather(int(each.seed), told.seconds)
			for part in ["cloud", "rain", "bow", "x", "shape"]:
				checked += 1
				if absf(now[part] - told[part]) > 0.0001:
					failed += 1
					printerr("Not the same %s in round %d: %s, not %s" % [part, each.seed, now[part], told[part]])
	print("%d things of the rain checked, %d failed" % [checked, failed])
	quit(1 if failed > 0 else 0)
