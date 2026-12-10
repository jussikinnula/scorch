"""Drives the original game in DOSBox-X with no window and no display server, e.g. on macOS: the keys are
typed by ADDKEY of DOSBox-X, and the picture is recorded to a video by its DX-CAPTURE, which ffmpeg reads.

The files of the game are in $SCORCH_DOS/game (by default /tmp/dos/game), and $SCORCH_DOS/cfg.base is a
SCORCH.CFG that the game has written (change a setting in the main menu and press c).

    python capture.py para p1      a tank drops a Heavy Riot Bomb beside itself, with parachutes
    python capture.py free n1      the same without parachutes
    python capture.py track p1     where the tanks and the parachute are, frame by frame, after the shot

The land is random, so some runs show no fall: the tank stood at the bottom, or the bomb rolled away.
"""
import os, re, subprocess, sys
import numpy as np

D = os.environ.get("SCORCH_DOS", "/tmp/dos")
CFG = dict(MAXPLAYERS=2, GRAPHICS_MODE="640x480", MAX_WIND=0, STATUS_BAR="On", FREE_MARKET="Off", TUNNELLING="Off",
           HOSTILE_ENVIRONMENT="Off", SKY="Plain", MTN_PERCENT="0.000000", SOUND="Off", INITIAL_CASH=100000,
           FALLING_DELAY=1000)

# The keys, as (milliseconds from the start of DOSBox-X, buttons, milliseconds between the buttons).
# ADDKEY knows enter, space, escape, tab, the arrows, home, end, pgup and pgdown, and the letters.
START = [(9000, "s", 0), (11000, "a enter enter", 300), (13000, "b enter enter", 300)]
# Both players buy the same, so that it does not matter whose turn is first. The Heavy Riot Bomb is two up
# from the end of the weapons, and the parachute the sixth of the accessories; d is Done.
BOMBS = "end up up space"
PARACHUTES = "tab down down down down down space"
def buy(what): return [(at, what, 200) for at in (17000, 24000)] + [(21500, "d", 0), (28500, "d", 0)]
# The Heavy Riot Bomb at a power of 5: it comes down beside the tank whatever the angle is
DROP = [(34000, "tab", 0), (34500, " ".join(["pgdown"] * 13), 150), (37500, "space", 0)]


# With the clock of DOS set to the same moment before the game starts, the game is the same every time:
# the same land, the same places of the tanks and the same first turn. So one run shows the field, and the
# next ones aim at it. A change of the settings that the land is made from changes the game.
CLOCK = ["date 03-15-1995", "time 12:00:00"]
# The Baby Roller is the 13th of the weapons and the Shield the 9th of the accessories
ROLLERS = "home " + " ".join(["down"] * 12) + " space"
SHIELD = "tab " + " ".join(["down"] * 8) + " space"
# Napalm is the 9th of the weapons, and Hot Napalm the 10th: the burnt dirt was measured with them
NAPALMS = "home " + " ".join(["down"] * 8) + " space down space"
# A turn that puts the Shield up (s chooses it, e engages it) and fires what the tank has, as it is aimed
def shield_up(at): return [(at, "s", 0), (at + 600, "e", 0), (at + 1200, "space", 0)]


def aim(at, turns, power, gap=80):
    """A turn that takes the next weapon, turns the turret clockwise by so many degrees and sets the power, up from
    the 200 of a new tank. Returns the keys and when they are done: the shot is fired then with space."""
    ups, ones = divmod(power - 200, 15)
    set_power = at + 700 + gap * turns
    keys = [(at, "tab", 0), (at + 400, " ".join(["right"] * turns), gap),
            (set_power, " ".join(["pgup"] * ups + ["up"] * ones), gap)]
    return keys, set_power + gap * (ups + ones) + 600


def run(name, keys, limit=50, cycles=30000, pre=(), **over):
    """Plays the keys and records cap_<name>/scorch_001.avi (scorch_000.avi is the text mode before the game).
    pre is commands of DOS that are run before the keys are set, such as CLOCK."""
    s = open(f"{D}/cfg.base", "rb").read().decode("latin1")
    for k, v in {**CFG, **over}.items():
        s, n = re.subn(r"(?m)^" + k + r"=[^\r\n]*", f"{k}={v}", s)
        assert n == 1, k
    open(f"{D}/game/SCORCH.CFG", "wb").write(s.encode("latin1"))
    cap = f"{D}/cap_{name}"
    os.makedirs(cap)
    lines = list(pre)
    for at, buttons, gap in keys:
        bs = buttons.split()
        # A DOS command line is short: a long row of buttons is typed by several commands, each at its own time
        while bs:
            line, n = f"addkey p{at} {bs[0]}", 1
            while n < len(bs) and len(line) + len(f" p{gap} {bs[n]}") < 110:
                line += f" p{gap} {bs[n]}"
                n += 1
            lines.append(line)
            at += gap * n
            bs = bs[n:]
    # DOSBox-X takes only a few -c commands, and a new AUTOTYPE replaces the one before: the keys are
    # set to be typed by ADDKEY commands in a batch file, which then starts the game under the capture
    lines.append("dx-capture /v scorch")
    open(f"{D}/game/GO.BAT", "wb").write(("\r\n".join(lines) + "\r\n").encode("latin1"))
    cmd = ["dosbox-x", "-fastlaunch", "-nomenu", "-time-limit", str(limit), "-set", "dosbox machine=svga_s3",
           "-set", f"cpu cycles={cycles}", "-set", "mixer nosound=true", "-set", f"dosbox captures={cap}",
           "-c", f"mount c {D}/game", "-c", "c:", "-c", "go.bat"]
    env = dict(os.environ, SDL_VIDEODRIVER="dummy", SDL_AUDIODRIVER="dummy")
    subprocess.run(cmd, env=env, cwd=D, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def frames(name, start, dur):
    """The frames of a part of the video (70 a second in 640x480), as an array of frames x 480 x 640 x 3."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(start), "-t", str(dur), "-i",
                          f"{D}/cap_{name}/scorch_001.avi", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                         stdout=subprocess.PIPE).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, 480, 640, 3)


def white(f):
    """The white pixels of the field, which a parachute is: without the frame, the pointer and the text of the wind."""
    w = (f[:, :, 0] > 240) & (f[:, :, 1] > 240) & (f[:, :, 2] > 240)
    w[:40] = False; w[:60, 560:] = False; w[232:256, 312:336] = False; w[:, :4] = False; w[:, 636:] = False
    return w


def track(name, start=37, dur=12):
    """Prints the frames in which a tank moves: the columns and the bottom row of the treads (grey 121) of each."""
    last = None
    for i, f in enumerate(frames(name, start, dur)):
        g = (f[:, :, 0] == 121) & (f[:, :, 1] == 121) & (f[:, :, 2] == 121); g[:40] = False
        ys, xs = np.nonzero(g)
        tanks = []
        for x in sorted(set(xs)):
            if not tanks or x - tanks[-1][-1] > 40: tanks.append([x])
            else: tanks[-1].append(x)
        pos = tuple((int(t[0]), int(t[-1]), int(ys[np.isin(xs, t)].max())) for t in tanks)
        if pos != last: print(i, pos, "white", int(white(f).sum()))
        last = pos


if __name__ == "__main__":
    what, name = sys.argv[1], sys.argv[2]
    if what == "para": run(name, START + buy(BOMBS + " " + PARACHUTES) + DROP)
    elif what == "free": run(name, START + buy(BOMBS) + DROP)
    else: track(name)
