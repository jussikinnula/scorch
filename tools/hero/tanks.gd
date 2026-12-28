extends SceneTree
## Writes the tanks of the field with depth (godot/depth/tanks.gd) as glTF, for the picture of the site (hero.py):
##
##   godot --headless --path godot --import                                  # once, after a fresh checkout
##   godot --headless --path godot --script ../tools/hero/tanks.gd -- --out=<folder>


func _init() -> void:
	var out := ""
	for each in OS.get_cmdline_user_args():
		if each.begins_with("--out="):
			out = each.trim_prefix("--out=")
	# The colours only tell the paints apart: hero.py paints them anew
	for type in ["tank", "heavy", "car", "halftrack", "triple", "hover"]:
		var tank := Tanks.make(type, Tanks.WIDTHS[type], Color("b04030"), true, 1.0)
		tank.name = type
		Tanks.aim(tank, 0.0)
		_name_paints(tank)
		var document := GLTFDocument.new()
		var state := GLTFState.new()
		document.append_from_scene(tank, state)
		print(type, " ", error_string(document.write_to_filesystem(state, out.path_join(type + ".glb"))))
		tank.free()
	quit()


## Names each shape by its part and its paint, e.g. "Hull-coat", by which hero.py knows what it is.
func _name_paints(tank: Node3D) -> void:
	var shapes: Dictionary = Tanks.made["%s %s" % [tank.name, float(Tanks.WIDTHS[String(tank.name)])]]
	for part in shapes:
		var paints: Array = shapes[part].keys()
		for i in paints.size():
			tank.get_node(String(part)).get_child(i).name = "%s-%s" % [part, paints[i]]
