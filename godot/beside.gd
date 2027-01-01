class_name Beside
## The files that are not in the package of the engine but beside it: the program of the rules, the music, the fonts and
## the picture of the menu. In the editor they are where the repository has them, and addons/beside puts them into an export.

const IN_REPOSITORY := {"music": "../client/assets/music", "hero.jpg": "../client/front/hero.jpg", "fonts": "../client/assets/fonts",
	"rules": "../godot-dist/rules", "quickjs": "../godot-dist/quickjs"}


## The whole path of a file, e.g. "music/title.mp3".
static func path(file: String) -> String:
	# An export has it in another form, so this is there only when the game runs from the repository
	if FileAccess.file_exists("res://project.godot"):
		var top := file.get_slice("/", 0)
		return ProjectSettings.globalize_path("res://").path_join(IN_REPOSITORY[top] + file.trim_prefix(top)).simplify_path()
	var program := OS.get_executable_path().get_base_dir()
	# A Mac has programs and the rest of the files in different places of the bundle, and signs them differently
	if OS.has_feature("macos"):
		return program.path_join("../Helpers" if file.begins_with("quickjs/") else "../Resources").path_join(file).simplify_path()
	return program.path_join(file)
