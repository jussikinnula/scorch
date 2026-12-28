"""
The 3D scene at the top of the site: a moment of a battle, traced by Cycles in Blender. Everything in it is made here by
code, but the tanks, which are those of the field with depth in Godot and are written by tanks.gd first. Run from the root
of the repository:

  blender --background --factory-startup --python tools/hero/hero.py -- --tanks=<folder> --out=<folder>
      [--width=2560] [--samples=192] [--only=fires,smoke]

It does not trace the film picture by picture, which would take hours. It writes plates: the land and the tanks once for
each group of lights (the sky, the fires, the great explosion, each gun), and the smoke and the flashes apart from them.
film.py puts them together, moves them, and writes the still and the video of the site.
"""

import json
import math
import os
import random
import sys

import bpy
import numpy as np
from mathutils import Vector

try:
    import openvdb as vdb
except ImportError:
    import pyopenvdb as vdb

OPTIONS = dict(each[2:].split("=", 1) for each in sys.argv[sys.argv.index("--") + 1 :])
TANKS = OPTIONS["tanks"]
OUT = os.path.abspath(OPTIONS["out"])
os.makedirs(OUT, exist_ok=True)
ONLY = OPTIONS["only"].split(",") if "only" in OPTIONS else None
WIDTH = int(OPTIONS.get("width", 2560))
SAMPLES = int(OPTIONS.get("samples", 192))

rng = np.random.default_rng(1995)
random.seed(1995)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# --- Noise -----------------------------------------------------------------------------------------------------------


def smooth(low, high, value):
    t = np.clip((value - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def noise(shape, cells):
    """Smooth noise of -1 to 1 over an array, with so many cells along its longest side."""
    longest = max(shape)
    size = [max(2, int(math.ceil(cells * n / longest)) + 2) for n in shape]
    grid = rng.uniform(-1, 1, size).astype(np.float32)
    for axis, n in enumerate(shape):
        at = np.linspace(0, cells * n / longest, n, dtype=np.float32)
        low = np.minimum(at.astype(int), grid.shape[axis] - 2)
        t = at - low
        t = t * t * (3 - 2 * t)
        t = t.reshape([-1 if k == axis else 1 for k in range(len(shape))])
        grid = np.take(grid, low, axis) * (1 - t) + np.take(grid, low + 1, axis) * t
    return grid


def fractal(shape, cells, octaves, billows=False):
    total = np.zeros(shape, np.float32)
    weight = 0.0
    for i in range(octaves):
        part = noise(shape, cells * 2.03**i)
        if billows:
            part = 1 - 2.4 * np.abs(part)
        total += part * 0.5**i
        weight += 0.5**i
    return total / weight


def warped(field, amount, cells=5):
    """The same noise bent by another, so that it does not show the grid it is made on. The amount is a part of its side."""
    at = []
    for axis, n in enumerate(field.shape):
        index = np.arange(n).reshape([-1 if k == axis else 1 for k in range(field.ndim)])
        at.append(np.clip(index + (noise(field.shape, cells) * amount * max(field.shape)).astype(np.int32), 0, n - 1))
    return field[tuple(at)]


# --- Materials -------------------------------------------------------------------------------------------------------


def material(name):
    made = bpy.data.materials.new(name)
    made.use_nodes = True
    made.node_tree.nodes.clear()
    nodes, links = made.node_tree.nodes, made.node_tree.links
    out = nodes.new("ShaderNodeOutputMaterial")

    def node(kind, inputs=None, **settings):
        each = nodes.new("ShaderNode" + kind)
        for key, value in settings.items():
            setattr(each, key, value)
        for key, value in (inputs or {}).items():
            if isinstance(value, bpy.types.NodeSocket):
                links.new(value, each.inputs[key])
            else:
                each.inputs[key].default_value = value
        return each

    return made, node, out, links


def ramp(node, factor, stops):
    each = node("ValToRGB", {0: factor})
    elements = each.color_ramp.elements
    while len(elements) < len(stops):
        elements.new(0.5)
    for element, (at, color) in zip(elements, stops):
        element.position = at
        element.color = (*color, 1)
    return each.outputs[0]


def mix(node, factor, a, b, blend="MIX"):
    each = node("Mix", data_type="RGBA", blend_type=blend)
    links = each.id_data.links
    for socket, value in ((each.inputs[0], factor), (each.inputs[6], a), (each.inputs[7], b)):
        if isinstance(value, bpy.types.NodeSocket):
            links.new(value, socket)
        else:
            socket.default_value = (*value, 1) if isinstance(value, tuple) else value
    return each.outputs[2]


def glowing(name, color, strength):
    made, node, out, links = material(name)
    links.new(node("Emission", {"Color": (*color, 1), "Strength": strength}).outputs[0], out.inputs[0])
    return made


def paint(name, color, metal=0.1, rough=0.6, patches=0.0, wear=0.0, dirt=0.5):
    """Paint on steel: patches of camouflage, edges worn to the metal, and dust from below."""
    made, node, out, links = material(name)
    where = node("TexCoord").outputs["Object"]
    fine = node("TexNoise", {"Vector": where, "Scale": 60.0, "Detail": 8.0, "Roughness": 0.65}).outputs[0]
    shade = color
    if patches:
        field = node("TexNoise", {"Vector": where, "Scale": 13.0, "Detail": 2.0, "Distortion": 0.6}).outputs[0]
        spot = ramp(node, field, [(0.5, (0, 0, 0)), (0.53, (1, 1, 1))])
        shade = mix(node, spot, color, tuple(c * (1 - patches) for c in color))
    stain = ramp(node, fine, [(0.35, (0.45, 0.42, 0.4)), (0.62, (1.1, 1.08, 1.05))])
    shade = mix(node, 1.0, shade, stain, "MULTIPLY")
    metallic, roughness = metal, rough
    if wear:
        # An edge is where the rounded normal is another than the true one
        round_normal = node("Bevel", {"Radius": 0.028}, samples=6).outputs[0]
        flat = node("NewGeometry").outputs["Normal"]
        same = node("VectorMath", {0: round_normal, 1: flat}, operation="DOT_PRODUCT").outputs["Value"]
        edge = node("Math", {0: 1.0, 1: same}, operation="SUBTRACT").outputs[0]
        edge = node("Math", {0: edge, 1: fine}, operation="MULTIPLY").outputs[0]
        edge = ramp(node, edge, [(0.015, (0, 0, 0)), (0.07, (wear, wear, wear))])
        shade = mix(node, edge, shade, (0.2, 0.175, 0.15))
        metallic = node("Math", {0: edge, 1: metal}, operation="MAXIMUM").outputs[0]
    height = node("SeparateXYZ", {0: node("NewGeometry").outputs["Normal"]}).outputs[2]
    dust = node("Math", {0: height, 1: fine}, operation="MULTIPLY").outputs[0]
    dust = ramp(node, dust, [(0.3, (0, 0, 0)), (0.62, (dirt, dirt, dirt))])
    shade = mix(node, dust, shade, (0.16, 0.105, 0.065))
    bump = node("Bump", {"Height": fine, "Strength": 0.16, "Distance": 0.03}).outputs[0]
    surface = node(
        "BsdfPrincipled", {"Base Color": shade, "Metallic": metallic, "Roughness": roughness, "Normal": bump}
    )
    links.new(surface.outputs[0], out.inputs[0])
    return made


def smoke_material(name, color, density, fire, spread=0.35):
    """Smoke with fire in it: the grids are "density" and "flame", from 0 to 1."""
    made, node, out, links = material(name)
    thick = node("Attribute", attribute_name="density").outputs["Fac"]
    flame = node("Attribute", attribute_name="flame").outputs["Fac"]
    thick = node("Math", {0: thick, 1: density}, operation="MULTIPLY").outputs[0]
    body = node("VolumePrincipled", {"Color": (*color, 1), "Density": thick, "Anisotropy": spread})
    if fire:
        heat = ramp(
            node,
            flame,
            [(0.0, (0, 0, 0)), (0.25, (0.5, 0.03, 0.0)), (0.5, (1.0, 0.16, 0.012)), (0.75, (1.0, 0.42, 0.06)), (1.0, (1.0, 0.8, 0.38))],
        )
        power = node("Math", {0: flame, 1: 2.2}, operation="POWER").outputs[0]
        power = node("Math", {0: power, 1: fire}, operation="MULTIPLY").outputs[0]
        links.new(heat, body.inputs["Emission Color"])
        links.new(power, body.inputs["Emission Strength"])
    links.new(body.outputs[0], out.inputs[1])
    return made


# --- The land --------------------------------------------------------------------------------------------------------

CRATERS = [(-3.4, 1.5, 2.3), (8.6, 3.0, 2.0), (-9.0, 9.0, 3.2), (3.0, 13.0, 3.0), (-1.5, -5.6, 1.1), (14.0, 12.0, 3.4)]
# Where the tanks stand: x, y and how high the ground is made there
STANDS = [(2.6, -4.6, 0.55, 3.1), (-7.4, 15.0, 3.3, 3.4), (18.6, 21.0, 6.0, 4.2), (4.9, 27.0, 4.6, 3.6)]


def land(x, y, rough, ridges):
    """The height of the ground. `rough` and `ridges` are noise of the same shape as x and y."""
    far = smooth(2, 40, y)
    z = 0.35 * np.sin(x * 0.33 + 1.0) + 0.3 * np.sin(y * 0.4 + x * 0.12)
    z = z + far * (2.6 * np.sin(x * 0.15 + y * 0.05 + 0.4) + 2.2 * np.sin(x * 0.07 - y * 0.09 + 2.0))
    z = z + rough * (0.4 + 2.1 * far)
    for cx, cy, radius in CRATERS:
        d = np.hypot(x - cx, y - cy) / radius
        z = z - radius * 0.38 * np.clip(1 - d * d, 0, None) + radius * 0.13 * np.exp(-((d - 1.08) ** 2) / 0.03)
    for sx, sy, high, wide in STANDS:
        far_out = np.hypot(x - sx, (y - sy) * 0.8) / wide
        # A hill with gullies in its sides, flat only where the tank stands
        near = 1 / (1 + (far_out * (1 + 0.3 * ridges + 0.35 * rough) * 0.8) ** 3.2)
        near = np.maximum(near, np.exp(-((far_out * 1.45) ** 6)))
        z = z * (1 - near) + high * near
    return z


def grid_mesh(name, x, y, z):
    rows, columns = x.shape
    index = np.arange(rows * columns).reshape(rows, columns)
    faces = np.stack([index[:-1, :-1], index[:-1, 1:], index[1:, 1:], index[1:, :-1]], -1).reshape(-1, 4)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(np.stack([x, y, z], -1).reshape(-1, 3).tolist(), [], faces.tolist())
    mesh.shade_smooth()
    made = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(made)
    return made


def build_land():
    rows, columns = 1000, 1200
    v = np.linspace(0, 1, rows)[:, None]
    u = np.linspace(-1, 1, columns)[None, :]
    # Closer together near the camera, where the ground is seen from close by
    y = np.broadcast_to(-14.5 + 100 * v**2.3, (rows, columns)).astype(np.float32)
    x = (u * (9 + (y + 14.5) * 0.95)).astype(np.float32)
    rough = fractal((rows, columns), 9, 6)
    ridges = fractal((rows, columns), 22, 5, billows=True)
    z = land(x, y, rough, ridges)
    small = fractal((rows, columns), 120, 4)
    z = z + ridges * (0.07 + 0.35 * smooth(4, 40, y)) + small * (0.05 + 0.1 * smooth(0, 40, y))
    ground = grid_mesh("land", x, y, z)

    made, node, out, links = material("earth")
    where = node("NewGeometry").outputs["Position"]
    large = node("TexNoise", {"Vector": where, "Scale": 0.55, "Detail": 9.0, "Roughness": 0.62}).outputs[0]
    fine = node("TexNoise", {"Vector": where, "Scale": 7.0, "Detail": 12.0, "Roughness": 0.7}).outputs[0]
    stones = node("TexVoronoi", {"Vector": where, "Scale": 9.0, "Randomness": 1.0}).outputs[0]
    color = ramp(node, large, [(0.32, (0.028, 0.017, 0.012)), (0.5, (0.085, 0.05, 0.03)), (0.68, (0.17, 0.105, 0.06))])
    color = mix(node, 1.0, color, ramp(node, fine, [(0.3, (0.4, 0.38, 0.36)), (0.7, (1.25, 1.2, 1.15))]), "MULTIPLY")
    high = node("Math", {0: fine, 1: node("Math", {0: stones, 1: -0.35}, operation="MULTIPLY").outputs[0]}, operation="ADD")
    bump = node("Bump", {"Height": high.outputs[0], "Strength": 0.75, "Distance": 0.13}).outputs[0]
    surface = node("BsdfPrincipled", {"Base Color": color, "Roughness": 0.88, "Normal": bump})
    links.new(surface.outputs[0], out.inputs[0])
    ground.data.materials.append(made)
    return ground


ground = build_land()
bpy.context.view_layer.update()


def on_ground(x, y):
    hit, at, normal, _ = ground.ray_cast(Vector((x, y, 60)), Vector((0, 0, -1)))
    return (at, normal) if hit else (Vector((x, y, 0)), Vector((0, 0, 1)))


def build_stones():
    stone = paint("stone", (0.075, 0.06, 0.05), 0, 0.85, dirt=0.35)
    shapes = []
    for i in range(7):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=4, radius=1)
        each = bpy.context.object
        cuts = [(Vector(rng.normal(size=3)).normalized(), rng.uniform(0.45, 0.8)) for _ in range(15)]
        for vertex in each.data.vertices:
            for way, reach in cuts:
                over = vertex.co.dot(way) - reach
                if over > 0:
                    vertex.co -= way * over
        each.data.shade_flat()
        each.data.materials.append(stone)
        shapes.append(each.data)
        bpy.data.objects.remove(each)
    for i in range(1500):
        y = -13.5 + 34 * rng.random() ** 1.9
        x = rng.uniform(-1, 1) * (8 + (y + 14) * 0.8)
        size = 0.025 + 0.16 * rng.random() ** 6 + (0.012 * (y + 14) * rng.random() ** 4)
        put_stone(shapes, x, y, size)
    # The large ones at the lower corners frame the picture
    for x, y, size in [(-5.6, -10.0, 0.75), (-4.5, -10.9, 0.42), (-6.7, -8.2, 0.9), (6.9, -9.6, 0.62), (6.0, -10.6, 0.34), (8.4, -7.4, 0.9)]:
        put_stone(shapes, x, y, size)


def put_stone(shapes, x, y, size):
    if math.hypot(x - 2.6, y + 4.6) < 2.6:
        size = min(size, 0.07)
    at, _ = on_ground(x, y)
    each = bpy.data.objects.new("stone", random.choice(shapes))
    each.location = at + Vector((0, 0, size * 0.15))
    each.rotation_euler = rng.uniform(0, 6.28, 3)
    each.scale = size * rng.uniform(0.7, 1.3, 3)
    scene.collection.objects.link(each)


def build_trees():
    """Burnt trunks: a bent stem with some broken branches."""
    bark = paint("bark", (0.016, 0.012, 0.01), 0, 0.95, dirt=0.1)
    places = [(-6.3, -4.6, 2.3), (-8.3, -1.0, 2.8), (9.6, -2.2, 2.7), (-3.0, 8.5, 2.5), (11.5, 6.0, 3.0), (-13.0, 12.0, 3.4)]
    for _ in range(46):
        y = rng.uniform(9, 48)
        places.append((rng.uniform(-1, 1) * (8 + y * 0.75), y, rng.uniform(1.4, 3.0)))
    for x, y, high in places:
        if any(math.hypot(x - sx, y - sy) < 4.2 for sx, sy, _, _ in STANDS):
            continue
        curve = bpy.data.curves.new("tree", "CURVE")
        curve.dimensions = "3D"
        curve.bevel_depth = 1.0
        curve.bevel_resolution = 2
        base, _ = on_ground(x, y)
        lean = Vector((rng.uniform(-0.3, 0.3), rng.uniform(-0.2, 0.2), 1))
        stem = [base + Vector((0, 0, -0.2))]
        for i in range(7):
            stem.append(stem[-1] + (lean + Vector((*rng.uniform(-0.22, 0.22, 2), 0))) * high / 7)
        strands = [(stem, 0.05 * high, 0.012 * high)]
        for i in range(int(rng.integers(3, 7))):
            k = int(rng.integers(3, 7))
            turn = rng.uniform(0, 6.28)
            way = Vector((math.cos(turn), math.sin(turn), rng.uniform(0.3, 1.1)))
            branch = [stem[k]]
            for _ in range(3):
                branch.append(branch[-1] + (way + Vector(rng.uniform(-0.3, 0.3, 3))) * high * rng.uniform(0.05, 0.11))
            strands.append((branch, 0.02 * high, 0.004 * high))
        for points, thick, thin in strands:
            line = curve.splines.new("POLY")
            line.points.add(len(points) - 1)
            for i, p in enumerate(points):
                line.points[i].co = (*p, 1)
                line.points[i].radius = thick + (thin - thick) * i / (len(points) - 1)
        curve.materials.append(bark)
        scene.collection.objects.link(bpy.data.objects.new("tree", curve))


build_stones()
build_trees()

# --- The tanks ------------------------------------------------------------------------------------------------------

SCALE = 13.0


def build_tank(kind, coat, mark, at, turn, angle, scale=SCALE):
    """A tank on the ground, turned by `turn` degrees from the right of the picture, with its gun at `angle`. Gives the muzzle."""
    before = set(scene.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(TANKS, kind + ".glb"))
    parts = [each for each in scene.objects if each not in before]
    root = bpy.data.objects.new(kind, None)
    scene.collection.objects.link(root)
    paints = {
        "coat": paint(kind + " coat", coat, 0.1, 0.5, patches=0.55, wear=0.85),
        "dark": paint(kind + " dark", tuple(c * 0.6 for c in coat), 0.1, 0.55, wear=0.8),
        "kit": paint(kind + " kit", (0.06, 0.055, 0.05), 0.4, 0.5, wear=0.6),
        "track": paint(kind + " track", (0.085, 0.07, 0.055), 0.75, 0.45, wear=1.0, dirt=0.85),
        "rubber": paint(kind + " rubber", (0.016, 0.015, 0.014), 0, 0.85, dirt=0.7),
        "steel": paint(kind + " steel", (0.2, 0.2, 0.2), 0.9, 0.35, wear=0.6),
        "concrete": paint(kind + " concrete", (0.3, 0.28, 0.25), 0, 0.9),
        "glass": paint(kind + " glass", (0.02, 0.04, 0.06), 0.3, 0.1, dirt=0.2),
        "lamp": glowing(kind + " lamp", (1.0, 0.6, 0.28), 1.6),
        "glow": glowing(kind + " glow", (0.3, 0.7, 1.0), 5),
        "mark": glowing(kind + " mark", mark, 0.55),
    }
    for each in parts:
        if each.parent is None:
            each.parent = root
        if each.type == "MESH":
            name = each.name.split(".")[0].split("-")[-1]
            each.data.materials.clear()
            each.data.materials.append(paints[name])
        if each.name.split(".")[0] == "Gun":
            each.rotation_mode = "XYZ"
            each.rotation_euler = (0, -math.radians(angle), 0)
            gun = each
    ground_at, normal = on_ground(*at)
    root.location = ground_at + Vector((0, 0, -0.04))
    root.rotation_euler = (0, 0, math.radians(turn))
    root.scale = (scale,) * 3
    bpy.context.view_layer.update()
    reach = max((gun.matrix_world.inverted() @ each.matrix_world @ Vector(corner)).x for each in gun.children_recursive if each.type == "MESH" for corner in each.bound_box)
    muzzle = gun.matrix_world @ Vector((reach, 0, 0))
    way = (muzzle - gun.matrix_world.translation).normalized()
    return muzzle, way


hero_muzzle, hero_way = build_tank("heavy", (0.13, 0.14, 0.075), (1.0, 0.28, 0.03), (2.6, -4.6), -16, 33)
left_muzzle, left_way = build_tank("tank", (0.16, 0.055, 0.04), (1.0, 0.06, 0.03), (-7.4, 15.0), 8, 48, 15)
right_muzzle, right_way = build_tank("triple", (0.05, 0.11, 0.13), (0.1, 0.75, 1.0), (18.6, 21.0), 168, 40, 17)
far_muzzle, far_way = build_tank("car", (0.17, 0.14, 0.04), (1.0, 0.75, 0.05), (4.9, 27.0), 20, 55, 15)

# --- Fire and smoke -------------------------------------------------------------------------------------------------

CACHE = OUT
count = 0


layers = {"smoke": [], "flash": [], "hit": []}


def volume(density, flame, size, at, look, turn=None, layer="smoke"):
    """Grids as a volume whose longest side is `size` and whose middle of the floor is `at`."""
    global count
    count += 1
    voxel = size / max(density.shape)
    grids = []
    for name, values in (("density", density), ("flame", flame)):
        grid = vdb.FloatGrid()
        grid.copyFromArray(values.astype(np.float32), tolerance=0.002)
        grid.name = name
        grid.gridClass = vdb.GridClass.FOG_VOLUME
        grid.transform = vdb.createLinearTransform(voxelSize=voxel)
        grids.append(grid)
    file = os.path.join(CACHE, f"smoke-{count}.vdb")
    vdb.write(file, grids=grids)
    data = bpy.data.volumes.new("smoke")
    data.filepath = file
    data.materials.append(look)
    made = bpy.data.objects.new("smoke", data)
    middle = Vector((-density.shape[0] / 2 * voxel, -density.shape[1] / 2 * voxel, 0))
    if turn is not None:
        made.rotation_mode = "QUATERNION"
        made.rotation_quaternion = turn
        middle = turn @ middle
    made.location = Vector(at) + middle
    scene.collection.objects.link(made)
    layers[layer].append(made)
    return made


def axes(shape):
    longest = max(shape)
    x = ((np.arange(shape[0]) - shape[0] / 2) / longest).reshape(-1, 1, 1).astype(np.float32)
    y = ((np.arange(shape[1]) - shape[1] / 2) / longest).reshape(1, -1, 1).astype(np.float32)
    z = (np.arange(shape[2]) / longest).reshape(1, 1, -1).astype(np.float32)
    return x, y, z


def blend(a, b, k):
    """The smaller of two distances, with a soft seam."""
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def mushroom():
    shape = (330, 330, 330)
    x, y, z = axes(shape)
    r = np.sqrt(x * x + y * y)
    cap = np.sqrt((r - 0.17) ** 2 + ((z - 0.70) * 1.05) ** 2) - 0.165
    crown = np.sqrt(r**2 + ((z - 0.78) * 1.1) ** 2) - 0.2
    stem = r - (0.062 + 0.55 * np.abs(z - 0.36) ** 2.1)
    stem = np.maximum(stem, z - 0.7)
    skirt = np.sqrt((r - 0.25) ** 2 + ((z - 0.03) * 1.5) ** 2) - 0.085
    ring = np.sqrt((r - 0.15) ** 2 + ((z - 0.47) * 1.8) ** 2) - 0.035
    body = blend(blend(blend(cap, crown, 0.06), stem, 0.07), blend(skirt, ring, 0.03), 0.05)
    billows = warped(fractal(shape, 8, 5, billows=True), 0.035)
    wide = fractal(shape, 4, 2)
    body = body - 0.062 * billows - 0.045 * wide
    density = smooth(0.0, -0.022, body)
    # The fire is in the creases between the billows, under the cap and up the stem
    crease = smooth(0.35, -0.35, billows)
    under = (smooth(0.80, 0.5, z) * 0.75 + 0.25) * (0.52 + 0.48 * smooth(0.38, 0.6, z))
    heat = smooth(0.0, -0.09, body) * 0.55 + crease * 0.75 * under + wide * 0.25
    flame = density * np.clip(heat * (0.45 + 0.65 * under), 0, 1)
    return density, flame


def fireball(shape, hot=1.0, cells=6):
    x, y, z = axes(shape)
    top = shape[2] / max(shape)
    d = np.sqrt((x / 0.34) ** 2 + (y / 0.34) ** 2 + ((z - top * 0.42) / (top * 0.4)) ** 2) - 1
    billows = warped(fractal(shape, cells, 5, billows=True), 0.06)
    d = d - 0.45 * billows - 0.75 * noise(shape, 2.6)
    density = smooth(0.05, -0.18, d)
    flame = density * np.clip(hot * (smooth(0.4, -0.5, billows) * 0.7 + smooth(0.0, -0.8, d) * 0.6), 0, 1)
    return density, flame


def plume(shape, lean=0.35, hot=0.0, start=0.05, spread=0.22, cells=9):
    """A column of smoke that leans with the wind and widens, with fire at its foot."""
    x, y, z = axes(shape)
    top = shape[2] / max(shape)
    t = z / top
    middle = lean * t**1.5 - lean * 0.5
    r = np.sqrt((x - middle) ** 2 + y**2)
    wide = start + spread * t**0.8
    billows = fractal(shape, cells, 5, billows=True)
    d = r / wide - 1 - 0.75 * billows
    edge = np.maximum(np.abs(x) / (shape[0] / 2 / max(shape)), np.abs(y) / (shape[1] / 2 / max(shape)))
    density = smooth(0.1, -0.5, d) * smooth(1.0, 0.45, t) * (1 - 0.72 * t) * smooth(1.0, 0.7, edge)
    flame = density * np.clip(hot * smooth(0.26, 0.0, t) * (0.55 + 0.6 * smooth(0.5, -0.4, billows)), 0, 1)
    return density, flame


def jet(shape, hot):
    """The flash of a gun: a cone of fire that turns to smoke, along the third axis."""
    x, y, z = axes(shape)
    top = shape[2] / max(shape)
    t = z / top
    r = np.sqrt(x * x + y * y)
    wide = 0.025 + 0.2 * np.clip(np.sin(np.clip(t * 1.15, 0, 1) * math.pi), 0, 1) ** 0.8 * (0.35 + t)
    billows = fractal(shape, 8, 5, billows=True)
    d = r / wide - 1 - 0.7 * billows
    density = smooth(0.1, -0.5, d) * smooth(1.0, 0.75, t)
    core = smooth(1.0, 0.0, r / (wide * 1.1)) * smooth(0.85, 0.15, t)
    return density, density * np.clip(core * hot * (0.8 + 0.3 * billows), 0, 1)


BLAST = (11.5, 47.0)
blast_at, _ = on_ground(*BLAST)
blast_at = Vector((*BLAST, blast_at.z - 1.0))
fire_smoke = smoke_material("fire and smoke", (0.17, 0.12, 0.10), 2.6, 26)
black_smoke = smoke_material("black smoke", (0.07, 0.06, 0.06), 2.0, 20)
grey_smoke = smoke_material("grey smoke", (0.42, 0.36, 0.32), 1.3, 30)
flash = smoke_material("flash", (0.5, 0.4, 0.33), 2.4, 95)

volume(*mushroom(), 31, blast_at, fire_smoke)

# Smaller explosions, plumes and burning ground
for x, y, size in [(-13.5, 31.0, 7.0), (1.5, 19.5, 3.4)]:
    at, _ = on_ground(x, y)
    volume(*fireball((150, 150, 160)), size, at + Vector((0, 0, -size * 0.12)), fire_smoke)
for x, y, size, lean in [(-17.0, 40.0, 24, 0.3), (-4.5, 36.0, 17, 0.28), (24.0, 34.0, 19, 0.3), (-11.5, 20.5, 9, 0.3), (9.0, 9.5, 5.0, 0.3)]:
    at, _ = on_ground(x, y)
    volume(*plume((160, 120, 190), lean, 1.0), size, at + Vector((lean * size * 0.4, 0, -0.2)), black_smoke)

lights = {"sky": [], "fires": [], "blast": [], "gun-0": [], "gun-1": [], "gun-2": []}


def lamp(group, at, color, power, radius):
    data = bpy.data.lights.new("lamp", "POINT")
    data.color = color
    data.energy = power
    data.shadow_soft_size = radius
    made = bpy.data.objects.new("lamp", data)
    made.location = at
    scene.collection.objects.link(made)
    lights[group].append(made)


FIRE = (1.0, 0.36, 0.09)
shapes = [plume((90, 70, 110), 0.12, 1.5, 0.12, 0.05, 6) for _ in range(4)]
shapes = [(d * 0.55, np.clip(f * 1.4, 0, 1)) for d, f in shapes]
for x, y, size in [(-5.2, 3.2, 1.3), (-4.1, 3.9, 1.0), (-10.4, 6.5, 1.7), (-9.2, 7.4, 1.2), (7.9, 2.4, 1.1), (9.3, 3.7, 1.5), (0.6, 9.5, 1.4), (2.2, 10.3, 1.0), (-14.0, 17.0, 2.2), (-1.8, 17.5, 1.7), (11.5, 14.5, 1.9), (12.8, 15.2, 1.4), (20.0, 26.0, 2.6), (-6.6, -6.4, 0.55), (7.4, -6.2, 0.6)]:
    at, _ = on_ground(x, y)
    volume(*random.choice(shapes), size, at + Vector((0, 0, -0.08 * size)), grey_smoke)
    lamp("fires", at + Vector((0, -0.2, size * 0.45)), FIRE, 95 * size**2, size * 0.25)

# The guns that have just fired
up = Vector((0, 0, 1))
volume(*jet((130, 130, 230), 1.5), 3.6, hero_muzzle, flash, up.rotation_difference(hero_way), "flash")
lamp("gun-0", hero_muzzle + hero_way * 0.7, (1.0, 0.5, 0.16), 2600, 0.35)
volume(*jet((100, 100, 170), 1.4), 3.4, left_muzzle, flash, up.rotation_difference(left_way), "flash")
lamp("gun-1", left_muzzle + left_way * 0.7, (1.0, 0.5, 0.16), 2200, 0.35)
volume(*jet((100, 100, 170), 1.4), 3.8, right_muzzle, flash, up.rotation_difference(right_way), "flash")
lamp("gun-2", right_muzzle + right_way * 0.7, (1.0, 0.5, 0.16), 2400, 0.35)
# The dust that the shot of the nearest tank has raised around it
for x, y, size in [(1.0, -4.2, 3.0), (5.6, -3.3, 3.2), (3.4, -2.4, 3.6)]:
    at, _ = on_ground(x, y)
    density, flame = fireball((120, 120, 70), 0.0, 5)
    volume(density * 0.16, flame, size, at + Vector((0, 0, -0.35)), grey_smoke)

lamp("blast", blast_at + Vector((0, -7, 13)), FIRE, 90000, 5)
lamp("blast", blast_at + Vector((0, -8, 3)), (1.0, 0.42, 0.12), 42000, 4)

# --- The shots ------------------------------------------------------------------------------------------------------

GRAVITY = 6.2


def shot(gun, start, way, speed, thick, drift=0.0):
    """A shot for film.py, which draws it: where it starts, how it flies, and when and where it comes down."""
    t = 0.2
    while t < 6:
        at = start + way * speed * t + Vector((drift * t * t, 0, -GRAVITY * t * t / 2))
        if at.z < on_ground(at.x, at.y)[0].z:
            break
        t += 0.02
    return dict(gun=gun, start=list(start), velocity=list(way * speed), drift=drift, thick=thick, lands=t, at=list(at))


shots = [
    shot(0, hero_muzzle, hero_way, 14.5, 0.07),
    shot(1, left_muzzle, left_way, 12.2, 0.09),
    shot(2, right_muzzle, right_way, 12.6, 0.1),
    # The warheads of a MIRV, which come down together
    *(shot(None, Vector((-15.0, 34.0, 23.0)), Vector((1.6 + i * 1.25, 0, 0.8 - abs(i - 2) * 0.35)), 1.0, 0.08) for i in range(5)),
]

# --- The sky, the light and the camera ------------------------------------------------------------------------------

world = bpy.data.worlds.new("sky")
scene.world = world
world.use_nodes = True
nodes, links = world.node_tree.nodes, world.node_tree.links
nodes.clear()


def sky_node(kind, inputs=None, **settings):
    each = nodes.new("ShaderNode" + kind)
    for key, value in settings.items():
        setattr(each, key, value)
    for key, value in (inputs or {}).items():
        if isinstance(value, bpy.types.NodeSocket):
            links.new(value, each.inputs[key])
        else:
            each.inputs[key].default_value = value
    return each


way = sky_node("TexCoord").outputs["Generated"]
high = sky_node("SeparateXYZ", {0: way}).outputs[2]
sky = ramp(sky_node, high, [(0.0, (0.95, 0.27, 0.06)), (0.07, (0.55, 0.12, 0.045)), (0.2, (0.13, 0.04, 0.05)), (0.42, (0.022, 0.018, 0.035)), (1.0, (0.006, 0.008, 0.02))])
stretched = sky_node("Mapping", {"Vector": way, "Scale": (1.6, 1.6, 5.0)}).outputs[0]
clouds = sky_node("TexNoise", {"Vector": stretched, "Scale": 2.3, "Detail": 10.0, "Roughness": 0.6, "Distortion": 0.5}).outputs[0]
cover = ramp(sky_node, clouds, [(0.42, (0, 0, 0)), (0.66, (0.93, 0.93, 0.93))])
lit = ramp(sky_node, high, [(0.0, (0.5, 0.11, 0.03)), (0.16, (0.13, 0.036, 0.024)), (0.45, (0.014, 0.011, 0.017))])
sky = mix(sky_node, cover, sky, lit)
back = sky_node("Background", {"Color": sky, "Strength": 0.85})
links.new(back.outputs[0], nodes.new("ShaderNodeOutputWorld").inputs[0])

sun = bpy.data.lights.new("moon", "SUN")
sun.color = (0.42, 0.56, 1.0)
sun.energy = 0.9
sun.angle = 0.05
moon = bpy.data.objects.new("moon", sun)
moon.rotation_euler = (math.radians(48), math.radians(-28), 0)
scene.collection.objects.link(moon)

# The light of the fire behind on the side of the nearest tank, and a cold one from the left, so that its shape is read
for at, to, color, power, size in [((10, -1, 5), (2.6, -4.6, 1.2), (1.0, 0.42, 0.13), 900, 3), ((-4, -12, 5), (2.6, -4.6, 1.0), (0.5, 0.63, 1.0), 330, 4)]:
    data = bpy.data.lights.new("area", "AREA")
    data.color, data.energy, data.size = color, power, size
    each = bpy.data.objects.new("area", data)
    each.location = at
    each.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(each)
    lights["blast" if color[2] < 0.5 else "sky"].append(each)
lights["sky"].append(moon)

camera_data = bpy.data.cameras.new("camera")
camera = bpy.data.objects.new("camera", camera_data)
scene.collection.objects.link(camera)
camera.location = (0.3, -14.2, 2.15)
camera.rotation_euler = (Vector((0.9, 6, 4.3)) - camera.location).to_track_quat("-Z", "Y").to_euler()
camera_data.lens = 30
camera_data.dof.use_dof = True
camera_data.dof.focus_distance = 10.5
camera_data.dof.aperture_fstop = 1.6
camera_data.clip_end = 400
scene.camera = camera

scene.render.engine = "CYCLES"
preferences = bpy.context.preferences.addons["cycles"].preferences
preferences.compute_device_type = "OPTIX"
preferences.get_devices()
for device in preferences.devices:
    device.use = device.type == "OPTIX"
cycles = scene.cycles
cycles.device = "GPU"
cycles.samples = SAMPLES
cycles.use_adaptive_sampling = True
cycles.adaptive_threshold = 0.015
cycles.use_denoising = True
cycles.max_bounces = 6
cycles.volume_bounces = 2
cycles.sample_clamp_indirect = 6
scene.render.resolution_x = WIDTH
scene.render.resolution_y = round(WIDTH * 9 / 16)
scene.render.film_transparent = True
settings = scene.render.image_settings
settings.file_format = "OPEN_EXR"
settings.color_mode = "RGBA"
settings.color_depth = "16"

# --- The plates -----------------------------------------------------------------------------------------------------

# One more explosion, alone before the camera: film.py puts it where a shot comes down
hit_at = Vector((0, -200, 0))
volume(*fireball((170, 170, 180), 1.25), 6, hit_at, fire_smoke, None, "hit")
hit_camera = bpy.data.objects.new("hit camera", bpy.data.cameras.new("hit camera"))
hit_camera.location = hit_at + Vector((0, -14, 2.6))
hit_camera.rotation_euler = (math.radians(90), 0, 0)
hit_camera.data.lens = 62
scene.collection.objects.link(hit_camera)

solid = [each for each in scene.objects if each.type in ("MESH", "CURVE")]
marks = [node for each in bpy.data.materials if each.name.split(".")[0].split(" ")[-1] in ("mark", "lamp", "glow") for node in each.node_tree.nodes if node.type == "EMISSION"]
emission = {}
for each in (fire_smoke, black_smoke, grey_smoke, flash):
    body = next(node for node in each.node_tree.nodes if node.type == "PRINCIPLED_VOLUME")
    emission[each.name] = body
powers = {name: body.inputs["Emission Strength"].links[0].from_socket for name, body in emission.items()}


def burn(names):
    """Only the smoke of these materials gives light."""
    for name, body in emission.items():
        links = body.id_data.links
        for link in list(body.inputs["Emission Strength"].links):
            links.remove(link)
        body.inputs["Emission Strength"].default_value = 0
        if name in names:
            links.new(powers[name], body.inputs["Emission Strength"])


def plate(name, groups, shown=(), burning=(), sky=False, eye=camera, size=None, holdout=True, margin=1.0):
    if ONLY and name not in ONLY:
        return
    for group, each in lights.items():
        for light in each:
            light.hide_render = group not in groups
    for layer, each in layers.items():
        for smoke in each:
            smoke.visible_camera = layer in shown
            # The smoke of a flash would throw a shadow long after it is gone
            smoke.hide_render = (layer != "smoke" or not holdout) and layer not in shown
    for each in solid:
        each.is_holdout = bool(shown)
        each.hide_render = not holdout
    for node in marks:
        node.mute = not sky
    burn(burning)
    back.inputs["Strength"].default_value = 0.85 if sky else 0.0
    scene.camera = eye
    scene.render.resolution_x, scene.render.resolution_y = size or (round(WIDTH * margin / 2) * 2, round(WIDTH * 9 / 16 * margin / 2) * 2)
    eye.data.sensor_width = 36 * margin
    view = scene.view_layers[0]
    view.use_pass_z = name == "sky"
    scene.render.film_transparent = name != "sky"
    file = os.path.join(OUT, name + ".exr")
    scene.render.filepath = file
    bpy.ops.render.render(write_still=True)
    picture = bpy.data.images.load(file)
    pixels = np.empty(len(picture.pixels), np.float32)
    picture.pixels.foreach_get(pixels)
    pixels = pixels.reshape(picture.size[1], picture.size[0], 4)[::-1]
    np.save(os.path.join(OUT, name + ".npy"), np.minimum(pixels, 60000).astype(np.float16))
    bpy.data.images.remove(picture)
    print("PLATE", name, flush=True)


def depth():
    """How far away what each pixel shows is, for the haze: found by casting a ray through it."""
    if ONLY and "depth" not in ONLY:
        return
    wide, high = WIDTH, round(WIDTH * 9 / 16)
    graph = bpy.context.evaluated_depsgraph_get()
    frame = [camera.matrix_world @ corner for corner in camera_data.view_frame(scene=scene)]
    right_top, right_bottom, left_bottom, left_top = frame
    eye = camera.matrix_world.translation
    far = np.full((high, wide), 1000.0, np.float32)
    for row in range(high):
        for column in range(wide):
            u, v = (column + 0.5) / wide, (row + 0.5) / high
            to = left_top.lerp(right_top, u).lerp(left_bottom.lerp(right_bottom, u), v)
            hit, at, *_ = scene.ray_cast(graph, eye, (to - eye).normalized())
            if hit:
                far[row, column] = (at - eye).length
    np.save(os.path.join(OUT, "depth.npy"), far)


scene.render.resolution_x, scene.render.resolution_y = WIDTH, round(WIDTH * 9 / 16)
bpy.context.view_layer.update()
projection = camera.calc_matrix_camera(bpy.context.evaluated_depsgraph_get(), x=WIDTH, y=round(WIDTH * 9 / 16))
with open(os.path.join(OUT, "scene.json"), "w") as file:
    json.dump(
        dict(
            view=[list(row) for row in projection @ camera.matrix_world.inverted()],
            eye=list(camera.location),
            gravity=GRAVITY,
            shots=shots,
            blast=list(blast_at),
            muzzles=[list(each) for each in (hero_muzzle, left_muzzle, right_muzzle)],
            ways=[list(each) for each in (hero_way, left_way, right_way)],
        ),
        file,
    )
depth()
plate("sky", ["sky"], sky=True)
plate("fires", ["fires"], burning=["grey smoke", "black smoke"])
plate("blast", ["blast"], burning=["fire and smoke"])
for i in range(3):
    plate(f"gun-{i}", [f"gun-{i}"])
everything = ["sky", "fires", "blast"]
plate("smoke", everything, ["smoke"], ["fire and smoke", "black smoke", "grey smoke"])
plate("flash", everything, ["flash"], ["flash"], margin=1.4)
plate("hit", [], ["hit"], ["fire and smoke"], eye=hit_camera, size=(640, 640), holdout=False)
print("DONE")
