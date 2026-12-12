# Measuring the original game

Scripts that run the original Scorched Earth 1.5 in DOSBox-X without a display, press its keys and read the result from screenshots. They are how the numbers in [docs/ORIGINAL.md](../../docs/ORIGINAL.md) were measured. They are rough tools of a measurement, not part of the game.

They need Linux with `dosbox-x`, `Xvfb`, `xdotool`, ImageMagick (`import`) and Python with `numpy` and `Pillow` (and `scipy` for `icons.py`), and the files of the game in `/tmp/dos/game` (the path is written into the scripts).

- `harness.py` starts the game with a settings file of its own (640x480, no wind, traces on), sends keys, takes screenshots and reads the numbers of the status bar. The digits are recognised by their shape, which is learned once by stepping the power from 200 to 209 (`glyphs.json`).
- `icons.py` chooses each tank icon for the first player with the mouse, starts a game, and measures the tank on the field. The mouse of the game takes only relative motion under Xvfb (`xdotool mousemove_relative`, after a click lets DOSBox-X capture it), steps of 2 to the side are lost in rounding, and a click must be held a moment (`mousedown`, a pause, `mouseup`) to be seen. The cursor is found by what changes on a screenshot when it moves, leaving out the red stripes, which move by themselves, and the caret of the name field.
- `capture.py` needs no display server, so it also runs on macOS (`brew install dosbox-x ffmpeg`, Python with `numpy`): the keys are typed by `ADDKEY` of DOSBox-X and the screen is recorded to a video by its `DX-CAPTURE`. It makes a tank drop a Heavy Riot Bomb beside itself, with or without parachutes, and tells where the tanks and the parachute are in each frame. With the clock of DOS set before the game (`CLOCK`), every run is the same game, so that a first run shows the field and the next ones aim a shot at it (`aim`): the roller on a shield and the dirt blackened by Napalm were measured so. The files of the game are in `$SCORCH_DOS/game`, and `$SCORCH_DOS/cfg.base` is a `SCORCH.CFG` written by the game.
- `tankicons.py` runs as `capture.py` does and captures the seven tank icons (issue 229): each player steps its icon with I before Done, the last one is made a computer with Tab so that it can have the triple turret, and the script reads from the video which icon each player had and cuts its tank out of the field by its colour. It needs `scipy` too.
- `exp.py` plays a game of two players to measure the damage of an explosion: it finds the tanks by their colours, sets the angle and the power for a shot that lands at a wanted place (with the measured ballistics), fires, and reads the energy of the other tank on its turn.

What was learned about driving the game is in docs/ORIGINAL.md, "The settings file".

In WSL `/tmp` is emptied when the distribution stops, so there the game can be kept elsewhere, e.g. `SCORCH_DOS=/root/dos` for `icons.py`.
