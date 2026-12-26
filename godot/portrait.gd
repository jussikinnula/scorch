class_name Portrait
extends Control
## Who won the game, as a picture over how it ended: the tank of the winner, or the emblem of the team, in a halo
## (client/components/WinnerPortrait.tsx). The tank is the model of the field with depth, and turns slowly.

var tank: Node3D
var age := 0.0


static func of_tank(type: String, color: Color, high: float) -> Portrait:
	var made := Portrait.new()
	made._halo(high)
	var view := SubViewport.new()
	view.own_world_3d = true
	view.transparent_bg = true
	view.msaa_3d = Viewport.MSAA_4X
	view.size = Vector2i(int(high * 3.6), int(high * 2.0))
	var camera := Camera3D.new()
	camera.fov = 18.0
	camera.look_at_from_position(Vector3(0, 0.22, 0.95), Vector3(0, 0.07, 0))
	view.add_child(camera)
	for light in [[Vector3(0.8, 1.0, 0.7), Color("fff0d0"), 1.7], [Vector3(-1.0, 0.5, -0.6), Color("ffb04a"), 2.2], [Vector3(-0.6, 0.4, 1.0), Color("8ea6e0"), 0.6]]:
		var lamp := DirectionalLight3D.new()
		lamp.look_at_from_position(light[0], Vector3.ZERO)
		lamp.light_color = light[1]
		lamp.light_energy = light[2]
		view.add_child(lamp)
	var world := WorldEnvironment.new()
	world.environment = Environment.new()
	world.environment.background_mode = Environment.BG_COLOR
	world.environment.background_color = Color(0, 0, 0, 0)
	world.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	world.environment.ambient_light_color = Color("9aa4c8")
	world.environment.ambient_light_energy = 0.5
	view.add_child(world)
	made.tank = Tanks.make(type, Field.TANK_WIDTH, color, true, 1.0)
	Tanks.aim(made.tank, 32.0)
	view.add_child(made.tank)
	made.add_child(view)
	made._picture(view.get_texture(), Vector2(high * 1.8, high))
	return made


static func of_team(team: int, high: float) -> Portrait:
	var made := Portrait.new()
	made._halo(high)
	made._picture(Field.EMBLEMS[team], Vector2.ONE * high * 0.72)
	return made


func _halo(high: float) -> void:
	custom_minimum_size = Vector2(high * 1.8, high)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	var halo := ColorRect.new()
	halo.material = ShaderMaterial.new()
	halo.material.shader = load("res://shaders/halo.gdshader")
	_put(halo, Vector2.ONE * high * 1.7)


func _picture(texture: Texture2D, wide: Vector2) -> void:
	var picture := TextureRect.new()
	picture.texture = texture
	picture.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	picture.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_put(picture, wide)


func _put(what: Control, wide: Vector2) -> void:
	what.mouse_filter = Control.MOUSE_FILTER_IGNORE
	what.set_anchors_preset(Control.PRESET_CENTER)
	what.offset_left = -wide.x / 2.0
	what.offset_right = wide.x / 2.0
	what.offset_top = -wide.y / 2.0
	what.offset_bottom = wide.y / 2.0
	add_child(what)


func _process(delta: float) -> void:
	age += delta
	if tank != null:
		tank.rotation.y = -0.5 + 0.35 * sin(age * 0.5)
