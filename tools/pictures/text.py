"""
Writes a text as an SVG path of its pixels in a font of the game, for the texts of preview.svg: a font
inside an SVG is not drawn the same way by every tool, and plain shapes are.

    python3 tools/pictures/text.py black-ops-one.woff2 72 7 SCORCH
    python3 tools/pictures/text.py ibm-vga-8x16.woff 16 0 "An artillery game between friends"

The arguments are the file of the font (in client/assets/fonts), its size in pixels, the space to add
after each letter and the text. It prints the width and the height of the text in pixels and the "d" of
a <path>, one small rectangle for each run of pixels in a row. In preview.svg the path is made three
times as large with a transform. It needs Pillow (pip install pillow).
"""

import os
import sys

from PIL import Image, ImageDraw, ImageFont

FONTS = os.path.join(os.path.dirname(__file__), "..", "..", "client", "assets", "fonts")


def text_path(text, font_file, size, spacing):
    font = ImageFont.truetype(os.path.join(FONTS, font_file), size)
    widths = [font.getlength(letter) for letter in text]
    image = Image.new("L", (int(sum(widths) + spacing * len(text) + size), size * 2), 0)
    draw = ImageDraw.Draw(image)
    # The pixel font is drawn as it is; the edges of the other one are smoothed and then cut at the half
    if size <= 16:
        draw.fontmode = "1"
    x = 0
    for letter, width in zip(text, widths):
        draw.text((round(x), 0), letter, font=font, fill=255)
        x += width + spacing
    image = image.crop(image.getbbox())
    pixels = image.load()
    runs = []
    for y in range(image.height):
        x = 0
        while x < image.width:
            if pixels[x, y] < 128:
                x += 1
                continue
            start = x
            while x < image.width and pixels[x, y] >= 128:
                x += 1
            runs.append("M%d %dh%dv1h-%dz" % (start, y, x - start, x - start))
    return "".join(runs), image.width, image.height


if __name__ == "__main__":
    path, width, height = text_path(sys.argv[4], sys.argv[1], int(sys.argv[2]), int(sys.argv[3]))
    print("%d x %d" % (width, height))
    print(path)
