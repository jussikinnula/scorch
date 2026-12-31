shader_type spatial;
render_mode unshaded, shadows_disabled, fog_disabled, blend_mix, depth_draw_never;
// A tank under the ground, see buried.gdshader: first a little larger and dark, which is its edge, and then itself.

#include "buried.gdshaderinc"

uniform sampler2D depths : hint_depth_texture, filter_nearest, repeat_disable;
uniform vec3 color : source_color;
uniform bool edge_only = false;

varying vec3 seen_at;

void vertex() {
	// A thin gun would be lost in the layers of the rock, so it is a little thicker
	seen_at = (MODELVIEW_MATRIX * vec4(VERTEX + NORMAL * (edge_only ? EDGE : 0.003), 1.0)).xyz;
	POSITION = in_front(PROJECTION_MATRIX * vec4(seen_at, 1.0), edge_only ? 0.00001 : 0.0001);
}

void fragment() {
	vec4 there = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, texture(depths, SCREEN_UV).r, 1.0);
	// How much dirt is before it, in pixels of the field: a little is the ground that it stands in
	float before = (there.z / there.w - seen_at.z) * 100.0;
	vec3 normal = normalize(NORMAL);
	float up = normalize((INV_VIEW_MATRIX * vec4(normal, 0.0)).xyz).y;
	float edge = 1.0 - abs(dot(normal, normalize(-seen_at)));
	ALBEDO = color * (0.30 + 0.35 * max(up, 0.0) + 0.45 * edge * edge) * COLOR.rgb;
	ALPHA = smoothstep(0.5, 3.0, before) * (edge_only ? 0.45 : 0.47);
	if (edge_only) ALBEDO = vec3(0.004);
}
