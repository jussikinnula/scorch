shader_type canvas_item;
// A puff of dust or smoke (dust.gd): a soft ball of lumps, lit from the side of the sun. Many are drawn at once, so what
// each of them has of its own is in its corners: UV.x is where in the puff, and twice its number, UV.y is where, and
// twice how old it is in tenths of a second. The colour is that of the dust, and how thick it is.

uniform sampler3D volume : filter_linear, repeat_enable;
uniform vec3 sun_color : source_color = vec3(1.0, 0.9, 0.8);
uniform vec3 sky_light : source_color = vec3(0.6);
uniform float sun_side = 1.0;

varying vec4 tint;

void vertex() {
	tint = COLOR;
}

void fragment() {
	vec2 number = floor(UV / 2.0);
	vec2 p = (UV - number * 2.0) * 2.0 - 1.0;
	float age = number.y * 0.1;
	// No two of them are round in the same way
	vec3 bend = vec3(p * 0.21, number.x * 0.173 + age * 0.01);
	vec2 bent = p + (vec2(texture(volume, bend).r, texture(volume, bend.yxz + 0.37).r) - 0.6) * 1.5 * length(p);
	float inside = 1.0 - dot(bent, bent);
	vec4 seen = vec4(0.0);
	if (inside > 0.0) {
		float z = sqrt(inside);
		vec3 at = vec3(p, -z * 0.6) * 0.42 + vec3(number.x * 0.137, number.x * 0.071 + age * 0.012, number.x * 0.213);
		float large = texture(volume, at).r;
		float small = texture(volume, at * 2.7 + 0.3).r;
		float lump = large * 0.7 + small * 0.3;
		float beside = texture(volume, at + vec3(sun_side * 0.05, -0.07, 0.0)).r * 0.7 + texture(volume, at * 2.7 + 0.3 + vec3(sun_side * 0.05, -0.07, 0.0)).r * 0.3;
		float thick = smoothstep(0.15, 1.15, z + (0.6 - lump) * 1.9);
		vec3 normal = normalize(vec3(p, z + 0.3));
		float lit = clamp(dot(normal, normalize(vec3(sun_side * 0.55, -0.75, 0.4))) * 0.55 + 0.5 + (beside - lump) * 1.6, 0.0, 1.3);
		vec3 light = sky_light * 0.55 + (sun_color * 0.75 + 0.25) * lit * 0.75;
		seen = vec4(tint.rgb * light, tint.a * thick * smoothstep(0.0, 0.5, inside) * smoothstep(1.0, 0.75, max(abs(p.x), abs(p.y))));
	}
	COLOR = seen;
}
