extends SceneTree
## Checks that each weapon goes off in its own way, by what the server tells of it: which have a ball of fire and which are
## the dirt they move, and that the wedges, the rays of sparks and the falling dirt are read right. Run with:
## godot --headless --path godot --script dust_test.gd

var checked := 0
var failed := 0
var field: Field


func _initialize() -> void:
	_run.call_deferred()


func _check(right: bool, what: String) -> void:
	checked += 1
	if not right:
		failed += 1
		printerr("Not so: ", what)


## A flat land, with nothing on it.
func _begin() -> void:
	var land := []
	for x in 1280:
		land.append([400, 720])
	field.start({"width": 1280, "height": 720, "terrain": land, "tanks": [], "wind": 0, "scenery": {"sky": "plain", "seed": 2}})
	for each in field.blasts.get_children():
		each.free()
	field.dust.puffs.clear()


func _run() -> void:
	field = Field.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	root.add_child(field)
	field.sounds.silent = true
	var dust: Dust = field.dust
	for weapon in field.sounds.weapons:
		_begin()
		var kind: String = field.sounds.weapons[weapon].kind
		field.explode(Vector2(600, 380), 40.0, weapon, -1)
		var balls := field.blasts.get_child_count()
		_check(balls == (0 if kind in ["dirt", "charge", "digger", "disrupter", "liquid"] else 1), "%s has %d balls" % [weapon, balls])
		_check(field.is_quiet() or balls == 1, "%s keeps the round waiting" % weapon)
		if kind in ["dirt", "riot", "digger", "disrupter", "roller"]:
			_check(not dust.puffs.is_empty() and not dust.clods.is_empty(), "%s throws up dust and dirt" % weapon)

	_begin()
	field.explode(Vector2(600, 380), 2.0, "sandhog", -1)
	_check(field.blasts.get_child_count() == 0 and dust.holes.size() == 1, "a sandhog goes into the ground with no fire")

	# The wedge of a charge goes the way of the circles that are cut
	_begin()
	field.explode(Vector2(600, 380), 8.0, "riot-charge", -1)
	_check(dust.puffs.is_empty() and dust.charges.size() == 1, "a charge waits for its wedge")
	field.change([{"op": "carve", "x": 630, "y": 380, "r": 15}, {"op": "carve", "x": 660, "y": 380, "r": 30}], [], [])
	_check(dust.charges.is_empty() and not dust.puffs.is_empty(), "and is shown with it")
	_check(dust.puffs.all(func(puff): return puff.goes.x > absf(puff.goes.y)), "to where the turret points")

	_begin()
	field.explode(Vector2(600, 300), 8.0, "dirt-charge", -1)
	field.change([{"op": "fill", "x": 630, "y": 300, "r": 15}, {"op": "fill", "x": 680, "y": 300, "r": 40}], [], [])
	_check(dust.clods.size() > 40 and dust.clods.all(func(clod): return clod.has("ends")), "a Dirt Charge throws its dirt as from a hose")

	# A tank that goes up in sparks is told as a Riot Blast
	_begin()
	field.explode(Vector2(600, 380), 8.0, "riot-blast", -1)
	var holes := []
	for way in [0, 1]:
		for i in range(1, 6):
			holes.append({"op": "carve", "x": 600 + (i * 8 if way == 0 else 0), "y": 380 - (i * 8 if way == 1 else 0), "r": 4})
	field.change(holes, [], [])
	_check(dust.sparks.size() == 6 and dust.rims.size() == 10 and dust.puffs.is_empty(), "each ray of holes has its sparks")

	# The dust of a digger comes when the dirt over its tunnels falls, and not when other dirt does
	_begin()
	field.explode(Vector2(600, 400), 4.0, "digger", -1)
	dust.puffs.clear()
	field.change([{"op": "carve", "x": 600, "y": 440, "r": 20}], [], [])
	_check(dust.puffs.is_empty() and dust.holes.size() == 1, "a digger raises none as it digs")
	field.change([{"op": "settle"}], [], [])
	_check(not dust.puffs.is_empty() and dust.holes.is_empty(), "but as the dirt falls in")
	_check(dust.puffs.all(func(puff): return absf(puff.at.x - 600) < 60 and puff.age < 0.0), "over its tunnels, once it is down")

	_begin()
	field.explode(Vector2(600, 400), 16.0, "earth-disrupter", -1)
	dust.puffs.clear()
	dust._run_pulses(0.5)
	_check(dust.puffs.any(func(puff): return puff.at.x > 900) and dust.puffs.any(func(puff): return puff.at.x < 300), "the pulse of an Earth Disrupter runs both ways")
	dust._run_pulses(2.0)
	_check(dust.pulses.is_empty(), "to the ends of the field")

	_begin()
	field.explode(Vector2(600, 400), 150.0, "plasma-blast", -1)
	_check(not field.blasts.get_child(0).burning and dust.get_children().any(func(each): return each is Plasma and each.radius == 150.0), "a Plasma Blast is a cloud, and its light")
	_check(is_equal_approx(field.blasts.get_child(0).life, 2.3), "for as long as in the game")
	print("%d things of the weapons checked, %d failed" % [checked, failed])
	quit(1 if failed > 0 else 0)
