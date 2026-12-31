class_name Shields
extends RefCounted
## What happens to the shields and how it is shown on them, as in the web game (client/components/shieldBubble.ts and
## shieldEvents.ts): a hit sends sparks round the bubble from where it struck, a Force Shield that throws a projectile back
## dents there and wobbles like jelly, and a shield grows out of its tank and bursts as it comes down.
## The rules tell none of it, only where the shots are, the explosions and what is left of each shield. Unlike in the web
## game the bubble is as large as the shield is in the rules: how far it reaches is a thing to know.

const RADIUS := Field.SHIELD_RADIUS
## How far the panes of the bubbles go from the middle, against its radius: room for the pieces of one that bursts. The
## shaders know it too.
const ROOM := 2.4
## In seconds: how long a hit is seen, and how long a shield takes to go up and to come down.
const HIT_TIME := 0.65
const GROW_TIME := 0.9
const FALL_TIME := 1.0
## How long a projectile presses into a Force Shield, and how long that is seen.
const PRESS := 0.2
const BOUNCE_TIME := 1.8
## How near the bubble a projectile must turn to have been thrown back, in pixels, and how sharply: the cosine of the turn.
const BOUNCE_REACH := 24.0
const SHARP_TURN := 0.3
## How much further than it last flew between two tellings a projectile that is gone may have been from the shield.
const ABSORB_REACH := 1.5
const NEVER := -1e6

var now := 0.0
## By the id of the tank: when its shield went up and came down, what it was like, and where and when it was struck.
var lives := {}
## By the id of the shot: whose it is, and where it was told to be the last three times.
var ways := {}


## Another round begins. What is up already does not grow.
func start() -> void:
	lives.clear()
	ways.clear()


func follow(delta: float, tanks: Array) -> void:
	now += delta
	for tank in tanks:
		var id := int(tank.id)
		if tank.energy <= 0:
			lives.erase(id)
		elif tank.shield > 0:
			var life: Dictionary = lives.get(id, {})
			if life.is_empty() or life.down > NEVER:
				# One that is there as the tank is first seen has been up for long
				life = {"up": NEVER if life.is_empty() else now, "down": NEVER, "hit": {}, "bounce": {}}
				lives[id] = life
			life.was = tank
		elif not lives.has(id):
			lives[id] = {"up": NEVER, "down": now - FALL_TIME, "hit": {}, "bounce": {}, "was": tank}
		elif lives[id].down == NEVER:
			lives[id].down = now


static func is_up(tank: Dictionary) -> bool:
	return tank.energy > 0 and tank.shield > 0


## Whether it has a bubble: a Mag Deflector is two bars over the tank, as in the original.
static func is_bubble(tank: Dictionary) -> bool:
	return tank.get("repels", 0) <= 0 or tank.get("laserproof", false)


## As in the original: white, purple when it throws back, yellow when it pushes away and orange for a Super Mag.
static func color_of(tank: Dictionary) -> Color:
	if tank.get("laserproof", false):
		return Color("ffd786")
	if tank.get("repels", 0) > 0:
		return Color("ffff5d")
	return Color("ff5dff") if tank.get("deflects", false) else Color("d6eeff")


func explode(at: Vector2, radius: float, tanks: Array) -> void:
	for tank in tanks:
		if is_up(tank) and is_bubble(tank) and at.distance_to(Vector2(tank.x, tank.y)) <= RADIUS + radius:
			_strike(tank, "hit", at)


func tell_shots(told: Array, tanks: Array) -> void:
	var flying := {}
	for shot in told:
		if not shot.has("landed"):
			flying[int(shot.id)] = shot
	for id in ways.keys():
		if flying.has(id):
			continue
		if not told.any(func(shot): return int(shot.id) == id):
			_stop(ways[id], tanks)
		ways.erase(id)
	for id in flying:
		var way: Dictionary = ways.get_or_add(id, {"owner": int(flying[id].owner), "at": []})
		way.at.append(Vector2(flying[id].x, flying[id].y))
		if way.at.size() > 3:
			way.at.pop_front()
		if way.at.size() == 3:
			_turn(way, tanks)


## A shot is gone: a plain shield that it was flying into has stopped it.
func _stop(way: Dictionary, tanks: Array) -> void:
	if way.at.size() < 2:
		return
	var last: Vector2 = way.at[-1]
	var on: Vector2 = last + (last - way.at[-2]) * ABSORB_REACH
	for tank in tanks:
		if not is_up(tank) or tank.get("deflects", false) or tank.get("repels", 0) > 0 or int(tank.id) == way.owner:
			continue
		var middle := Vector2(tank.x, tank.y)
		if Geometry2D.get_closest_point_to_segment(middle, last, on).distance_to(middle) <= RADIUS + 1.0:
			_strike(tank, "hit", last)
			return


## It came in and went out again, and turned sharply near a Force Shield: that threw it back.
func _turn(way: Dictionary, tanks: Array) -> void:
	var came: Vector2 = way.at[1] - way.at[0]
	var went: Vector2 = way.at[2] - way.at[1]
	if came.normalized().dot(went.normalized()) > SHARP_TURN:
		return
	for tank in tanks:
		if not is_up(tank) or not tank.get("deflects", false) or int(tank.id) == way.owner:
			continue
		var middle := Vector2(tank.x, tank.y)
		var turned: Vector2 = way.at[1] - middle
		if turned.length() <= RADIUS + BOUNCE_REACH and came.dot(turned) < 0.0 and went.dot(way.at[2] - middle) > 0.0:
			_strike(tank, "bounce", way.at[1])
			return


func _strike(tank: Dictionary, kind: String, from: Vector2) -> void:
	if lives.has(int(tank.id)):
		lives[int(tank.id)][kind] = {"angle": (from - Vector2(tank.x, tank.y)).angle(), "at": now, "key": fposmod(from.x * 7.0 + from.y * 13.0, 97.0)}


## What the shield of a tank is like now, or nothing when there is none to see.
func look(tank: Dictionary) -> Dictionary:
	var life: Dictionary = lives.get(int(tank.id), {})
	if tank.energy <= 0 or life.is_empty():
		return {}
	var fall := clampf((now - life.down) / FALL_TIME, 0.0, 1.0) if life.down > NEVER else 0.0
	if fall >= 1.0:
		return {}
	var was: Dictionary = life.was
	var hit := Vector3(0, -1, 0)
	if not life.hit.is_empty() and now - life.hit.at < HIT_TIME:
		hit = Vector3(life.hit.angle, (now - life.hit.at) / HIT_TIME, life.hit.key)
	# The shot is drawn as it turns when this is told: so the dent is at its deepest then, and springs out from there
	var bounce := Vector2(0, -1)
	if not life.bounce.is_empty() and now - life.bounce.at < BOUNCE_TIME:
		bounce = Vector2(life.bounce.angle, now - life.bounce.at + PRESS)
	return {
		"color": color_of(was), "bars": not is_bubble(was), "half": was.get("width", Field.TANK_WIDTH) / 2.0,
		"cells": was.get("laserproof", false) or was.shieldMax >= 200, "magnet": was.get("laserproof", false),
		"left": clampf(was.shield / maxf(1.0, was.shieldMax), 0.0, 1.0), "key": float(int(tank.id) * 101 + 7),
		"grow": clampf((now - life.up) / GROW_TIME, 0.0, 1.0), "fall": fall, "hit": hit, "bounce": bounce, "now": fposmod(now, 3600.0)
	}


## Tells a shader what a shield is like. Returns whether there is anything to see.
func show_on(paint: ShaderMaterial, tank: Dictionary) -> bool:
	var is_now := look(tank)
	for each in is_now:
		paint.set_shader_parameter(each, is_now[each])
	return not is_now.is_empty()
