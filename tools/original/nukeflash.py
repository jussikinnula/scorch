"""Whether the original flashes when a nuke goes off (issue 237), with no display server, as capture.py runs the game.

    python nukeflash.py run <name> <weapon> <scale> <sky>   e.g. run nNb n Normal Black
    python nukeflash.py read <name>                         the colour of the sky, frame by frame, around the hit

The weapon is m (Missile), bn (Baby Nuke), n (Nuke) or dh (Death's Head), which both players buy; the first player
drops it beside itself at a power of 5, as capture.py drops a Heavy Riot Bomb. The scale is the Explosion Scale and the
sky the SKY of SCORCH.CFG (Plain, Shaded, Sunset, Stars, Storm, Cavern, Black). The clock of DOS is set (CLOCK), so the
land, and so the place of the hit, are the same in every run.

Each run needs a folder of its own ($SCORCH_DOS with its game and cfg.base): runs side by side in one folder write the
same SCORCH.CFG and GO.BAT, and every one of them then plays the settings of the last.
"""
import subprocess, sys
import numpy as np
import capture

# Where each weapon is in the list of the shop, from the top
PLACE = {"m": 1, "bn": 2, "n": 3, "dh": 7}


def run(name, weapon, scale, sky):
    item = "home " + " ".join(["down"] * PLACE[weapon]) + " space"
    buy = [(at, item, 200) for at in (17000, 24000)] + [(21500, "d", 0), (28500, "d", 0)]
    capture.run(name, capture.START + buy + capture.DROP, limit=55, pre=capture.CLOCK, EXPLOSION_SCALE=scale, SKY=sky)


def read(name, start=36, dur=18):
    """Prints each change of the colour of the sky far from the hit (row 40 and row 250 of the right edge), and the
    bands of the sky in the first frame after the first change."""
    raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(start), "-t", str(dur), "-i",
                          f"{capture.D}/cap_{name}/scorch_001.avi", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                         stdout=subprocess.PIPE).stdout
    f = np.frombuffer(raw, np.uint8).reshape(-1, 480, 640, 3)
    last, changed = None, None
    for i, frame in enumerate(f):
        now = (tuple(int(v) for v in frame[40, 600]), tuple(int(v) for v in frame[250, 600]))
        if now != last:
            print(f"{start + i / 70:7.3f} s", now)
            if last is not None and changed is None: changed = i
        last = now
    if changed is not None:
        column, at = f[changed + 5][:, 630], None
        for y in range(480):
            colour = "#%02x%02x%02x" % tuple(int(v) for v in column[y])
            if colour != at: print(f"  row {y}: {colour}")
            at = colour


if __name__ == "__main__":
    if sys.argv[1] == "run": run(*sys.argv[2:6])
    else: read(sys.argv[2])
