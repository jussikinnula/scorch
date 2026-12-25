@tool
extends EditorPlugin

var files := preload("files.gd").new()


func _enter_tree() -> void:
	add_export_plugin(files)


func _exit_tree() -> void:
	remove_export_plugin(files)
