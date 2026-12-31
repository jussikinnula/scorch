extends SceneTree
## Writes each kind of material that the native game draws with to godot/baked, for package.mjs --shaders:
##
##   <the Godot binary> --headless --path godot --script <this file>
##
## The engine compiles beforehand only the shaders of the materials that are in files, and the game makes its own in code.
## Those of its shaders are found by the files of these, and the others from the field that the game draws behind its menu
## to be ready, with a tank of each type and a shot of each shape beside it. Only the kind matters and not the colours, so
## there is one of each kind, and a small picture stands for those in them.

const TO := "res://baked"

var kinds := {}
var texture := PlaceholderTexture2D.new()


func _initialize() -> void:
	DirAccess.make_dir_recursive_absolute(TO)
	_shaders_in("res://")
	var shaders := kinds.size()
	var field := DepthField.new()
	field.dirt_shader = load("res://shaders/dirt.gdshader")
	root.add_child(field)
	await process_frame
	field.start({"width": 1280, "height": 720, "wind": 0, "terrain": range(1280).map(func(_x): return [500, 720]),
		"tanks": [{"id": 0, "x": 640, "y": 500, "angle": 60, "energy": 100, "shield": 100, "shieldMax": 100}]})
	for type in Field.TYPES:
		field.space.add_child(Tanks.make(type, Tanks.WIDTHS[type], Color.RED, true, 1.0))
	for weapon in field.projectiles.shapes:
		if not field.projectiles.shapes[weapon] is Dictionary:
			continue
		for warhead in [false, true]:
			field.space.add_child(Models.shot(weapon, field.projectiles.shapes[weapon], warhead))
	await process_frame
	_materials_of(field)
	for i in kinds.size():
		var problem := ResourceSaver.save(kinds.values()[i], "%s/%d.tres" % [TO, i])
		if problem != OK:
			push_error("The material %d was not written: %s" % [i, error_string(problem)])
	print("%d materials of shaders and %d others" % [shaders, kinds.size() - shaders])
	if shaders == 0 or kinds.size() == shaders:
		push_error("Some of the materials were not found")
	field.queue_free()
	await process_frame
	quit()


func _shaders_in(folder: String) -> void:
	for each in DirAccess.get_directories_at(folder):
		if not each.begins_with(".") and each != "addons":
			_shaders_in(folder.path_join(each))
	for each in DirAccess.get_files_at(folder):
		if each.ends_with(".gdshader"):
			var made := ShaderMaterial.new()
			made.shader = load(folder.path_join(each))
			kinds[folder.path_join(each)] = made


func _materials_of(node: Node) -> void:
	_look_into(node)
	for each in node.get_children(true):
		_materials_of(each)


## The materials that a node or a mesh has.
func _look_into(what: Object) -> void:
	for each in what.get_property_list():
		if each.type != TYPE_OBJECT or not each.usage & PROPERTY_USAGE_STORAGE:
			continue
		var value = what.get(each.name)
		if value is Material:
			_add(value)
		elif value is Mesh:
			_look_into(value)
			for i in value.get_surface_count():
				if value.surface_get_material(i) != null:
					_add(value.surface_get_material(i))


func _add(material: Material) -> void:
	if material.next_pass != null:
		_add(material.next_pass)
	# Those with a shader of the game were found by its file
	if material is ShaderMaterial:
		return
	var made: Material = material.duplicate()
	made.next_pass = null
	var kind := [material.get_class()]
	for each in made.get_property_list():
		if not each.usage & PROPERTY_USAGE_STORAGE:
			continue
		var value = made.get(each.name)
		match each.type:
			TYPE_BOOL, TYPE_INT:
				kind.append(value)
			TYPE_FLOAT:
				kind.append(value != 0.0)
			TYPE_OBJECT:
				kind.append(value != null)
				if value is Texture2D:
					made.set(each.name, texture)
	kinds[str(kind)] = made
