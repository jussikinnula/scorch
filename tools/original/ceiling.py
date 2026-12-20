"""A sandhog or a digger fired up into the ceiling of the Cavern (issue 491). Runs as capture.py does.

    python ceiling.py fire <name> <weapon> <turns> <power>   record a game in which the first tank fires it
    python ceiling.py dig <name> <from> <to>                  print what changed in the field, frame by frame
    python ceiling.py png <name> <second>                    save a frame of the video as <name>_<second>.png

<weapon> is the place of the weapon in the list of the shop, counted from 1: the Baby Digger is 20, the Digger 21,
the Heavy Digger 22, the Baby Sandhog 23, the Sandhog 24 and the Heavy Sandhog 25. <turns> turns the turret
anticlockwise from the 60 degrees of a new tank, and <power> is set up from the 200 of a new tank. The clock of DOS is set
before the game, so every run is the same game, with the ground and the ceiling in the same places.
"""
import sys
import numpy as np
from PIL import Image
import capture
from capture import CLOCK, START, frames, run, D


def buy(n):
    """Both players buy the same, so that it does not matter whose turn is first. The first page of the shop ends
    with the Digger (21), and End goes there; a Down from it shows the next page, which takes a while to draw, and
    keys pressed meanwhile are lost."""
    keys = []
    for at in (17000, 24000):
        if n <= 21:
            keys.append((at, " ".join(["down"] * (n - 1)) + " space", 200))
        else:
            keys.append((at, "pgdown", 0))
            if n > 22:
                keys.append((at + 2500, " ".join(["down"] * (n - 22)), 300))
            keys.append((at + 3700, "space", 0))
    return keys + [(21500, "d", 0), (28500, "d", 0)]


def fire(name, weapon, turns, power, gap=100):
    """The first tank takes the weapon, turns the turret up from the 60 degrees of a new tank (to the right) by so
    many degrees, or down when turns is negative, sets the power and fires. On this tank Right raises the turret
    and Left lowers it."""
    at = 34000
    ups, ones = divmod(power - 200, 15)
    turn = ["right"] * turns if turns > 0 else ["left"] * -turns
    keys = [(at, "tab", 0)]
    at += 500
    for k in (turn, ["pgup"] * ups + ["up"] * ones):
        if k:
            keys.append((at, " ".join(k), gap))
            at += gap * len(k) + 300
    keys.append((at + 300, "space", 0))
    run(name, START + buy(weapon) + keys, limit=60, pre=CLOCK, SKY="Cavern", FIRE_DELAY=400)


def is_dirt(f):
    """The dirt of the field: the colour of the top left corner, which is the ceiling."""
    return (np.abs(f - f[45, 5]).sum(axis=2) < 12)


def dig(name, start, end):
    """Each frame in which the dirt changes, against the first frame: how many pixels of dirt are gone and how
    many are new (dirt that fell), and the box of those that are gone."""
    fs = frames(name, start, end - start).astype(int)
    first = is_dirt(fs[0])
    first[:40] = False
    last = None
    for i, f in enumerate(fs[1:], 1):
        d = is_dirt(f)
        d[:40] = False
        gone, new = first & ~d, d & ~first
        state = (int(gone.sum()), int(new.sum()))
        if state != last and gone.any():
            ys, xs = np.nonzero(gone)
            print(f"{start + i / 70:7.3f}s  gone {state[0]:6d}  new {state[1]:6d}  x {xs.min()}-{xs.max()}  y {ys.min()}-{ys.max()}")
        last = state


if __name__ == "__main__":
    what, name = sys.argv[1], sys.argv[2]
    if what == "fire":
        fire(name, *map(int, sys.argv[3:6]))
    elif what == "dig":
        dig(name, float(sys.argv[3]), float(sys.argv[4]))
    else:
        t = float(sys.argv[3])
        Image.fromarray(frames(name, t, 1 / 70)[0]).save(f"{D}/{name}_{t}.png")
