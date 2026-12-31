shader_type canvas_item;
// Puffs of dust or smoke (dust.gd). Many are drawn at once, so what each of them has of its own is in its corners: UV.x is
// where in the puff, and twice its number, UV.y is where, and twice how old it is in tenths of a second. The colour is that
// of the dust, and how thick it is.

#include "dust.gdshaderinc"

varying vec4 tint;

void vertex() {
	tint = COLOR;
}

void fragment() {
	vec2 number = floor(UV / 2.0);
	COLOR = puff_at((UV - number * 2.0) * 2.0 - 1.0, number.x, number.y * 0.1, tint);
}
