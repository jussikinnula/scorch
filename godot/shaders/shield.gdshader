shader_type canvas_item;
render_mode blend_premul_alpha;
// A shield in the flat field.

#include "shield.gdshaderinc"

void fragment() {
	COLOR = shield((UV * 2.0 - 1.0) * ROOM);
}
