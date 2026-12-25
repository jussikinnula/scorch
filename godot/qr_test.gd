extends SceneTree
## Compares the QR codes of qr.gd with those of the web game (client/components/fixtures/qrcodes.json). Run with:
## godot --headless --path godot --script qr_test.gd

const QrScript := preload("res://qr.gd")


func _init() -> void:
	var path := ProjectSettings.globalize_path("res://").path_join("../client/components/fixtures/qrcodes.json")
	var codes = JSON.parse_string(FileAccess.get_file_as_string(path))
	if codes == null:
		printerr("The codes were not read from ", path)
		quit(1)
		return
	var failed := 0
	for each in codes:
		# The web game chooses the mask that is the easiest to read, this one is told it: one of them must be the same
		var same := false
		for mask in 8:
			var rows: Array = QrScript.encode(each.text, mask).map(func(row): return "".join(Array(row).map(str)))
			same = same or rows == each.rows
		if not same:
			failed += 1
			printerr("The code of %s differs" % each.text)
	print("%d codes checked, %d failed" % [codes.size(), failed])
	quit(1 if failed > 0 or codes.is_empty() else 0)
