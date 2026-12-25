"""Makes the materials of the trial from shaders/, as the files of the engine cannot be read in a review:

UnrealEditor-Cmd.exe Scorch.uproject -run=pythonscript -script=tools/make_assets.py -AllowCommandletRendering
"""
import os
import shutil
import unreal

ROOT = unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir())
make = unreal.MaterialEditingLibrary
files = unreal.EditorAssetLibrary
kinds = unreal.CustomMaterialOutputType
props = unreal.MaterialProperty
ONE, THREE = kinds.CMOT_FLOAT1, kinds.CMOT_FLOAT3


def material(name, **settings):
    path = "/Game/" + name
    if files.does_asset_exist(path):
        files.delete_asset(path)
    made = unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, "/Game", unreal.Material, unreal.MaterialFactoryNew())
    for key, value in settings.items():
        made.set_editor_property(key, value)
    return made


def join(source, output, to, name):
    if not make.connect_material_expressions(source, output, to, name):
        raise RuntimeError(f"Cannot join {source.get_name()} {output} to {name}")


def custom(where, file, inputs, outputs):
    """A node of HLSL. An input is a kind of node, or the default of a parameter: four numbers, or one."""
    with open(os.path.join(ROOT, "shaders", file + ".hlsl"), encoding="utf-8") as text:
        code = text.read()
    with open(os.path.join(ROOT, "shaders", "place.hlsl"), encoding="utf-8") as text:
        code = code.replace("//PLACE", text.read())
    node = make.create_material_expression(where, unreal.MaterialExpressionCustom, -300, 0)
    node.set_editor_property("code", code)
    node.set_editor_property("output_type", THREE)
    pins = []
    for name in inputs:
        pin = unreal.CustomInput()
        pin.set_editor_property("input_name", name)
        pins.append(pin)
    node.set_editor_property("inputs", pins)
    more = []
    for name, kind in outputs.items():
        pin = unreal.CustomOutput()
        pin.set_editor_property("output_name", name)
        pin.set_editor_property("output_type", kind)
        more.append(pin)
    node.set_editor_property("additional_outputs", more)
    for i, (name, what) in enumerate(inputs.items()):
        if isinstance(what, tuple):
            source = make.create_material_expression(where, unreal.MaterialExpressionVectorParameter, -800, i * 150)
            source.set_editor_property("parameter_name", name)
            source.set_editor_property("default_value", unreal.LinearColor(*what))
            join(source, "RGBA", node, name)
        elif isinstance(what, float):
            source = make.create_material_expression(where, unreal.MaterialExpressionScalarParameter, -800, i * 150)
            source.set_editor_property("parameter_name", name)
            source.set_editor_property("default_value", what)
            join(source, "", node, name)
        elif isinstance(what, unreal.Texture):
            source = make.create_material_expression(where, unreal.MaterialExpressionTextureObject, -800, i * 150)
            source.set_editor_property("texture", what)
            grey = what.get_editor_property("compression_settings") == unreal.TextureCompressionSettings.TC_GRAYSCALE
            source.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_GRAYSCALE if grey
                else unreal.MaterialSamplerType.SAMPLERTYPE_LINEAR_COLOR)
            join(source, "", node, name)
        else:
            source = make.create_material_expression(where, what, -800, i * 150)
            join(source, "", node, name)
    return node


def picture(file, name):
    """A picture of the Godot screen, whose numbers are taken as they are."""
    task = unreal.AssetImportTask()
    for key, value in {"filename": os.path.join(ROOT, "..", "godot", file), "destination_path": "/Game", "destination_name": name,
            "automated": True, "replace_existing": True, "save": True}.items():
        task.set_editor_property(key, value)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    made = unreal.load_asset("/Game/" + name)
    made.set_editor_property("srgb", False)
    return made


def to(node, output, what):
    if not make.connect_material_property(node, output, what):
        raise RuntimeError(f"Cannot join {output} to {what}")


def done(made):
    make.recompile_material(made)
    files.save_loaded_asset(made)
    unreal.log("Made " + made.get_path_name())


WHERE = unreal.MaterialExpressionWorldPosition
WHITE = (1.0, 1.0, 1.0, 1.0)
NONE = (0.0, 0.0, 0.0, 0.0)
unlit = unreal.MaterialShadingModel.MSM_UNLIT

dirt = material("Dirt", tangent_space_normal=False)
node = custom(dirt, "dirt", {"P": WHERE, "N": unreal.MaterialExpressionVertexNormalWS, "Light": WHITE, "Dark": WHITE,
    "Blast0": NONE, "Blast1": NONE, "Blast2": NONE, "Heats": NONE},
    {"Normal": THREE, "Emissive": THREE, "Roughness": ONE, "Hollow": ONE})
for output, what in {"return": props.MP_BASE_COLOR, "Normal": props.MP_NORMAL, "Emissive": props.MP_EMISSIVE_COLOR,
        "Roughness": props.MP_ROUGHNESS, "Hollow": props.MP_AMBIENT_OCCLUSION}.items():
    to(node, output, what)
done(dirt)

sky = material("Sky", shading_model=unlit, two_sided=True)
node = custom(sky, "sky", {"P": WHERE, "T": unreal.MaterialExpressionTime, "Sun": NONE, "Top": WHITE, "Middle": WHITE, "Low": WHITE,
    "SunColor": WHITE, "Flash": 0.0, "Wind": 0.0}, {})
to(node, "", props.MP_EMISSIVE_COLOR)
done(sky)

shield = material("Shield", shading_model=unlit, two_sided=True, disable_depth_test=True, blend_mode=unreal.BlendMode.BLEND_ALPHA_COMPOSITE)
node = custom(shield, "shield", {"P": WHERE, "T": unreal.MaterialExpressionTime, "Place": WHITE, "Color": WHITE, "State": NONE,
    "Hit0": NONE, "Hit1": NONE, "Bounce": NONE, "Behind": unreal.MaterialExpressionSceneDepth, "Here": unreal.MaterialExpressionPixelDepth}, {"Alpha": ONE})
to(node, "return", props.MP_EMISSIVE_COLOR)
to(node, "Alpha", props.MP_OPACITY)
done(shield)

# The shapes of the weapons, and what the web game tells of them
sheet = picture("shapes.png", "Shapes")
sheet.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_VECTOR_DISPLACEMENTMAP)
sheet.set_editor_property("power_of_two_mode", unreal.TexturePowerOfTwoSetting.PAD_TO_POWER_OF_TWO)
sheet.set_editor_property("mip_gen_settings", unreal.TextureMipGenSettings.TMGS_SIMPLE_AVERAGE)
sheet.set_editor_property("never_stream", True)
files.save_loaded_asset(sheet)
unreal.log(f"The shapes are {sheet.blueprint_get_size_x()} x {sheet.blueprint_get_size_y()}")
os.makedirs(os.path.join(ROOT, "Content", "Told"), exist_ok=True)
for name in ["shapes.json", "weapons.json"]:
    shutil.copy(os.path.join(ROOT, "..", "godot", name), os.path.join(ROOT, "Content", "Told", name))
shot = material("Shot", tangent_space_normal=False, two_sided=True, blend_mode=unreal.BlendMode.BLEND_MASKED, opacity_mask_clip_value=0.4)
node = custom(shot, "shot", {"P": WHERE, "Place": WHITE, "Turn": WHITE, "Rect": NONE, "Point": NONE, "Sheet": sheet},
    {"Normal": THREE, "Emissive": THREE, "Metal": ONE, "Rough": ONE, "Mask": ONE})
for output, what in {"return": props.MP_BASE_COLOR, "Normal": props.MP_NORMAL, "Emissive": props.MP_EMISSIVE_COLOR,
        "Metal": props.MP_METALLIC, "Rough": props.MP_ROUGHNESS, "Mask": props.MP_OPACITY_MASK}.items():
    to(node, output, what)
done(shot)

for name, inputs in {
        "Engine": {"P": WHERE, "T": unreal.MaterialExpressionTime, "Place": WHITE, "Turn": WHITE, "Flame": NONE, "Halo": NONE, "Color": WHITE},
        "Flames": {"P": WHERE, "T": unreal.MaterialExpressionTime, "Base": unreal.MaterialExpressionObjectPositionWS, "State": WHITE},
        "Beam": {"P": WHERE, "T": unreal.MaterialExpressionTime, "Line": WHITE, "State": NONE}}.items():
    made = material(name, shading_model=unlit, two_sided=True, blend_mode=unreal.BlendMode.BLEND_ADDITIVE)
    to(custom(made, name.lower(), inputs, {}), "", props.MP_EMISSIVE_COLOR)
    done(made)

strip = picture("billows.png", "Billows")
strip.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_GRAYSCALE)
strip.set_editor_property("mip_gen_settings", unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS)
files.save_loaded_asset(strip)
if files.does_asset_exist("/Game/Volume"):
    files.delete_asset("/Game/Volume")
volume = unreal.AssetToolsHelpers.get_asset_tools().create_asset("Volume", "/Game", unreal.VolumeTexture, unreal.VolumeTextureFactory())
volume.set_editor_property("source2d_texture", strip)
volume.set_editor_property("source2d_tile_size_x", 48)
volume.set_editor_property("source2d_tile_size_y", 48)
volume.set_editor_property("srgb", False)
volume.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_GRAYSCALE)
volume.set_editor_property("mip_gen_settings", unreal.TextureMipGenSettings.TMGS_NO_MIPMAPS)
files.save_loaded_asset(volume)

fire = material("Fire", shading_model=unlit, two_sided=True, disable_depth_test=True,
    blend_mode=unreal.BlendMode.BLEND_ALPHA_COMPOSITE)
node = custom(fire, "fire", {"P": WHERE, "Place": WHITE, "Clock": WHITE, "SkyLight": WHITE, "SunColor": WHITE, "Volume": volume,
    "Burn": (0.84, 0.08, 0.66, 1.5), "More": (0.76, 0.85, 0.0, 0.0), "Hue": (1.0, 1.0, 1.0, 0.0), "Ground": WHITE}, {"Alpha": ONE})
to(node, "return", props.MP_EMISSIVE_COLOR)
to(node, "Alpha", props.MP_OPACITY)
done(fire)

# Paint, steel, and what glows
paint = material("Paint")
color = make.create_material_expression(paint, unreal.MaterialExpressionVectorParameter, -400, 0)
color.set_editor_property("parameter_name", "Color")
to(color, "", props.MP_BASE_COLOR)
for name, value, what in [("Metal", 0.35, props.MP_METALLIC), ("Rough", 0.42, props.MP_ROUGHNESS)]:
    each = make.create_material_expression(paint, unreal.MaterialExpressionScalarParameter, -400, 200)
    each.set_editor_property("parameter_name", name)
    each.set_editor_property("default_value", value)
    to(each, "", what)
done(paint)

glow = material("Glow", shading_model=unlit, used_with_instanced_static_meshes=True)
color = make.create_material_expression(glow, unreal.MaterialExpressionVectorParameter, -400, 0)
color.set_editor_property("parameter_name", "Color")
to(color, "", props.MP_EMISSIVE_COLOR)
done(glow)

stone = material("Stone", used_with_instanced_static_meshes=True)
color = make.create_material_expression(stone, unreal.MaterialExpressionConstant3Vector, -400, 0)
color.set_editor_property("constant", unreal.LinearColor(0.10, 0.07, 0.055))
to(color, "", props.MP_BASE_COLOR)
done(stone)
unreal.log("All materials made")
