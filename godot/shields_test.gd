extends SceneTree
## Checks what is told of the shields from the shots, the explosions and the tanks, as client/components/shieldEvents.test.ts
## does in the web game. Run with: godot --headless --path godot --script shields_test.gd

const FRAME := 0.05

var checked := 0
var failed := 0


func _init() -> void:
	_test_life()
	_test_hits()
	_test_bounce()
	_test_kinds()
	print("%d checked, %d failed" % [checked, failed])
	quit(1 if failed > 0 else 0)


func _check(right: bool, what: String) -> void:
	checked += 1
	if not right:
		failed += 1
	print("passed  " if right else "FAILED  ", what)


func _tank(more := {}) -> Dictionary:
	var tank := {"id": 1, "x": 500.0, "y": 400.0, "energy": 100, "shield": 100, "shieldMax": 100}
	tank.merge(more, true)
	return tank


## The shields of a round in which a tank has been for a while.
func _round(tank: Dictionary) -> Shields:
	var shields := Shields.new()
	shields.start()
	shields.follow(FRAME, [tank])
	return shields


func _wait(shields: Shields, tank: Dictionary, time: float) -> void:
	for i in roundi(time / FRAME):
		shields.follow(FRAME, [tank])


func _fly(shields: Shields, tanks: Array, way: Array, owner := 0) -> void:
	for at in way:
		shields.tell_shots([{"id": 7, "owner": owner, "x": at[0], "y": at[1]}], tanks)


func _test_life() -> void:
	var tank := _tank()
	var shields := _round(tank)
	_check(shields.look(tank).grow == 1.0, "a shield that is up as the round is first seen does not grow")

	var none := _tank({"shield": 0, "shieldMax": 0})
	shields = _round(none)
	_check(shields.look(none).is_empty(), "a tank with no shield shows none")
	shields.follow(FRAME, [tank])
	_wait(shields, tank, Shields.GROW_TIME / 2.0)
	_check(absf(shields.look(tank).grow - 0.5) < 0.1, "one that goes up grows")
	_wait(shields, tank, Shields.GROW_TIME)
	_check(shields.look(tank).grow == 1.0, "until it is up")

	var purple := _tank({"deflects": true, "shieldMax": 150})
	shields.follow(FRAME, [purple])
	shields.follow(FRAME, [none])
	_wait(shields, none, Shields.FALL_TIME / 2.0)
	var seen := shields.look(none)
	_check(absf(seen.fall - 0.5) < 0.1 and seen.color == Shields.color_of(purple), "one that is used up bursts in the colour that it had")
	_wait(shields, none, Shields.FALL_TIME)
	_check(shields.look(none).is_empty(), "and is gone")

	shields = _round(tank)
	var wreck := _tank({"energy": 0, "shield": 0})
	shields.follow(FRAME, [wreck])
	_check(shields.look(wreck).is_empty(), "that of a tank that is destroyed does not burst")


func _test_hits() -> void:
	var tank := _tank()
	var shields := _round(tank)
	shields.explode(Vector2(460, 400), 5.0, [tank])
	_check(shields.look(tank).hit.y < 0.0, "an explosion that does not reach a shield does not hit it")
	shields.explode(Vector2(460, 400), 15.0, [tank])
	var hit: Vector3 = shields.look(tank).hit
	_check(hit.y >= 0.0 and absf(absf(hit.x) - PI) < 0.01, "one that does hits it on its own side")
	_wait(shields, tank, Shields.HIT_TIME + FRAME)
	_check(shields.look(tank).hit.y < 0.0, "and that is over in a moment")

	_fly(shields, [tank], [[380, 400], [440, 400]])
	shields.tell_shots([], [tank])
	_check(shields.look(tank).hit.y >= 0.0, "a shot that was flying into a shield and is gone was stopped by it")
	shields = _round(tank)
	_fly(shields, [tank], [[440, 400], [380, 400]])
	shields.tell_shots([], [tank])
	_check(shields.look(tank).hit.y < 0.0, "one that was flying away was not")
	_fly(shields, [tank], [[500, 390], [500, 350]], 1)
	_fly(shields, [tank], [[500, 390]], 1)
	shields.tell_shots([], [tank])
	_check(shields.look(tank).hit.y < 0.0, "nor one of its own tank")


func _test_bounce() -> void:
	var way := [[380, 380], [460, 395], [390, 370]]
	var tank := _tank({"deflects": true, "shieldMax": 150})
	var shields := _round(tank)
	_fly(shields, [tank], way)
	var bounce: Vector2 = shields.look(tank).bounce
	_check(is_equal_approx(bounce.y, Shields.PRESS) and cos(bounce.x) < -0.9, "a shot that turns back at a Force Shield dents it there")
	_wait(shields, tank, Shields.BOUNCE_TIME + FRAME)
	_check(shields.look(tank).bounce.y < 0.0, "until it has wobbled")
	_fly(shields, [tank], [[380, 380], [460, 395], [540, 410]])
	_check(shields.look(tank).bounce.y < 0.0, "one that flies on does not")
	var plain := _tank()
	shields = _round(plain)
	_fly(shields, [plain], way)
	_check(shields.look(plain).bounce.y < 0.0, "nor does a shield of another kind")


func _test_kinds() -> void:
	var mag := _tank({"repels": 1.6, "shieldMax": 50, "shield": 50})
	var shields := _round(mag)
	shields.explode(Vector2(480, 400), 30.0, [mag])
	_check(shields.look(mag).bars and shields.look(mag).hit.y < 0.0, "a Mag Deflector is two bars, with no bubble to hit")
	var large := _tank({"repels": 2.6, "laserproof": true, "shieldMax": 200})
	shields = _round(large)
	var seen := shields.look(large)
	_check(not seen.bars and seen.cells and seen.magnet and seen.left == 0.5, "a Super Mag is a bubble with the lines of a magnet")
	_check(not shields.look(large).is_empty() and not _round(_tank()).look(_tank()).cells, "a plain Shield has no cells")
