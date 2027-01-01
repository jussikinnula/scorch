// A puff of dust or smoke: a soft ball of lumps, lit from the side of the sun. p goes from -1 to 1 across it and down it,
// no two numbers are round in the same way, and it changes with its age, in seconds.

uniform sampler3D volume : filter_linear, repeat_enable;
uniform vec3 sun_color : source_color = vec3(1.0, 0.9, 0.8);
uniform vec3 sky_light : source_color = vec3(0.6);
uniform float sun_side = 1.0;

vec4 puff_at(vec2 p, float number, float age, vec4 tint) {
	vec3 bend = vec3(p * 0.21, number * 0.173 + age * 0.01);
	vec2 bent = p + (vec2(texture(volume, bend).r, texture(volume, bend.yxz + 0.37).r) - 0.6) * 1.5 * length(p);
	float inside = 1.0 - dot(bent, bent);
	if (inside <= 0.0) return vec4(0.0);
	float z = sqrt(inside);
	vec3 at = vec3(p, -z * 0.6) * 0.42 + vec3(number * 0.137, number * 0.071 + age * 0.012, number * 0.213);
	float large = texture(volume, at).r;
	float small = texture(volume, at * 2.7 + 0.3).r;
	float lump = large * 0.7 + small * 0.3;
	float sunward = texture(volume, at + vec3(sun_side * 0.05, -0.07, 0.0)).r * 0.7 + texture(volume, at * 2.7 + 0.3 + vec3(sun_side * 0.05, -0.07, 0.0)).r * 0.3;
	float thick = smoothstep(0.15, 1.15, z + (0.6 - lump) * 1.9);
	vec3 normal = normalize(vec3(p, z + 0.3));
	float lit = clamp(dot(normal, normalize(vec3(sun_side * 0.55, -0.75, 0.4))) * 0.55 + 0.5 + (sunward - lump) * 1.6, 0.0, 1.3);
	vec3 light = sky_light * 0.55 + (sun_color * 0.75 + 0.25) * lit * 0.75;
	return vec4(tint.rgb * light, tint.a * thick * smoothstep(0.0, 0.5, inside) * smoothstep(1.0, 0.75, max(abs(p.x), abs(p.y))));
}
