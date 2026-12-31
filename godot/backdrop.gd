class_name Backdrop
extends Control
## The battle that goes on behind the menu and the shop: the film of the web game, or its still picture. The film goes on
## only while it is seen, and not with the low graphics, which are for a slow computer.

static var still: Texture2D

var picture := TextureRect.new()
## It is never seen itself: its pictures take the place of the still one.
var film := VideoStreamPlayer.new()
var level := ""


func _ready() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE
	if still == null:
		var image := Image.new()
		if image.load(Beside.path("hero.jpg")) == OK:
			still = ImageTexture.create_from_image(image)
	picture.set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	picture.mouse_filter = MOUSE_FILTER_IGNORE
	# Not as bright as what glows
	picture.modulate = Color(0.62, 0.62, 0.68)
	add_child(picture)
	film.stream = load("res://menu.ogv")
	film.loop = true
	film.modulate.a = 0.0
	film.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(film)
	visibility_changed.connect(play)
	play()


## The graphics of the settings can change while it is seen, by the player or by Auto.
func _process(_delta: float) -> void:
	if level != Settings.level():
		play()


## Goes on, or stands still, as it is to now.
func play() -> void:
	level = Settings.level()
	var plays: bool = is_visible_in_tree() and level != "low"
	if plays and not film.is_playing():
		film.play()
	film.paused = not plays
	picture.texture = film.get_video_texture() if plays else still
