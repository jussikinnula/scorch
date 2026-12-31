shader_type canvas_item;
render_mode blend_premul_alpha, unshaded;
// The beams, as the web game draws them. That of a Laser (client/components/laserBeam.ts) is a white-hot core in a soft red
// glow. The one that a destroyed tank goes up in (plasmaBeam.ts) is a tube of blue gas with a white-hot thread in it and two
// strands that wind around it. The dirt they go through is hot rock that cools after them. Each is on a pane along the beam,
// in pixels of the field from where that begins (beams.gd).

const float ROOM = 40.0;
const int PARTS = 16;
const int TANKS = 10;

uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform vec2 box = vec2(1.0);
// How far it has come, how wide it is and how bright, and how hot the dirt is
uniform bool plasma = false;
uniform float age = 0.0;
uniform float reached = 0.0;
uniform float wide = 0.0;
uniform float level = 0.0;
uniform float heat = 0.0;
// How far the edges of the way through the dirt are from the middle, and how far to each side of that they glow
uniform float aside = 0.0;
uniform float rock = 3.5;
// Where it goes into the dirt and out of it, and through tanks
uniform vec2 parts[PARTS];
uniform int part_count = 0;
uniform float tanks[TANKS];
uniform int tank_count = 0;

const vec3 RED = vec3(1.0, 0.012, 0.03);
const vec3 BLUE = vec3(0.03, 0.1, 1.1);

vec4 over(vec4 under, vec3 color, float much) {
	return vec4(color * much, much) + under * (1.0 - much);
}

float soft(float far, float reach, float falls) {
	float at = min(1.0, far / max(0.01, reach));
	return pow(1.0 - at, falls) * (1.0 - 0.25 * at);
}

void fragment() {
	vec2 p = UV * box - ROOM;
	float pixel = length(vec2(dFdx(p.y), dFdy(p.y)));
	float far = length(vec2(max(0.0, -p.x) + max(0.0, p.x - reached), p.y));
	vec4 seen = vec4(0.0);
	float glow = 8.0 * (0.35 + 0.65 * wide);
	if (plasma && level > 0.0) {
		seen = over(seen, BLUE, 0.35 * level * soft(far, 38.0, 1.8));
	} else if (level > 0.0) {
		seen = over(seen, RED, 0.22 * level * soft(far, 32.0, 1.6));
		seen = over(seen, RED, level * soft(far, glow, 1.3));
		// Wider where it leaves the barrel
		float from = length(vec2(max(0.0, -p.x) + max(0.0, p.x - glow * 4.0), p.y));
		seen = over(seen, RED, level * soft(from, glow * 1.6, 1.3) * step(p.x, reached) * smoothstep(glow * 5.0, 0.0, p.x));
	}
	if (heat > 0.01) {
		// Some of it glows far into the rock, and some hardly at all
		float lump = smoothstep(0.25, 0.75, texture(noise, vec2(p.x / 520.0, p.y / 260.0 + sign(p.y) * 0.21 + 0.37)).r) * 0.6
			+ smoothstep(0.3, 0.7, texture(noise, vec2(p.x / 190.0, p.y / 190.0 + sign(p.y) * 0.17 + 0.71)).r) * 0.4;
		float grain = 0.7 + 0.6 * texture(noise, p / 30.0).r;
		float at = abs(abs(p.y) - aside) / (rock * (0.6 + 0.9 * lump));
		float inside = 0.0;
		float mouth = 0.0;
		for (int i = 0; i < part_count; i++) {
			inside = max(inside, smoothstep(parts[i].x - 1.0, parts[i].x + 1.0, p.x) * smoothstep(parts[i].y + 1.0, parts[i].y - 1.0, p.x));
			// It is the hottest where it goes in and out
			for (int end = 0; end < 2; end++) {
				float there = parts[i][end];
				if (there > 1.0 && there < box.x - ROOM * 2.0 - 1.0) mouth = max(mouth, soft(length(vec2(p.x - there, p.y)), rock * 3.0 + aside, 1.6));
			}
		}
		inside *= step(p.x, reached);
		mouth *= step(p.x, reached + 4.0);
		float hot = clamp(heat * (0.55 + 0.75 * lump), 0.0, 1.0);
		vec3 ember = mix(vec3(0.42, 0.018, 0.004), mix(vec3(1.3, 0.16, 0.012), vec3(1.9, 0.85, 0.2), smoothstep(0.55, 1.0, hot)), smoothstep(0.0, 0.6, hot));
		seen = over(seen, vec3(1.3, 0.2, 0.03), 0.6 * heat * mouth);
		seen = over(seen, ember, clamp(heat * 1.7, 0.0, 1.0) * inside * clamp((0.35 + 1.1 * lump) * grain * exp(-pow(at, 1.6)), 0.0, 1.0));
	}
	if (plasma && level > 0.0) {
		// The gas flows down the tube, brighter in some places than in others
		float gas = texture(noise, vec2(p.x / 300.0 - age * 1.6, p.y / 90.0)).r;
		float tube = 1.0 - smoothstep(6.0 * wide, 11.0 * wide + pixel, far);
		seen = over(seen, mix(BLUE, vec3(0.12, 0.36, 1.35), gas), level * tube * (0.65 + 0.3 * gas));
		for (int i = 0; i < 2; i++) {
			float turn = p.x / 108.0 * TAU + age * TAU + float(i) * PI;
			// Across the strand and not straight to the side, or it would be thicker where it is steep
			float off = abs(p.y - sin(turn) * 13.5 * wide) / sqrt(1.0 + pow(cos(turn) * 13.5 * wide * TAU / 108.0, 2.0));
			float front = 0.55 + 0.45 * cos(turn);
			float inside = step(0.0, p.x) * step(p.x, reached);
			seen = over(seen, vec3(0.16, 0.6, 1.5), level * inside * front * (0.9 * exp(-off * off * 0.9) + 0.25 * exp(-off * off * 0.08)));
		}
		seen = over(seen, vec3(0.6, 0.85, 1.6), 0.9 * level * soft(far, 6.0 * wide, 1.0));
		float thread = max(pixel * 0.55, 1.5 * wide);
		seen = over(seen, vec3(1.6, 1.65, 1.8), level * clamp((thread - far) / pixel + 0.5, 0.0, 1.0));
	} else if (level > 0.0) {
		for (int i = 0; i < tank_count; i++) {
			float struck = length(vec2(p.x - tanks[i], p.y));
			if (tanks[i] > reached) continue;
			seen = over(seen, vec3(1.2, 0.08, 0.04), 0.45 * level * soft(struck, 28.0, 1.5));
			seen = over(seen, vec3(1.6, 1.3, 1.1), 0.7 * level * soft(struck, 9.0, 1.2));
		}
		// The core has a pale rim, and is never thinner than a pixel
		seen = over(seen, vec3(1.2, 0.5, 0.42), 0.9 * level * soft(far, 2.9 * max(wide, 0.3), 1.0));
		float thick = max(pixel * 0.55, 0.9 * wide);
		seen = over(seen, vec3(1.7, 1.5, 1.45), level * clamp((thick - far) / pixel + 0.5, 0.0, 1.0));
	}
	COLOR = seen;
}
