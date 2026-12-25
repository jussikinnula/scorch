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
	for file in ["music", "fonts", "front.jpg"]:
		# A folder keeps its name, and is put into the target
		add_shared_object(root.path_join("client/assets").path_join(file), [], place)
	add_shared_object(root.path_join("dist/rules/node.mjs"), [], place.path_join("rules"))
	# The runtime: package.mjs puts it here. Without it the game looks for the Node of the computer
	var node := root.path_join("dist/runtime/" + ("macos/node" if mac else "windows/node.exe"))
	if FileAccess.file_exists(node):
		add_shared_object(node, [], "Contents/Helpers/rules" if mac else "rules")
	else:
		push_warning("The package has no runtime for the rules: %s is missing" % node)
