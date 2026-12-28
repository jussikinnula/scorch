"""
The name of the game as the title of a film: the letters of the logo (client/components/logoOutline.ts) cut of thick steel,
shot at, and still hot from below. It stands over the scene of hero.py and is lit as that is: the fire from below, the
cold of the night from above. Run from the root of the repository, first in Blender, which traces it, and then in Python,
which gives it its glow and writes the picture on a transparent background:

  blender --background --factory-startup --python tools/hero/logo.py -- --out=<work>/logo.npy [--width=1800] [--samples=256]
  python tools/hero/logo.py --light=<work>/logo.npy --out=site/src/assets/logo.png

The second needs numpy, scipy and Pillow.
"""

import math
import os
import re
import sys

import numpy as np

ARGUMENTS = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else sys.argv[1:]
OPTIONS = dict(each[2:].split("=", 1) for each in ARGUMENTS)
OUT = os.path.abspath(OPTIONS["out"])

# The layout of the logo: a hundred of its units are one here, with the middle of the word at the origin
MIDDLE, BASE = 593.0, 128.75


def finish():
    """The glow of the hot metal around it, and what is light made to cover what is behind it as light does."""
    from PIL import Image
    from scipy import ndimage

    picture = np.load(OPTIONS["light"]).astype(np.float32)
    light, cover = np.maximum(picture[..., :3], 0), np.clip(picture[..., 3], 0, 1)
    wide = light.shape[1]
    hot = np.clip(light - 0.9, 0, 12)
    halo = sum(
        ndimage.gaussian_filter(hot, (wide * size, wide * size, 0)) * much
        for size, much in ((0.0015, 0.35), (0.006, 0.28), (0.018, 0.24), (0.035, 0.16))
    )
    # It is gone before the edge of the picture
    rows, columns = (np.minimum(np.arange(n), np.arange(n)[::-1]) / (n * part) for n, part in ((light.shape[0], 0.16), (wide, 0.03)))
    halo *= (np.clip(rows, 0, 1)[:, None] * np.clip(columns, 0, 1)[None])[..., None] ** 1.5
    # A dark breath behind the letters, so that they stand off from a bright sky
    shade = ndimage.gaussian_filter(cover, wide * 0.012) * 0.6
    light = light + halo * np.array([1.0, 0.7, 0.45], np.float32)
    # The same curve as the film has at its end: the bright rolls off to white instead of being cut
    light = np.clip(light * 1.05, 0, None)
    light = (light * (2.51 * light + 0.03)) / (light * (2.43 * light + 0.59) + 0.14)
    light = np.clip(light, 0, 1) ** (1 / 2.2)
    alpha = np.clip(np.maximum(np.maximum(cover, light.max(-1)), shade), 0, 1)
    color = np.where(alpha[..., None] > 1e-4, light / np.maximum(alpha[..., None], 1e-4), 0)
    done = Image.fromarray((np.dstack([np.clip(color, 0, 1), alpha]) * 255 + 0.5).astype(np.uint8), "RGBA")
    done = done.crop(done.getchannel("A").point(lambda a: 255 if a > 5 else 0).getbbox())
    done.save(OUT, optimize=True)
    print(OUT, done.size)


if "light" in OPTIONS:
    finish()
    sys.exit()

import bpy
from mathutils import Vector

WIDTH = int(OPTIONS.get("width", 1800))
rng = np.random.default_rng(1991)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# --- The letters ------------------------------------------------------------------------------------------------------

source = open("client/components/LogoArt.tsx", encoding="utf8").read()
outline = re.search(r'word:\s*"(M[^"]*)"', open("client/components/logoOutline.ts", encoding="utf8").read())[1]
letters = bpy.data.curves.new("letters", "CURVE")
letters.dimensions = "2D"
letters.fill_mode = "BOTH"
letters.extrude = 0.34
letters.bevel_depth = 0.05
letters.bevel_resolution = 2
letters.offset = -0.045
for part in outline.split("Z"):
    points = [float(each) for each in re.findall(r"-?[\d.]+", part)]
    if not points:
        continue
    line = letters.splines.new("POLY")
    line.points.add(len(points) // 2 - 1)
    for point, x, y in zip(line.points, points[::2], points[1::2]):
        point.co = ((x - MIDDLE) / 100, (BASE - y) / 100, 0, 1)
    line.use_cyclic_u = True
word = bpy.data.objects.new("word", letters)
scene.collection.objects.link(word)
bpy.context.view_layer.update()
mesh = bpy.data.meshes.new_from_object(word.evaluated_get(bpy.context.evaluated_depsgraph_get()))
bpy.data.objects.remove(word)
word = bpy.data.objects.new("word", mesh)
scene.collection.objects.link(word)
for each in mesh.polygons:
    each.use_smooth = False

# What hit it: the holes of the logo at their places, torn, and smaller ones of chance
wounds = []
for x, y, radius in re.findall(r"\[(\d+), (\d+), ([\d.]+)\]", re.search(r"HOLES.*?word: \[(.*?)\n  \]", source, re.S)[1]):
    wounds.append(((float(x) - MIDDLE) / 100, (BASE - float(y)) / 100, float(radius) / 100 * 1.15, float(radius) >= 8))
for _ in range(34):
    wounds.append((rng.uniform(-5, 5), rng.uniform(-0.65, 0.65), rng.uniform(0.02, 0.05), False))
for x, y, radius, through in wounds:
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=1, location=(x, y, 0.39))
    ball = bpy.context.object
    seed = Vector(rng.uniform(-50, 50, 3))
    for vertex in ball.data.vertices:
        way = vertex.co.normalized()
        rough = 1 + 0.2 * math.sin(5 * way.x + seed.x) * math.sin(4 * way.y + seed.y) + rng.uniform(-0.09, 0.09)
        vertex.co = Vector((way.x * radius * rough, way.y * radius * rough, way.z * (0.62 if through else radius * 0.8)))
    ball.hide_render = True
    cut = word.modifiers.new("hole", "BOOLEAN")
    cut.operation, cut.object, cut.solver = "DIFFERENCE", ball, "EXACT"

# --- The steel --------------------------------------------------------------------------------------------------------

steel = bpy.data.materials.new("steel")
steel.use_nodes = True
nodes, links = steel.node_tree.nodes, steel.node_tree.links
nodes.clear()


def node(kind, inputs=None, **settings):
    made = nodes.new("ShaderNode" + kind)
    for name, value in settings.items():
        setattr(made, name, value)
    for name, value in (inputs or {}).items():
        if isinstance(value, bpy.types.NodeSocket):
            links.new(value, made.inputs[name])
        else:
            made.inputs[name].default_value = value
    return made


def sums(operation, a, b=0.0, c=0.0, clamp=False):
    return node("Math", {0: a, 1: b, 2: c}, operation=operation, use_clamp=clamp).outputs[0]


def step(value, low, high, to_low=0.0, to_high=1.0):
    made = node("MapRange", {"Value": value, "From Min": low, "From Max": high, "To Min": to_low, "To Max": to_high})
    made.interpolation_type = "SMOOTHSTEP"
    return made.outputs[0]


def grain(scale, detail=6.0, stretch=(1, 1, 1), rough=0.6):
    placed = node("Mapping", {"Vector": at, "Scale": stretch}).outputs[0]
    return node("TexNoise", {"Vector": placed, "Scale": scale, "Detail": detail, "Roughness": rough}).outputs[0]


def blend(factor, a, b):
    made = node("Mix", data_type="RGBA")
    links.new(factor, made.inputs[0])
    for socket, value in ((made.inputs[6], a), (made.inputs[7], b)):
        if isinstance(value, bpy.types.NodeSocket):
            links.new(value, socket)
        else:
            socket.default_value = (*value, 1)
    return made.outputs[2]


at = node("TexCoord").outputs["Object"]
high = node("SeparateXYZ", {"Vector": at}).outputs[1]
clouds, fine, brushed = grain(1.3), grain(9, 8), grain(5, 5, (0.35, 9, 3))
# The edges are where the bevel turns the light most: there the soot is worn off and the steel shines
geometry = node("NewGeometry")
turned = node("VectorMath", {0: node("Bevel", {"Radius": 0.05}, samples=8).outputs[0], 1: geometry.outputs["Normal"]}, operation="DOT_PRODUCT").outputs["Value"]
edge = sums("MULTIPLY", step(turned, 0.985, 0.86), step(fine, 0.3, 0.55), clamp=True)
scratch = step(grain(3.2, 2, (0.5, 7, 1), 0.4), 0.655, 0.69)
soot = step(clouds, 0.4, 0.66)
rust = sums("MULTIPLY", step(grain(2.6, 9, rough=0.72), 0.54, 0.7), 0.7)

color = blend(soot, (0.17, 0.175, 0.19), (0.03, 0.03, 0.034))
color = blend(rust, color, (0.12, 0.046, 0.02))
color = blend(sums("MULTIPLY", scratch, 0.55), color, (0.5, 0.5, 0.52))
color = blend(edge, color, (0.6, 0.6, 0.6))
rough = sums("ADD", step(brushed, 0.3, 0.7, 0.24, 0.42), sums("MULTIPLY", sums("ADD", soot, rust), 0.2), clamp=True)

# The heat: white at the foot of the letters, red further up, and gone at the middle, and up along the cracks
wander = sums("MULTIPLY", sums("SUBTRACT", grain(1.7, 5), 0.5), 0.75)
heat = step(sums("ADD", high, wander), -0.3, -1.12)
bent = node("VectorMath", {0: at, 1: node("VectorMath", {0: node("TexNoise", {"Vector": at, "Scale": 3.0, "Detail": 4.0}).outputs[1], "Scale": 0.35}, operation="SCALE").outputs[0]}, operation="ADD").outputs[0]
veins = node("TexVoronoi", {"Vector": bent, "Scale": 2.1}, feature="DISTANCE_TO_EDGE").outputs["Distance"]
reach = step(sums("ADD", high, wander), 0.3, -0.7)
crack = sums("MULTIPLY", step(veins, 0.028, 0.004), reach)
crust = step(grain(5.5, 8, rough=0.7), 0.42, 0.62)
glow = sums("ADD", sums("MULTIPLY", sums("POWER", heat, 2.2), sums("SUBTRACT", 1.0, sums("MULTIPLY", crust, 0.82))), sums("MULTIPLY", crack, 0.62), clamp=True)
ramp = node("ValToRGB", {"Fac": glow})
for place, tone in ((0.0, (0, 0, 0)), (0.12, (0.10, 0.004, 0.0)), (0.4, (0.95, 0.085, 0.004)), (0.75, (1.0, 0.22, 0.018)), (1.0, (1.0, 0.42, 0.07))):
    stop = ramp.color_ramp.elements.new(place) if 0 < place < 1 else ramp.color_ramp.elements[int(place)]
    stop.color = (*tone, 1)

relief = sums("ADD", sums("MULTIPLY", fine, 0.35), sums("ADD", sums("MULTIPLY", brushed, 0.16), sums("ADD", sums("MULTIPLY", clouds, 0.9), sums("ADD", sums("MULTIPLY", scratch, -0.18), sums("MULTIPLY", step(veins, 0.05, 0.0), sums("MULTIPLY", reach, -0.9))))))
bump = node("Bump", {"Height": relief, "Strength": 0.55, "Distance": 0.05, "Normal": node("Bevel", {"Radius": 0.022}, samples=6).outputs[0]})
body = node("BsdfPrincipled", {"Base Color": color, "Metallic": sums("SUBTRACT", 1.0, sums("MULTIPLY", rust, 0.6)), "Roughness": rough, "Normal": bump.outputs[0], "Emission Color": ramp.outputs[0], "Emission Strength": sums("MULTIPLY", glow, 4.6)})
links.new(body.outputs[0], node("OutputMaterial").inputs[0])
mesh.materials.clear()
mesh.materials.append(steel)

# --- The light --------------------------------------------------------------------------------------------------------

# What the steel mirrors: the dark red of the sky over the fire, and the night above it
world = bpy.data.worlds.new("night")
scene.world = world
world.use_nodes = True
sky = world.node_tree
ground = sky.nodes["Background"]
way = sky.nodes.new("ShaderNodeSeparateXYZ")
sky.links.new(sky.nodes.new("ShaderNodeTexCoord").outputs["Generated"], way.inputs[0])
ups = sky.nodes.new("ShaderNodeMapRange")
ups.inputs["From Min"].default_value = -1
sky.links.new(way.outputs[1], ups.inputs[0])
tones = sky.nodes.new("ShaderNodeValToRGB")
for place, tone in ((0.0, (0.5, 0.12, 0.02)), (0.42, (0.22, 0.045, 0.02)), (0.6, (0.03, 0.018, 0.03)), (1.0, (0.05, 0.075, 0.12))):
    stop = tones.color_ramp.elements.new(place) if 0 < place < 1 else tones.color_ramp.elements[int(place)]
    stop.color = (*tone, 1)
sky.links.new(ups.outputs[0], tones.inputs[0])
sky.links.new(tones.outputs[0], ground.inputs[0])


def lamp(place, size, power, tone, to=(0, 0, 0)):
    data = bpy.data.lights.new("lamp", "AREA")
    data.shape, data.size, data.size_y = "RECTANGLE", *size
    data.energy, data.color = power, tone
    made = bpy.data.objects.new("lamp", data)
    made.location = place
    made.rotation_euler = (Vector(to) - Vector(place)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(made)


lamp((-3.5, 6.5, 5.5), (9, 1.6), 1000, (0.72, 0.84, 1.0))
lamp((0, 5, -3.5), (14, 1.2), 900, (0.6, 0.76, 1.0))
lamp((5.5, 1.2, 6.5), (2.2, 3.5), 260, (1.0, 0.70, 0.45), (2.5, 0, 0))
lamp((0, -5.5, 4.5), (13, 1.6), 420, (1.0, 0.36, 0.09))

# Seen from a little below and near, so that it towers
camera = bpy.data.objects.new("camera", bpy.data.cameras.new("camera"))
camera.data.lens = 40
camera.location = (0, -2.7, 11.6)
camera.rotation_euler = (Vector((0, -0.1, 0)) - camera.location).to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(camera)
scene.camera = camera

scene.render.engine = "CYCLES"
preferences = bpy.context.preferences.addons["cycles"].preferences
preferences.compute_device_type = "OPTIX"
preferences.get_devices()
for device in preferences.devices:
    device.use = device.type == "OPTIX"
scene.cycles.device = "GPU"
scene.cycles.samples = int(OPTIONS.get("samples", 256))
scene.cycles.use_denoising = True
scene.cycles.sample_clamp_indirect = 6
scene.render.film_transparent = True
scene.render.resolution_x, scene.render.resolution_y = WIDTH, round(WIDTH * 0.36)
settings = scene.render.image_settings
settings.file_format, settings.color_mode, settings.color_depth = "OPEN_EXR", "RGBA", "32"
scene.render.filepath = OUT.replace(".npy", ".exr")
bpy.ops.render.render(write_still=True)
traced = bpy.data.images.load(scene.render.filepath)
pixels = np.empty(len(traced.pixels), np.float32)
traced.pixels.foreach_get(pixels)
np.save(OUT, pixels.reshape(traced.size[1], traced.size[0], 4)[::-1])
print("DONE")
