"""
Puts the plates of hero.py together into the still and the silent video at the top of the site. The smoke boils, the
fires flicker, the guns light the land as they fire, and the shots fly and come down. It begins again after LOOP seconds
without a seam: everything that moves is a function of the time in the loop.

  python tools/hero/film.py --plates=<folder> --still=hero.png [--at=1.9]
  python tools/hero/film.py --plates=<folder> --video=<folder> [--height=1080] [--fps=30] [--jobs=6]

Needs numpy, scipy and Pillow (site/src/assets/hero.md tells how it is all run).
"""

import json
import math
import os
import subprocess
import sys
from multiprocessing import Pool

import numpy as np
from PIL import Image
from scipy import ndimage

OPTIONS = dict(each[2:].split("=", 1) for each in sys.argv[1:])
PLATES = OPTIONS["plates"]
LOOP = 10.0
# When each gun fires, and when the warheads of the MIRV come out, in seconds of the loop
FIRES = {0: 1.2, 1: 4.3, 2: 7.0, None: 5.6}

S = {}


def resize(picture, high, wide):
    """To another size, by averages when it gets smaller."""
    rows, columns = picture.shape[:2]
    if (rows, columns) == (high, wide):
        return picture
    if rows % high == 0 and columns % wide == 0:
        k = rows // high
        return picture.reshape(high, k, wide, k, -1).mean((1, 3)).reshape(high, wide, *picture.shape[2:])
    out = [
        np.asarray(single(picture[..., i] if picture.ndim > 2 else picture).resize((wide, high), Image.LANCZOS))
        for i in range(picture.shape[2] if picture.ndim > 2 else 1)
    ]
    return np.stack(out, -1) if picture.ndim > 2 else out[0]


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def soft_noise(high, wide, cells, seed):
    rng = np.random.default_rng(seed)
    grid = rng.uniform(-1, 1, (cells + 3, cells * 2 + 3)).astype(np.float32)
    return ndimage.zoom(grid, (high / (cells + 3), wide / (cells * 2 + 3)), order=3)[:high, :wide]


def load(high):
    wide = high * 16 // 9
    with open(os.path.join(PLATES, "scene.json")) as file:
        S.update(json.load(file))
    S["center"] = S.pop("blast")
    for name in ("sky", "fires", "blast", "gun-0", "gun-1", "gun-2", "smoke"):
        plate = np.load(os.path.join(PLATES, name + ".npy")).astype(np.float32)
        S[name] = np.maximum(resize(plate, high, wide), 0)
    # The flashes are seen wider than the picture, as one of them goes over its edge. Each belongs to the nearest gun
    flash = np.maximum(np.load(os.path.join(PLATES, "flash.npy")).astype(np.float32), 0)
    share = high / np.load(os.path.join(PLATES, "sky.npy"), mmap_mode="r").shape[0]
    flash = resize(flash, round(flash.shape[0] * share), round(flash.shape[1] * share))
    S["edge"] = ((flash.shape[0] - high) / 2, (flash.shape[1] - wide) / 2)
    S["view"], S["eye"] = np.array(S["view"]), np.array(S["eye"])
    S["high"], S["wide"] = high, wide
    v, u = np.mgrid[0 : flash.shape[0], 0 : flash.shape[1]].astype(np.float32)
    middles = [project(np.array(at) + np.array(way) * 1.6) for at, way in zip(S["muzzles"], S["ways"])]
    away = np.stack([np.hypot(u - S["edge"][1] - x, v - S["edge"][0] - y) / scale for x, y, scale in middles])
    for gun in range(3):
        S[f"flash-{gun}"] = flash * (away.argmin(0) == gun)[..., None]
    S["hit"] = np.load(os.path.join(PLATES, "hit.npy")).astype(np.float32)
    far = np.load(os.path.join(PLATES, "depth.npy"))
    S["far"] = np.asarray(Image.fromarray(far).resize((wide, high), Image.BILINEAR))
    v, u = np.mgrid[0:high, 0:wide].astype(np.float32)
    S["u"], S["v"] = u, v
    # How the smoke moves, in parts of the height: up and with the wind, and in the great cloud out from the middle of
    # its cap and down along its sides
    bx, by, scale = project(np.array(S["center"]) + np.array([0, 0, 21.5]))
    size = 11.5 * scale / high
    x, y = (u - bx) / high / size, (v - by) / high / size
    d = np.hypot(x, y)
    inside = smooth(1.5, 0.9, d)
    roll_x = x * 0.55 * np.exp(-(d**2) * 0.5)
    roll_y = np.where(np.abs(x) < 0.55, -0.7, 0.35) * np.exp(-(d**2) * 0.6)
    roll_y = ndimage.gaussian_filter(roll_y.astype(np.float32), high * 0.02)
    curl = [soft_noise(high, wide, 14, seed) for seed in (3, 4)]
    S["flow"] = (
        (0.35 * (1 - inside) + roll_x * inside * 1.5 + curl[0] * 0.5) * 0.017 * high,
        (-0.85 * (1 - inside) + roll_y * inside * 1.5 + curl[1] * 0.5) * 0.017 * high,
    )
    S["phase"] = soft_noise(high, wide, 9, 8) * 0.35
    S["beats"] = [soft_noise(high, wide, 22, seed) for seed in (11, 12)]


def project(at):
    """Where a point of the scene is in the picture, and how many pixels a metre is there."""
    x, y, _, w = S["view"] @ np.append(at, 1.0)
    if w <= 0.1:
        return -1e6, -1e6, 0.0
    scale = S["high"] / 2 * np.linalg.norm(S["view"][1][:3]) / w
    return (x / w + 1) / 2 * S["wide"], (1 - y / w) / 2 * S["high"], scale


def pulse(age, rise, fall):
    return 0.0 if age < 0 else min(age / rise, 1.0) * math.exp(-max(age - rise, 0) / fall)


def flicker(t, seed):
    """A restless light, the same at both ends of the loop."""
    rng = np.random.default_rng(seed)
    turns = rng.integers(3, 48, 9)
    return 1 + sum(0.42 / 9**0.5 * math.sin(2 * math.pi * (n * t / LOOP) + p) * (6 / (n + 6)) for n, p in zip(turns, rng.uniform(0, 6.28, 9)))


def move(plate, by_x, by_y):
    at = [S["v"] - by_y, S["u"] - by_x]
    return np.stack([ndimage.map_coordinates(plate[..., i], at, order=1, mode="nearest") for i in range(plate.shape[2])], -1)


def boil(plate, t, rounds):
    """The smoke on its way: two copies that each move and begin again, one at its strongest as the other begins."""
    total = 0
    weights = 0
    for half in (0.0, 0.5):
        phase = (t / LOOP * rounds + half + S["phase"]) % 1.0
        weight = 1 - np.abs(phase * 2 - 1)
        total = total + move(plate, S["flow"][0] * (phase - 0.5) * 2, S["flow"][1] * (phase - 0.5) * 2) * weight[..., None]
        weights = weights + weight
    return total / weights[..., None]


def single(picture):
    """One channel for Pillow, which takes only 32 bits."""
    return Image.fromarray(np.ascontiguousarray(picture, np.float32))


def dot(light, x, y, radius, color):
    """A soft point of light added to the picture."""
    reach = max(2, int(radius * 3) + 1)
    x0, x1 = max(int(x) - reach, 0), min(int(x) + reach + 1, S["wide"])
    y0, y1 = max(int(y) - reach, 0), min(int(y) + reach + 1, S["high"])
    if x0 >= x1 or y0 >= y1:
        return
    dx = (np.arange(x0, x1) - x) / radius
    dy = (np.arange(y0, y1) - y) / radius
    light[y0:y1, x0:x1] += np.exp(-0.5 * (dx[None, :] ** 2 + dy[:, None] ** 2))[..., None] * color


def seen(at, x, y):
    if not (0 <= x < S["wide"] and 0 <= y < S["high"]):
        return True
    return np.linalg.norm(at - S["eye"]) < S["far"][int(y), int(x)] + 0.8


def flying(shot, t):
    p = np.array(shot["start"]) + np.array(shot["velocity"]) * t
    p[0] += shot["drift"] * t * t
    p[2] -= S["gravity"] * t * t / 2
    return p


HOT = np.array([1.0, 0.62, 0.26])
RED = np.array([1.0, 0.13, 0.012])


def draw_shot(light, shot, age):
    """The shot and the glowing path behind it, which fades."""
    lasts = 1.5
    if age < 0 or age > shot["lands"] + lasts:
        return
    head = min(age, shot["lands"])
    tail = max(0.0, age - lasts)
    step = 0.0045
    before = None
    for t in np.arange(tail, head, step):
        at = flying(shot, t)
        x, y, scale = project(at)
        old = (age - t) / lasts
        radius = max(shot["thick"] * scale * 0.5 * (1 - 0.55 * old), 0.45)
        if before is not None and seen(at, x, y):
            long = math.hypot(x - before[0], y - before[1])
            power = (1 - old) ** 3.2
            color = RED * (1 - power) + HOT * power
            # As bright whether its points are close together or not
            count = max(1, int(long / (radius * 0.8)))
            for k in range(count):
                dot(light, before[0] + (x - before[0]) * k / count, before[1] + (y - before[1]) * k / count, radius, color * (0.05 + 5.5 * power) * min(1, long / (count * radius)))
        before = (x, y)
    if age < shot["lands"]:
        at = flying(shot, age)
        x, y, scale = project(at)
        if seen(at, x, y):
            dot(light, x, y, max(shot["thick"] * scale * 0.95, 0.9), HOT * 26)


def draw_sparks(light, at, age, number, speed, thick, seed, up=0.2, lasts=1.7):
    if age < 0 or age > lasts:
        return
    rng = np.random.default_rng(seed)
    ways = rng.normal(size=(number, 3))
    ways[:, 2] = np.abs(ways[:, 2]) * 1.2 + up
    ways /= np.linalg.norm(ways, axis=1)[:, None]
    fast = speed * rng.uniform(0.3, 1.0, number)
    lives = lasts * rng.uniform(0.35, 1.0, number)
    for way, v, life in zip(ways, fast, lives):
        if age > life:
            continue
        for k in range(5):
            t = max(age - k * 0.011, 0)
            p = at + way * v * t
            p[2] -= S["gravity"] * t * t / 2
            x, y, scale = project(p)
            if scale and seen(p, x, y):
                left = 1 - age / life
                dot(light, x, y, max(thick * scale, 0.5), (RED * (1 - left) + HOT * left) * 5 * left * (1 - k / 6))


def draw_embers(light, t):
    """Embers that rise before the camera, each at its own pace, whole rounds in the loop."""
    rng = np.random.default_rng(77)
    for _ in range(95):
        x, y, start, near, rounds, sway = rng.uniform(0, 1, 6)
        rounds = 1 + int(rounds * 2.4)
        way = (t / LOOP * rounds + start) % 1.0
        px = (x * 1.2 - 0.1 + 0.1 * way + 0.012 * math.sin(way * 14 + sway * 6)) * S["wide"]
        py = (1.06 - way * (0.5 + 0.55 * y)) * S["high"]
        glow = math.sin(way * math.pi) ** 1.5 * (0.65 + 0.35 * math.sin(way * 60 + sway * 30))
        dot(light, px, py, S["high"] / 1080 * (0.7 + 1.5 * near**3), (RED * 0.6 + HOT * 0.4) * 3.0 * glow)


def over(picture, layer):
    return picture * (1 - layer[..., 3:]) + layer[..., :3]


def puff(picture, name, muzzle, way, age):
    """The flash of a gun: it bursts out, and its smoke drifts away with the wind."""
    if age < 0 or age > 3.2:
        return picture
    x, y, scale = project(np.array(muzzle))
    size = 4.6 * scale
    x0, x1 = int(max(x - size, 0)), int(min(x + size, S["wide"]))
    y0, y1 = int(max(y - size, 0)), int(min(y + size, S["high"]))
    grown = 0.35 + 0.6 * (1 - math.exp(-age / 0.09)) + 0.16 * age
    wind = np.array([0.35, -0.3]) * scale * max(age - 0.1, 0) * 0.55
    v = (S["v"][y0:y1, x0:x1] - y - wind[1]) / grown + y
    u = (S["u"][y0:y1, x0:x1] - x - wind[0]) / grown + x
    part = np.stack([ndimage.map_coordinates(S[name][..., i], [v + S["edge"][0], u + S["edge"][1]], order=1, mode="constant") for i in range(4)], -1)
    fire = pulse(age, 0.03, 0.13)
    smoke = pulse(age, 0.05, 0.85) * 0.75
    alpha = part[..., 3:] * max(fire, smoke)
    lit = np.array([0.16, 0.095, 0.075]) * (1 + 5 * fire)
    picture[y0:y1, x0:x1] = picture[y0:y1, x0:x1] * (1 - alpha) + part[..., :3] * fire * 1.4 + part[..., 3:] * smoke * lit
    return picture


def strike(picture, light, at, age, size, seed):
    """An explosion where a shot comes down."""
    if age < 0 or age > 2.6:
        return picture
    at = np.array(at)
    x, y, scale = project(at)
    if not (-200 < x < S["wide"] + 200) or not seen(at + [0, 0, 0.8], x, y - 0.8 * scale):
        return picture
    grown = size * scale * (0.3 + 0.7 * (1 - math.exp(-age / 0.16)) + 0.12 * age)
    wide = int(grown)
    if wide > 4:
        sprite = np.asarray([np.asarray(single(S["hit"][..., i]).resize((wide, wide), Image.BILINEAR)) for i in range(4)]).transpose(1, 2, 0)
        left, top = int(x - wide / 2), int(y - wide * 0.80 - scale * age * 0.35)
        x0, x1, y0, y1 = max(left, 0), min(left + wide, S["wide"]), max(top, 0), min(top + wide, S["high"])
        if x0 < x1 and y0 < y1:
            part = sprite[y0 - top : y1 - top, x0 - left : x1 - left]
            fire = pulse(age, 0.05, 0.55)
            smoke = min(age / 0.05, 1) * smooth(2.6, 0.6, age)
            picture[y0:y1, x0:x1] = picture[y0:y1, x0:x1] * (1 - part[..., 3:] * smoke) + part[..., :3] * fire * 1.5 + part[..., 3:] * smoke * np.array([0.05, 0.028, 0.02])
    dot(light, x, y - 0.3 * size * scale, min(size * scale * 0.3, S["high"] * 0.12), (HOT * 0.4 + RED * 0.6) * 1.6 * pulse(age, 0.04, 0.2))
    draw_sparks(light, at + [0, 0, 0.3], age, 70, 2.1 * size, 0.018 * size**0.5, seed)
    return picture


def bloom(picture):
    """Bright light spreads in the lens."""
    high, wide = picture.shape[:2]
    spread = np.minimum(np.maximum(picture - 1.0, 0), 18)
    small = resize(spread, high // 4, wide // 4) if high % 4 == 0 and wide % 4 == 0 else spread[::4, ::4]
    total = 0
    for radius, share in ((0.006, 0.11), (0.02, 0.055), (0.07, 0.028)):
        total = total + ndimage.gaussian_filter(small, (radius * high / 4, radius * high / 4, 0)) * share
    glow = np.stack([np.asarray(single(total[..., i]).resize((wide, high), Image.BICUBIC)) for i in range(3)], -1)
    return picture + np.maximum(glow, 0)


def tone(picture):
    """The light as a film would show it: AgX, by the polynomial of Benjamin Wrensch, with some more contrast."""
    into = np.array([[0.842479062253094, 0.0784335999999992, 0.0792237451477643], [0.0423282422610123, 0.878468636469772, 0.0791661274605434], [0.0423756549057051, 0.0784336, 0.879142973793104]])
    out = np.array([[1.19687900512017, -0.0980208811401368, -0.0990297440797205], [-0.0528968517574562, 1.15190312990417, -0.0989611768448433], [-0.0529716355144438, -0.0980434501171241, 1.15107367264116]])
    x = np.maximum(picture @ into.T, 1e-10)
    x = np.clip((np.log2(x) + 12.47393) / 16.5, 0, 1)
    x2 = x * x
    x4 = x2 * x2
    x = 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232
    x = np.maximum(x, 0)
    grey = (x @ np.array([0.2126, 0.7152, 0.0722]))[..., None]
    x = x**1.22
    x = grey**1.22 + 1.28 * (x - grey**1.22)
    return np.clip(x @ out.T, 0, 1)


def frame(t):
    fires, blast = flicker(t, 1), flicker(t, 2) * 0.5 + 0.5
    picture = S["sky"][..., :3] * 1.0 + S["fires"][..., :3] * fires * 1.1 + S["blast"][..., :3] * blast * 0.8
    glow = 0.0
    for gun in range(3):
        fired = pulse((t - FIRES[gun]) % LOOP, 0.03, 0.17)
        glow += fired * (1.0 if gun else 0.4)
        picture = picture + S[f"gun-{gun}"][..., :3] * fired * 1.6
    # The haze takes the colour of the fire behind
    far = S["far"]
    bx, by, scale = project(np.array(S["center"]) + np.array([0, 0, 9.0]))
    near = np.exp(-(((S["u"] - bx) / S["high"] / 0.62) ** 2 + ((S["v"] - by) / S["high"] / 0.5) ** 2))[..., None]
    fog = np.array([0.105, 0.036, 0.024]) * (1 + 0.5 * glow) + near * np.array([0.62, 0.17, 0.045]) * blast
    share = (1 - np.exp(-np.maximum(far - 13, 0) * 0.013))[..., None]
    low = smooth(0.35, 0.72, S["v"] / S["high"])[..., None]
    share = np.where(far[..., None] > 400, 0.45 * low + 0.25 * near, share)
    share = ndimage.gaussian_filter(share.astype(np.float32), (0.6, 0.6, 0))
    picture = picture * (1 - share) + fog * share

    smoke = boil(S["smoke"], t, 3)
    beat = 1 + 0.16 * (S["beats"][0] * math.sin(2 * math.pi * 7 * t / LOOP) + S["beats"][1] * math.cos(2 * math.pi * 11 * t / LOOP))
    smoke[..., :3] = (smoke[..., :3] * beat[..., None] * (0.8 + 0.2 * fires)) * 0.93 + fog * smoke[..., 3:] * 0.1
    picture = over(picture, smoke)

    light = np.zeros_like(picture)
    for k, shot in enumerate(S["shots"]):
        since = FIRES[shot["gun"]] + (0.02 * k if shot["gun"] is None else 0)
        for turn in (0, LOOP):
            age = t - since + turn
            draw_shot(light, shot, age)
            picture = strike(picture, light, shot["at"], age - shot["lands"], 5.5 if shot["gun"] is None else 8.0, 100 + k)
    for gun in range(3):
        age = (t - FIRES[gun]) % LOOP
        picture = puff(picture, f"flash-{gun}", S["muzzles"][gun], S["ways"][gun], age)
        draw_sparks(light, np.array(S["muzzles"][gun]), age, 45, 4.5, 0.011, 40 + gun, 0.0, 0.7)
    draw_embers(light, t)
    picture = bloom(picture + light)
    x, y = S["u"] / S["wide"] - 0.5, S["v"] / S["high"] - 0.5
    picture = picture * (1 - 0.55 * smooth(0.35, 0.85, np.hypot(x, y * 0.9)))[..., None]
    return (tone(picture * float(OPTIONS.get("light", 1.0))) * 255 + 0.5).astype(np.uint8)


def write(job):
    number, t, folder = job
    Image.fromarray(frame(t)).save(os.path.join(folder, f"{number:04d}.png"), compress_level=1)


if __name__ == "__main__":
    if "still" in OPTIONS:
        high = int(OPTIONS.get("height", np.load(os.path.join(PLATES, "sky.npy"), mmap_mode="r").shape[0]))
        load(high)
        for shot in S["shots"][:4]:
            print(shot["gun"], "lands after", round(shot["lands"], 2), "at", [round(each, 1) for each in shot["at"]])
        times = [float(each) for each in OPTIONS.get("at", "1.9").split(",")]
        for t in times:
            name = OPTIONS["still"] if len(times) == 1 else OPTIONS["still"].replace(".png", f"-{t}.png")
            Image.fromarray(frame(t)).save(name)
    if "video" in OPTIONS:
        folder = OPTIONS["video"]
        os.makedirs(folder, exist_ok=True)
        fps = int(OPTIONS.get("fps", 30))
        jobs = [(i, (float(OPTIONS.get("from", 0)) + i / fps) % LOOP, folder) for i in range(round(LOOP * fps))]
        with Pool(int(OPTIONS.get("jobs", 6)), load, (int(OPTIONS.get("height", 1080)),)) as pool:
            for done, _ in enumerate(pool.imap_unordered(write, jobs), 1):
                if done % 30 == 0:
                    print(done, "of", len(jobs), flush=True)
