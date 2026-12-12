"""The tank icons of the original (issue 229), with no display server, as capture.py runs the game.

    python tankicons.py run <name> <presses>    e.g. run s1 1111111: seven players, the last a computer
    python tankicons.py read <name> <presses>   which icon each player had, and its tank on the field

Each player types a name, and presses I (the highlighted letter of the icons) as many times as its digit says, one a
0.6 seconds: a quicker press can be lost. Tab makes the last player a computer, for which the seventh icon, the triple
turret, can be chosen. Which icon each player starts with is not always the same, so the icon is read from the frame
before Done: the knob of the slider under the icons has a white edge. The tank is then cut out of the field by the
colour of its player. Run with GRAPHICS_MODE=640x480 (square pixels) or 360x480 (the default, twice as wide in the video).
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage
import capture

PER = 6000
COLOURS = [(255, 40, 40), (142, 223, 40), (162, 81, 255), (203, 203, 32), (40, 255, 255), (255, 40, 255), (243, 243, 243)]
MODE = os.environ.get("GRAPHICS_MODE", "640x480")
ACROSS = 2 if MODE == "360x480" else 1


def keys(presses):
    ks = [(9000, "s", 0)]
    for p, n in enumerate(presses):
        at = 11000 + p * PER
        ks.append((at, "abcdefg"[p] + " enter", 300))
        if p == len(presses) - 1: ks.append((at + 800, "tab", 0))
        ks += [(at + 1200 + i * 600, "i", 0) for i in range(n)]
        ks.append((at + 5000, "enter", 0))
    return ks


def frame(name, t):
    raw = capture.frames(name, t, 0.02)[0] if MODE == "640x480" else None
    if raw is None:
        p = f"{capture.D}/cap_{name}/f.png"
        os.system(f"ffmpeg -v error -y -ss {t} -i {capture.D}/cap_{name}/scorch_001.avi -frames:v 1 {p}")
        raw = np.asarray(Image.open(p).convert("RGB"))
    return raw.astype(int)[:, ::ACROSS]


def icon_of(img):
    """The icon chosen in a picker: the box above the white edge of the knob of the icon slider (155 pixels of grey 60)."""
    counts = [np.count_nonzero((img[y] == 60).all(-1)) for y in range(img.shape[0])]
    y = next(i for i, c in enumerate(counts) if 140 <= c <= 170)
    span = np.nonzero((img[y] == 60).all(-1))[0]
    knob = [c for c in np.nonzero((img[y + 2] == 255).all(-1))[0] if span.min() < c < span.max()]
    band = img[y - 20:y - 4]
    boxes = ((band == 0).all(-1) | (band == 121).all(-1)).any(0).astype(int)
    starts, stops = np.nonzero(np.diff(boxes) == 1)[0] + 1, np.nonzero(np.diff(boxes) == -1)[0] + 1
    centres = [(a + b) / 2 for a, b in zip(starts, stops) if b - a > 6]
    return int(np.argmin([abs(c - knob[0] - 2) for c in centres])) + 1


def cut(img, colour):
    """The tank of a colour on the field: '#' its colour, '@' the grey of the wheels and treads (121)."""
    m = (img == colour).all(-1); m[:45] = False
    labels, n = ndimage.label(ndimage.binary_dilation(m, iterations=2))
    best = max(range(1, n + 1), key=lambda i: ((labels == i) & m).sum())
    ys, xs = np.nonzero((labels == best) & m)
    sub = img[ys.min() - 1:ys.max() + 3, xs.min() - 1:xs.max() + 2]
    return ["".join("#" if tuple(v) == colour else "@" if tuple(v) == (121, 121, 121) else "." for v in row) for row in sub]


if __name__ == "__main__":
    what, name, presses = sys.argv[1], sys.argv[2], [int(c) for c in sys.argv[3]]
    end = 11 + len(presses) * PER / 1000 + 5
    if what == "run":
        capture.run(name, keys(presses), limit=int(end) + 1, pre=capture.CLOCK, MAXPLAYERS=len(presses),
                    GRAPHICS_MODE=MODE, STATUS_BAR="On")
    else:
        field = frame(name, end - 3.5)
        for p in range(len(presses)):
            print(f"player {p + 1}: icon {icon_of(frame(name, 11 + p * PER / 1000 + 4.8))}")
            print("\n".join("    " + row for row in cut(field, COLOURS[p])))
