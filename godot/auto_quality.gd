class_name AutoQuality
## The graphics that a computer is given when the player has not chosen them: high, until it has drawn slowly. The rule
## and its numbers are those of the web game (AUTO in client/quality.ts), which tells where they come from. It goes by
## the time between the frames: slowness that lasts, and jerks that come in bursts. It only steps down, so that it never
## jumps between the levels. The web game has one step to take, and this two.

const LEVELS := ["high", "medium", "low"]
## In milliseconds, as all the times here.
const WINDOW := 2000.0
const SLOW_FRAME := 25.0
const SLOW_SHARE := 0.3
const SLOW_WINDOWS := 3
const STUTTER := 50.0
const STUTTERS := 12
const STUTTER_TIME := 60000.0

var level: String = LEVELS[0]
## A screen that shows 30 pictures in a second is not a slow computer: its own time between them is not judged.
var slow_frame := SLOW_FRAME
var from := -1.0
var last := -1.0
var frames := 0
var slow := 0
var slow_windows := 0
## When the jerks still remembered were, the oldest first.
var stutters: Array[float] = []


## How many pictures the screen shows in a second, or less than one when it does not tell.
func know_screen(rate: float) -> void:
	slow_frame = maxf(SLOW_FRAME, 1500.0 / rate) if rate >= 1.0 else SLOW_FRAME


## No frames are judged for a while: the field is not seen, or the window is not the one that is used.
func pause() -> void:
	from = -1.0
	last = -1.0


## A frame was drawn at this time. Tells whether the level changed.
func frame(at: float) -> bool:
	var first := last < 0.0
	var gap := at - last
	last = at
	if from < 0.0:
		_begin(at)
	if first or level == LEVELS[-1]:
		return false
	frames += 1
	if gap > slow_frame:
		slow += 1
	if gap > STUTTER:
		stutters.append(at)
	while not stutters.is_empty() and stutters[0] <= at - STUTTER_TIME:
		stutters.pop_front()
	var down := stutters.size() >= STUTTERS
	if at - from >= WINDOW:
		slow_windows = slow_windows + 1 if float(slow) / frames > SLOW_SHARE else 0
		down = down or slow_windows >= SLOW_WINDOWS
		_begin(at)
	if down:
		level = LEVELS[LEVELS.find(level) + 1]
		# The lower level is judged anew
		slow_windows = 0
		stutters.clear()
		_begin(at)
	return down


func _begin(at: float) -> void:
	from = at
	frames = 0
	slow = 0
