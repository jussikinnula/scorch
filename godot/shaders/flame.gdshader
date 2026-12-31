shader_type canvas_item;
render_mode blend_premul_alpha;
// The flames of the wrecks and the trees (fires.gd). Many are drawn at once: a tongue has its number in its corners, as
// a puff of dust.gdshader. The strength is in the cover.

#include "flame.gdshaderinc"

uniform sampler3D volume : filter_linear, repeat_enable;
uniform float tone = 1.0;

varying vec4 tint;

void vertex() {
	tint = COLOR;
}

void fragment() {
	float number = floor(UV.x / 2.0);
	COLOR = flame_at(volume, vec2((UV.x - number * 2.0) * 2.0 - 1.0, 1.0 - UV.y), number, TIME) * tint.a;
	COLOR.rgb *= tone;
}
