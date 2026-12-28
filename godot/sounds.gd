class_name Sounds
extends Node2D
## What is heard: the effects of the web game, written as files by sounds.mjs, and its music. The server does not say
## that a tank fired, fell or was destroyed, or that something landed: these are told from how the shots and the tanks
## change, by the rules of client/sound/events.ts and client/hooks/useFieldView.ts.
##
## It is a child of the field, so that an effect is heard from where it happens.

const TANK_HEIGHT := 12.0
const LAUNCH_REACH := 80.0
const LEAST_EXPLOSION := 16.0
const LEAST_FALL := 8.0
const FALL_GRAVITY := 900.0
## How much dirt that lands is as loud as it gets, in columns or pixels of radius (DIRT_MOST).
const DIRT_MOST := 150.0
## The least time between two of the same sound, in seconds.
const SAME_GAP := 0.09
## How long what goes on goes on after it was last told, and how fast it falls silent, in seconds.
const HELD := 0.3
const RELEASE := 0.2
const CLANG_FULL := 50.0
## The flight tone of the original (client/sound/events.ts): its pitch in hertz as a shot leaves, how much higher it is for
## each pixel of the original above that place or for each that the shot moves in a step, and its limits.
const FLIGHT_START := 1010.0
const FLIGHT_PER_PIXEL := 7.94
const FLIGHT_PER_SPEED := 74.0
const FLIGHT_LEAST := 75.0
const FLIGHT_MOST := 6000.0
const FASTEST := 40.0
const ORIGINAL_SCALE := 2.0
const SPEED_PER_POWER := 0.02 * 2.0 / 0.0375
## The pitch of the wave that the tone is made of, before it is played faster or slower.
const TONE := 1000.0
const FLIGHT_VOLUME := 0.021
const MUSIC_VOLUME := 0.25
const FADE := 1.5
const VERSIONS := {"funky": 2, "destroyed": 2, "tank-blows": 3, "shield-hit": 2}
const TRACKS := {"title": ["title"], "game": ["game01", "game02", "game03", "game04", "game05", "game06", "game07", "game08"],
	"thunder": ["thunder01", "thunder02"], "market": ["market"], "victory": ["victory"], "defeat": ["defeat"], "draw": ["draw"]}

## Of each weapon: its kind, its damage, what it is fired with and what it sounds like as it goes off.
var weapons: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://weapons.json"))
## The two fields have sounds of their own, but there is one switch for all that is heard.
var muted: bool:
	get:
		return AudioServer.is_bus_mute(0)
## A scene of the reference is seen in silence, as in the web game.
var silent := false
## The height that what flies was fired from, or nothing when nothing flies, and the pitch of its tone now.
var left_at := INF
var pitch := 0.0
var size := Vector2(1280, 720)
## The shots as they were told the last two times, and how many things have gone off since the last.
var shots: Array = []
var earlier: Array = []
var went_off := 0
var blasted := false
var last_blast := 640.0
## The explosions of destroyed tanks that were told as shots, by their ids: they are not heard as shots.
var deaths := {}
var burning := {}
var streams := {}
var made := {}
## What goes on now, by its name: its player, and when it was last told.
var held := {}
var track := ""
var music: AudioStreamPlayer


## All of them are read at the start, and not in the middle of the first explosion.
func _ready() -> void:
	for file in ResourceLoader.list_directory("res://sounds"):
		if file.ends_with(".ogg"):
			streams[file.get_basename()] = load("res://sounds/" + file)
	streams.flight = _tone()


func start(field_size: Vector2) -> void:
	size = field_size
	quiet()
	shots = []
	earlier = []
	went_off = 0
	blasted = false
	deaths.clear()
	burning.clear()
	left_at = INF


## Silences what goes on: the round is over.
func quiet() -> void:
	for sound in held.values():
		sound.player.queue_free()
	held.clear()


## The effects stop in the middle while the game is paused, and go on after it. The music plays all the time.
func hold_still(still: bool) -> void:
	for each in get_children():
		if each is AudioStreamPlayer2D:
			each.stream_paused = still


func mute(silent: bool) -> void:
	AudioServer.set_bus_mute(0, silent)
	if OS.has_feature("web"):
		JavaScriptBridge.eval("if (window.scorchMusic) window.scorchMusic.muted = %s" % str(muted))


## Plays a sound at a place on the field, in one of its versions. Many of the same at once are heard as one.
func play(sound: String, x: float, always := false) -> void:
	var now := Time.get_ticks_msec() / 1000.0
	if silent or not always and now - made.get(sound, -1.0) < SAME_GAP:
		return
	made[sound] = now
	var file := sound
	if VERSIONS.has(sound):
		file = "%s-%d" % [sound, randi_range(1, VERSIONS[sound])]
	var player := _player(file, x)
	player.finished.connect(player.queue_free)
	player.play()


func _player(file: String, x: float) -> AudioStreamPlayer2D:
	print_verbose("sound ", file)
	var player := AudioStreamPlayer2D.new()
	player.stream = streams[file]
	player.position = Vector2(clampf(x, 0.0, size.x), size.y / 2.0)
	# As loud from everywhere: only the side it is heard from differs, and not all the way (client/sound/stereo.ts)
	player.attenuation = 0.0
	player.max_distance = 100000.0
	player.panning_strength = 0.7
	player.bus = "Flight" if file == "flight" else "Effects"
	add_child(player)
	return player


## Something that goes on for as long as it is told.
func _hold(sound: String, x: float) -> void:
	if silent:
		return
	if not held.has(sound):
		var player := _player(sound, x)
		if player.stream is AudioStreamOggVorbis:
			player.stream.loop = true
		player.play()
		held[sound] = {"player": player, "told": 0.0, "loud": FLIGHT_VOLUME if sound == "flight" else 1.0}
	held[sound].told = 0.0
	held[sound].player.position.x = clampf(x, 0.0, size.x)
	held[sound].player.volume_linear = held[sound].loud


func _process(delta: float) -> void:
	for sound in held.keys():
		var each: Dictionary = held[sound]
		each.told += delta
		if each.told > HELD:
			each.player.volume_linear = each.loud * maxf(0.0, 1.0 - (each.told - HELD) / RELEASE)
		if each.told > HELD + RELEASE:
			each.player.queue_free()
			held.erase(sound)


func say(x: float) -> void:
	play("bubble", x)


func beam(from: Vector2, to: Vector2, weapon: String, tanks: Array) -> void:
	blasted = true
	if weapon != "lightning":
		went_off += 1
		play("zap", (from.x + to.x) / 2.0)
		return
	play("thunder", to.x)
	for tank in tanks:
		if tank.energy > 0 and absf(tank.x - to.x) <= _half(tank) and absf(tank.y - TANK_HEIGHT - to.y) < 2.0:
			await get_tree().create_timer(0.13).timeout
			play("struck", to.x)
			return


func burn(id: int, x: float, weapon: String) -> void:
	went_off += 1
	blasted = true
	# Heard once, when it starts: what is told after that is the same fire spreading
	if not burning.has(id):
		play("burn-hot" if weapon == "hot-napalm" else "burn", x, true)
	burning[id] = true


func explode(at: Vector2, radius: float, weapon: String, last: bool, tanks: Array) -> void:
	went_off += 1
	blasted = true
	last_blast = at.x
	var known: Dictionary = weapons.get(weapon, {})
	var sound: String = "nuke" if last else known.get("explosion", "click")
	if sound == "explosion" and radius < LEAST_EXPLOSION:
		sound = "click"
	match sound:
		"nuke":
			play("nuke-80" if radius < 115.0 else "nuke-150", at.x, true)
		"explosion":
			var nearest := 20
			for each in [40, 80, 150]:
				if absf(each - radius) < absf(nearest - radius):
					nearest = each
			play("explosion-%d-%d" % [nearest, randi_range(1, 3)], at.x, true)
		"dirt":
			_dirt(radius / DIRT_MOST, at.x)
		_:
			play(sound, at.x, sound != "click")
	if sound in ["nuke", "explosion", "funky"]:
		_hit(at, radius, known, last, tanks)


## A tank that the projectile struck clangs, the louder the more it takes, and a shield that is reached zaps.
func _hit(at: Vector2, radius: float, known: Dictionary, last: bool, tanks: Array) -> void:
	if known.get("kind") == "sandhog":
		return
	for tank in tanks:
		if tank.energy <= 0:
			continue
		var middle := Vector2(tank.x, tank.y - TANK_HEIGHT / 2.0)
		var share := maxf(0.0, 1.0 - at.distance_to(middle) / maxf(1.0, radius))
		if tank.shield > 0:
			if at.distance_to(Vector2(tank.x, tank.y)) < radius + 30.0:
				play("shield-hit", tank.x)
			continue
		var below := TANK_HEIGHT if known.get("kind") == "roller" else 0.0
		if last or absf(at.x - tank.x) > _half(tank) or at.y < tank.y - TANK_HEIGHT or at.y > tank.y + below:
			continue
		var damage: float = known.get("damage", 0) * share
		play("tank-hit-%d" % (1 if damage < CLANG_FULL * 0.4 else 2 if damage < CLANG_FULL * 0.8 else 3), tank.x)


func _dirt(amount: float, x: float) -> void:
	play("dirt-%d" % (1 if amount < 0.3 else 2 if amount < 0.75 else 3), x)


static func _half(tank: Dictionary) -> float:
	return tank.get("width", 28.0) / 2.0


func _among(id: int, told: Array) -> bool:
	return told.any(func(shot): return int(shot.id) == id)


## The shots are told: what is new was fired, what is gone without going off landed, and what works on the ground goes on.
func tell_shots(now: Array, tanks: Array, thrown_from: Vector2) -> void:
	for shot in now:
		var id := int(shot.id)
		if _among(id, shots):
			continue
		if shot.has("part"):
			if not shot.has("landed"):
				var y := thrown_from.y if thrown_from != Vector2.INF else float(shot.y)
				play("chirp-%d" % [100, 250, 400, 550, 700][clampi(roundi((y / size.y * 720.0 - 100.0) / 150.0), 0, 4)], shot.x, true)
			continue
		for tank in tanks:
			var top := Vector2(tank.x, tank.y - TANK_HEIGHT)
			if tank.energy <= 0 and absf(shot.x - tank.x) <= 4.0 and absf(shot.y - tank.y) <= LAUNCH_REACH:
				deaths[id] = true
			elif not deaths.has(id) and top.distance_to(Vector2(shot.x, shot.y)) <= LAUNCH_REACH:
				var launch: String = weapons.get(shot.weapon, {}).get("launch", "shot")
				if launch != "none":
					play("launch-" + launch, shot.x)
				break
	var landed: Array = []
	for shot in shots:
		var over: bool = shot.x >= 0 and shot.x <= size.x and shot.y < size.y - 4
		if over and not deaths.has(int(shot.id)) and not _among(int(shot.id), now):
			landed.append(shot)
	if landed.size() > went_off:
		var stopped := landed.any(func(shot): return _absorbed(shot, tanks))
		play("shield-hit" if stopped else "click", landed[0].x)
	for shot in now:
		if shot.has("landed"):
			match weapons.get(shot.weapon, {}).get("kind", ""):
				"roller":
					_hold("roll", shot.x)
				"digger", "sandhog":
					_hold("dig", shot.x)
	went_off = 0
	earlier = shots
	shots = now
	_fly(tanks)


## The tone of what flies, when it is chosen in the settings: one voice, for the highest or the fastest of them.
func _fly(tanks: Array) -> void:
	var by: String = Settings.values.flight
	var flying := shots.filter(func(shot): return not shot.has("landed") and not shot.has("part") and not deaths.has(int(shot.id)))
	if flying.is_empty():
		left_at = INF
	if by == "off" or flying.is_empty():
		pitch = 0.0
		if held.has("flight"):
			held.flight.told = maxf(held.flight.told, HELD)
		return
	for shot in flying:
		if _among(int(shot.id), earlier) and left_at != INF:
			continue
		left_at = shot.y
		for tank in tanks:
			var top := Vector2(tank.x, tank.y - TANK_HEIGHT)
			if top.distance_to(Vector2(shot.x, shot.y)) <= LAUNCH_REACH:
				left_at = top.y
	var told := flight_pitch(by, flying, earlier, left_at)
	# How fast a shot is that was just fired is not known yet
	if told < 0.0:
		return
	pitch = told
	_hold("flight", flying.reduce(func(sum, shot): return sum + shot.x, 0.0) / flying.size())
	held.flight.player.pitch_scale = pitch / TONE


## The pitch in hertz by the height or by the speed, or less than nothing when it is not known.
static func flight_pitch(by: String, flying: Array, before: Array, from: float) -> float:
	var higher := -INF
	if by == "height":
		var top: float = flying.map(func(shot): return shot.y).min()
		higher = FLIGHT_PER_PIXEL * (from - top) / ORIGINAL_SCALE
	else:
		for shot in flying:
			for was in before:
				if int(was.id) != int(shot.id) or was.has("landed"):
					continue
				var speed := Vector2(shot.x - was.x, shot.y - was.y).length() / 0.05 / SPEED_PER_POWER * 0.02
				# More than that went through a wall to the other side
				if speed <= FASTEST:
					higher = maxf(higher, FLIGHT_PER_SPEED * speed)
	return -1.0 if higher == -INF else clampf(FLIGHT_START + higher, FLIGHT_LEAST, FLIGHT_MOST)


## A square wave, as of the speaker of a PC. The bus it is on dulls it, so that it does not sting.
static func _tone() -> AudioStreamWAV:
	var made := AudioStreamWAV.new()
	made.format = AudioStreamWAV.FORMAT_16_BITS
	made.mix_rate = 96000
	var samples := PackedByteArray()
	samples.resize(96 * 100 * 2)
	for i in 96 * 100:
		samples.encode_s16(i * 2, 32767 if i % 96 < 48 else -32767)
	made.data = samples
	made.loop_mode = AudioStreamWAV.LOOP_FORWARD
	made.loop_end = 96 * 100
	return made


## Whether a shot that is gone was flying into the plain shield of another tank.
func _absorbed(shot: Dictionary, tanks: Array) -> bool:
	for was in earlier:
		if int(was.id) != int(shot.id) or shot.has("landed"):
			continue
		var at := Vector2(shot.x, shot.y)
		var way := (at - Vector2(was.x, was.y)) * 1.5
		for tank in tanks:
			if tank.energy <= 0 or tank.shield <= 0 or tank.get("deflects", false) or tank.get("repels", 0) or int(tank.id) == int(shot.owner):
				continue
			var middle := Vector2(tank.x, tank.y)
			if Geometry2D.get_closest_point_to_segment(middle, at, at + way).distance_to(middle) <= 31.0:
				return true
	return false


## The dirt and the tanks have changed: what fell, broke, drove or got a shield is told from how they were.
func change(before: Array, now: Array, fell: int, parachutes: Array, types: Dictionary) -> void:
	if fell > 0:
		_dirt(fell / DIRT_MOST, last_blast)
	var longest := 0.0
	var at := 0.0
	for tank in now:
		for was in before:
			if int(was.id) != int(tank.id):
				continue
			if was.energy > 0 and tank.energy <= 0:
				play("destroyed", tank.x)
				_blow_up(tank.x)
			if tank.y - was.y >= LEAST_FALL:
				var time := sqrt(2.0 * (tank.y - was.y) / FALL_GRAVITY) * (2.0 if parachutes.has(tank.id) else 1.0)
				if time > longest:
					longest = time
					at = tank.x
			if tank.energy > 0:
				if tank.x != was.x:
					_hold("drive-" + types.get(int(tank.id), "tank"), tank.x)
				if was.energy > 0 and tank.energy > was.energy:
					play("battery", tank.x)
				if tank.shield > 0 and (tank.shield > was.shield or tank.shieldMax != was.shieldMax):
					play("shield-up", tank.x)
			_shield(was, tank)
	if longest > 0.0:
		play("fall-%d" % (1 if longest < 0.25 else 2 if longest < 0.6 else 3 if longest < 1.0 else 4), at)
	blasted = false


func _shield(was: Dictionary, tank: Dictionary) -> void:
	var gone: bool = tank.shield <= 0
	if was.shield <= 0 or tank.shield >= was.shield or (not gone and tank.shieldMax != was.shieldMax):
		return
	var turns: bool = was.get("deflects", false) or was.get("repels", 0) > 0
	if not blasted and not turns:
		return
	if not blasted:
		play("bounce" if was.get("deflects", false) else "push", tank.x)
	if gone:
		play("shield-down", tank.x)
	elif blasted:
		play("shield-hit", tank.x)


## The steel creaks until the tank blows up, 1.2 seconds after it was destroyed (DEATH_DELAY).
func _blow_up(x: float) -> void:
	await get_tree().create_timer(1.2).timeout
	play("tank-blows", x)


## The music of where the game is, as trackOf in client/sound/music.ts. A piece fades out as the next begins.
func play_music(next: String) -> void:
	if next == track:
		return
	track = next
	print_verbose("music ", track)
	var file: String = "%s.mp3" % TRACKS[track].pick_random()
	# The end of a game is told once, and then the title comes on: the others go on with another piece
	var once := track in ["victory", "defeat", "draw"]
	if OS.has_feature("web"):
		# The browser plays a long piece better than the engine, which would unpack all of it into the memory. It lets
		# nothing be heard before the page is touched, so it is tried again then
		JavaScriptBridge.eval("""(() => {
			const old = window.scorchMusic;
			if (old) { const fade = setInterval(() => { old.volume = Math.max(0, old.volume - 0.02); if (old.volume === 0) { old.pause(); clearInterval(fade); } }, 100); }
			const music = window.scorchMusic = new Audio('music/%s');
			music.volume = %f; music.muted = %s; music.loop = %s;
			if (!music.loop) music.onended = () => { music.src = 'music/title.mp3'; music.loop = true; music.play(); };
			const start = () => { if (window.scorchMusic === music) music.play().catch(() => addEventListener('pointerdown', start, { once: true })); };
			start();
		})()""" % [file, MUSIC_VOLUME, str(muted), str(not once)])
		return
	if music != null:
		var old := music
		var fading := create_tween().set_ignore_time_scale()
		fading.tween_property(old, "volume_linear", 0.0, FADE)
		fading.tween_callback(old.queue_free)
		music = null
	# The pieces are those of the web game: 44 MB that are not copied here
	var path := Beside.path("music/" + file)
	if not FileAccess.file_exists(path):
		return
	music = AudioStreamPlayer.new()
	music.bus = "Music"
	music.stream = AudioStreamMP3.load_from_file(path)
	music.stream.loop = not once
	music.volume_linear = MUSIC_VOLUME
	add_child(music)
	music.play()
	if once:
		music.finished.connect(play_music.bind("title"))
