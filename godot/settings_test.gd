extends SceneTree
## What was kept under the old name of the game is found under the new one, and what is kept there already is not lost:
##
##   godot --headless --path godot --script settings_test.gd

var failed := 0


func _init() -> void:
	var folder := OS.get_user_data_dir().path_join("settings_test")
	DirAccess.make_dir_recursive_absolute(folder)
	var old := folder.path_join("old.cfg")
	var new := folder.path_join("new.cfg")
	for each in [old, new]:
		DirAccess.remove_absolute(each)
	Settings.bring_old(old, new)
	_check("nothing is made when there is nothing old", not FileAccess.file_exists(new))
	_write(old, "loud")
	Settings.bring_old(old, new)
	_check("the old settings come along", _volume(new) == "loud")
	_check("the old ones stay where they were", _volume(old) == "loud")
	_write(new, "quiet")
	Settings.bring_old(old, new)
	_check("those kept since are not replaced", _volume(new) == "quiet")
	for each in [old, new, folder]:
		DirAccess.remove_absolute(each)
	print("%d failed" % failed)
	quit(1 if failed > 0 else 0)


func _check(what: String, right: bool) -> void:
	print("%s  %s" % ["passed" if right else "FAILED", what])
	failed += 0 if right else 1


func _write(path: String, volume: String) -> void:
	var file := ConfigFile.new()
	file.set_value("settings", "volume", volume)
	file.save(path)


func _volume(path: String) -> String:
	var file := ConfigFile.new()
	return file.get_value("settings", "volume", "") if file.load(path) == OK else ""
