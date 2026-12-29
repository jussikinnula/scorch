"""
Writes what the site shows of the hero from the pictures of film.py --video: the still, which is the first picture of
the film, the silent film in two sizes and two formats, and the picture that a shared link shows. The logo of
logo.py is made before it. Run from the root of the repository:

  python tools/hero/finish.py <folder of the pictures> [--stills]

--stills leaves the films as they are, e.g. when only the logo has changed. Needs Pillow, and ffmpeg with libx264 and
libsvtav1 for the films.
"""

import os
import subprocess
import sys

from PIL import Image, ImageFilter

FRAMES = sys.argv[1]
ASSETS = "site/src/assets"
FRONT = "client/front"

first = Image.open(os.path.join(FRAMES, "0000.png")).convert("RGB")
first.save(f"{FRONT}/hero.jpg", quality=90, optimize=True, progressive=True)

# What a shared link shows: the logo in the sky, on a picture cut to 1200x630
wide, high = 1200, 630
scale = max(wide / first.width, high / first.height)
picture = first.resize((round(first.width * scale), round(first.height * scale)), Image.LANCZOS)
left, top = (picture.width - wide) // 2, picture.height - high
picture = picture.crop((left, top, left + wide, top + high))
logo = Image.open("site/src/assets/logo.png").convert("RGBA")
logo = logo.resize((860, round(860 * logo.height / logo.width)), Image.LANCZOS)
at = ((wide - logo.width) // 2, 30)
shade = Image.new("L", (wide, high), 0)
shade.paste(logo.getchannel("A").point(lambda a: a * 3 // 4), at)
picture.paste((5, 6, 12), (0, 0), shade.filter(ImageFilter.GaussianBlur(26)))
picture.paste(logo, at, logo)
picture.save("site/public/preview.jpg", quality=88, optimize=True, progressive=False)

FORMATS = {
    "av1": ["-c:v", "libsvtav1", "-preset", "4", "-svtav1-params", "tune=0:film-grain=6"],
    "h264": ["-c:v", "libx264", "-preset", "veryslow", "-profile:v", "high"],
}
QUALITY = {} if "--stills" in sys.argv else {(1080, "av1"): 36, (720, "av1"): 38, (1080, "h264"): 25, (720, "h264"): 26}
for (size, name), crf in QUALITY.items():
    folder = FRONT if name == "h264" else ASSETS
    out = f"{folder}/hero-{size}.{name}.mp4"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-framerate", "30", "-i", os.path.join(FRAMES, "%04d.png"), "-an"]
        + ["-vf", f"scale=-2:{size}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p"]
        + ["-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv"]
        + FORMATS[name]
        + ["-crf", str(crf), "-g", "150", "-movflags", "+faststart", out],
        check=True,
    )
    print(out, round(os.path.getsize(out) / 1e6, 2), "MB")
