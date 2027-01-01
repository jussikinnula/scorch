@tool
extends EditorExportPlugin
## What beside.gd looks for. It is put there by the export, and not after it, because on a Mac the signature of the
## bundle covers these files too.


func _get_name() -> String:
	return "Beside"


func _export_begin(features: PackedStringArray, _debug: bool, _path: String, _flags: int) -> void:
	if not (features.has("windows") or features.has("macos")):
		return
	var root := ProjectSettings.globalize_path("res://").path_join("..").simplify_path()
	var mac := features.has("macos")
	var place := "Contents/Resources" if mac else ""
	var assets := root.path_join("client/assets")
	add_shared_object(root.path_join("client/front/hero.jpg"), [], place)
	# One by one, for on a Mac a whole folder would be made a framework
	for folder in ["music", "fonts"]:
		for file in DirAccess.get_files_at(assets.path_join(folder)):
			add_shared_object(assets.path_join(folder).path_join(file), [], place.path_join(folder))
	for file in ["qjs.mjs", "qjsRead.mjs"]:
		add_shared_object(root.path_join("godot-dist/rules").path_join(file), [], place.path_join("rules"))
	for file in ["qjs-darwin-arm64", "qjs-darwin-x86_64"] if mac else ["qjs-windows-x86_64.exe"]:
		var runtime := root.path_join("godot-dist/quickjs").path_join(file)
		if FileAccess.file_exists(runtime):
			add_shared_object(runtime, [], "Contents/Helpers/quickjs" if mac else "quickjs")
		else:
			push_error("The package has no program for the rules: %s is missing" % runtime)
