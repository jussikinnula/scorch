extends SceneTree
## Shows the pictures of a folder one after another, for film.mjs to have the engine write them as a film.

var files: PackedStringArray
var folder := ""
var at := 0
var shown := TextureRect.new()


func _initialize() -> void:
	folder = OS.get_cmdline_user_args()[0]
	files = DirAccess.get_files_at(folder)
	files.sort()
	shown.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.add_child(shown)
	_next()
	process_frame.connect(_next)


func _next() -> void:
	if at >= files.size():
		quit()
		return
	shown.texture = ImageTexture.create_from_image(Image.load_from_file(folder.path_join(files[at])))
	at += 1
