extends SceneTree
## When the graphics get lower by themselves, and what of the settings of an older version is taken:
##
##   godot --headless --path godot --script quality_test.gd

var failed := 0


func _init() -> void:
	var auto := AutoQuality.new()
	_check("the graphics are high at first", auto.level == "high")
	_draw(auto, 60, 16.0)
	_check("and stay so when the frames come in time", auto.level == "high")
	_draw(auto, 0.7, 700.0)
	_draw(auto, 60, 16.0)
	_check("one long frame changes nothing", auto.level == "high")
	_draw(auto, 4, 30.0)
	_draw(auto, 10, 16.0)
	_check("nor do four slow seconds", auto.level == "high")
	_draw(auto, 7, 30.0)
	_check("slowness that lasts makes them medium", auto.level == "medium")
	_draw(auto, 4, 30.0)
	_check("which are judged anew", auto.level == "medium")
	_draw(auto, 4, 30.0)
	_check("and low, when it goes on", auto.level == "low")
	_draw(auto, 20, 100.0)
	_check("and nothing is lower than that", auto.level == "low")

	auto = AutoQuality.new()
	_draw(auto, 1, 16.0)
	for i in 11:
		_draw(auto, 0.06, 60.0)
		_draw(auto, 1.5, 16.0)
	_check("eleven jerks in a minute are let be", auto.level == "high")
	_draw(auto, 0.06, 60.0)
	_check("the twelfth makes them medium", auto.level == "medium")
	auto = AutoQuality.new()
	for i in 30:
		_draw(auto, 0.06, 60.0)
		_draw(auto, 6, 16.0)
	_check("jerks far from each other do not", auto.level == "high")

	auto = AutoQuality.new()
	for i in 30:
		_draw(auto, 1, 16.0)
		auto.pause()
		now += 5000.0
	_check("the time when the field is not seen is not judged", auto.level == "high")
	auto.know_screen(30.0)
	_draw(auto, 30, 1000.0 / 30.0)
	_check("nor is a screen that shows 30 pictures in a second", auto.level == "high")
	_draw(auto, 7, 1000.0 / 15.0)
	_check("but every other of them missing is slow", auto.level != "high")

	_check("what was chosen is taken", Settings.kept_quality({"graphics": "high", "quality": "low"}) == "high")
	_check("also when it was chosen before there was Auto", Settings.kept_quality({"quality": "medium"}) == "medium")
	_check("but high was written there without a choice", Settings.kept_quality({"quality": "high"}) == "auto")
	_check("and what is not known is Auto", Settings.kept_quality({"graphics": "best"}) == "auto" and Settings.kept_quality({}) == "auto")
	print("%d failed" % failed)
	quit(1 if failed > 0 else 0)


var now := 0.0


## Frames for so many seconds, so many milliseconds apart.
func _draw(auto: AutoQuality, seconds: float, gap: float) -> void:
	for i in roundi(seconds * 1000.0 / gap):
		now += gap
		auto.frame(now)


func _check(what: String, right: bool) -> void:
	print("%s  %s" % ["passed" if right else "FAILED", what])
	failed += 0 if right else 1
