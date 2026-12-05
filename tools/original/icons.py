"""
Usage: python3 icons.py [n ...]  (runs), then python3 icons.py measure [n ...]

Chooses each of the seven tank icons for player 1 in the original, starts a game, and saves the
field. The mouse of the game follows only relative motion, so the cursor is found on a screenshot
(by what changes when it moves) and steered to the icon in small steps.
"""
import os, subprocess, sys, time
import numpy as np
from PIL import Image

# The game is in $SCORCH_DOS/game (default /tmp/dos/game); the screenshots go to $SCORCH_DOS/shots
D = os.environ.get("SCORCH_DOS", "/tmp/dos")
OUT = f"{D}/shots"
os.makedirs(OUT, exist_ok=True)
ENV = dict(os.environ, DISPLAY=":7", SDL_AUDIODRIVER="dummy")
ICONS = [289, 338, 388, 438, 488, 538, 588]
ICON_Y = 357


def sh(*a):
    subprocess.run(a, env=ENV, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def key(*ks, wait=0.6):
    for k in ks:
        sh("xdotool", "key", "--delay", "40", k)
    time.sleep(wait)


def grab(name="tmp"):
    p = f"{D}/{name}.png"
    sh("import", "-window", "root", p)
    return np.asarray(Image.open(p).convert("RGB")).astype(int)


def move(dx, dy):
    sh("xdotool", "mousemove_relative", "--", str(dx), str(dy))
    time.sleep(0.05)


def cursor(before, after):
    """Where the cursor went: the top left of what changed, away from where it was."""
    diff = np.abs(after - before).sum(axis=2) > 60
    ys, xs = np.nonzero(diff)
    return None if len(xs) == 0 else (xs, ys)


def find_cursor():
    """The tip of the cursor: move it a little away and back, and see what changes."""
    move(8, 8)
    time.sleep(0.2)
    b = grab("b")
    move(-8, -8)
    time.sleep(0.2)
    c = grab("c")
    # The red stripes behind the dialog move by themselves: the cursor is white and black, so reddish pixels are left out
    def reddish(img):
        return (img[..., 0] - np.maximum(img[..., 1], img[..., 2])) > 20
    diff = (np.abs(c - b).sum(axis=2) > 60) & ~reddish(b) & ~reddish(c)
    diff[:100] = False
    # The caret of the name field blinks
    diff[282:302, 338:565] = False
    ys, xs = np.nonzero(diff)
    if len(xs) == 0:
        return None
    # Two cursors show in the difference, now and a little further; the tip of the one now is the smallest x and y
    return xs.min(), ys.min()


def steer(tx, ty):
    for _ in range(12):
        pos = find_cursor()
        if pos is None:
            return False
        x, y = pos
        dx, dy = tx - x, ty - y
        if abs(dx) <= 2 and abs(dy) <= 2:
            return True
        # Small steps keep the motion free of acceleration. A step of 2 moves the cursor about
        # 1.5 to the side and 1 down (measured roughly), so the steps are counted from that.
        # Steps of 2 to the side are lost in rounding; one of 5 moves the cursor about 3.8 pixels
        for _ in range(min(80, round(abs(dx) / 3.8))):
            move(5 if dx > 0 else -5, 0)
        for _ in range(min(80, round(abs(dy) / 1.0))):
            move(0, 2 if dy > 0 else -2)
    return True


def start():
    subprocess.run("pkill -9 dosbox-x; pkill -9 Xvfb", shell=True, stderr=subprocess.DEVNULL)
    time.sleep(0.5)
    subprocess.Popen(["Xvfb", ":7", "-screen", "0", "800x600x24"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    subprocess.Popen(["dosbox-x", "-fastlaunch", "-nomenu", "-time-limit", "150", "-set", "sdl output=surface",
                      "-set", "dosbox machine=svga_s3", "-set", "cpu cycles=30000", "-set", "mixer nosound=true",
                      "-set", "sdl autolock=true", "-set", "sdl mouse_emulation=always",
                      "-c", f"mount c {D}/game", "-c", "c:", "-c", "scorch"], env=ENV,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(13)


def measure(n):
    """Prints the red tank of player 1 on the field of a run: its size on the screen, and its shape."""
    from scipy import ndimage
    img = np.asarray(Image.open(f"{OUT}/field{n}.png").convert("RGB")).astype(int)
    red = (img[..., 0] > 150) & (img[..., 1] < 90) & (img[..., 2] < 90)
    red[:125] = False  # the name in the status bar
    # The tank is a small red blob; red dirt is a big one
    labels, count = ndimage.label(ndimage.binary_dilation(red, iterations=2))
    keep = np.zeros_like(red)
    for i in range(1, count + 1):
        blob = (labels == i) & red
        if 20 <= blob.sum() <= 200:
            keep |= blob
    ys, xs = np.nonzero(keep)
    if len(xs) == 0:
        return print(f"icon {n}: no tank found")
    print(f"icon {n}: {xs.max() - xs.min() + 1} x {ys.max() - ys.min() + 1} pixels of the screen")
    for row in keep[ys.min():ys.max() + 1, xs.min():xs.max() + 1]:
        print("   " + "".join("#" if v else "." for v in row))


if sys.argv[1:2] == ["measure"]:
    for n in [int(a) for a in sys.argv[2:]] or range(1, 8):
        measure(n)
    sys.exit()

for n in [int(a) for a in sys.argv[1:]] or range(1, 8):
    start()
    key("s", wait=2.5)
    sh("xdotool", "type", "--delay", "80", "a")
    time.sleep(0.4)
    sh("xdotool", "click", "1")
    time.sleep(0.5)
    # Into the top left corner first, where the game stops the cursor
    for _ in range(120):
        move(-6, -6)
    ok = steer(ICONS[n - 1], ICON_Y)
    # The game asks the mouse now and then: a press held a while is seen, a quick click may not be
    sh("xdotool", "mousedown", "1")
    time.sleep(0.4)
    sh("xdotool", "mouseup", "1")
    time.sleep(0.8)
    Image.fromarray(grab().astype(np.uint8)).save(f"{OUT}/pick{n}.png")
    key("Return", "Return", wait=1.5)
    # The click took the focus from the name field: N (the highlighted letter of Name) gives it back
    key("n", wait=0.4)
    sh("xdotool", "type", "--delay", "80", "b")
    time.sleep(0.4)
    key("Return", "Return", wait=5)
    Image.fromarray(grab().astype(np.uint8)).save(f"{OUT}/field{n}.png")
    print(n, "steered" if ok else "cursor not found", flush=True)
subprocess.run("pkill -9 dosbox-x; pkill -9 Xvfb", shell=True, stderr=subprocess.DEVNULL)
