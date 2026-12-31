// The aurora of some rounds under the stars, as client/components/aurora.ts makes it: bands of light that wave slowly and
// pulse. land.gd tells which round has one, and of which bands.

uniform int aurora_bands = 0;
uniform sampler2D aurora_strips : filter_linear, repeat_disable;
// Of each band: how bright it is, where its base is, how much that waves and how tall it is; and how much of the width it
// spans, how strong its rays are and where its middle is
uniform vec4 aurora_shapes[3];
uniform vec4 aurora_more[3];
uniform vec4 aurora_phases[6];
uniform vec2 aurora_pulse = vec2(0.6, 0.16);
uniform vec3 aurora_haze : source_color = vec3(0.0);
uniform int aurora_seed = 0;
uniform float aurora_from = 0.0;

const float AURORA_DEPTH = 0.6;

float aurora_hash(int a, int b) {
	uint h = (uint(a) * 0x27d4eb2du) ^ (uint(b) * 0x165667b1u);
	h = (h ^ (h >> 15u)) * 0x85ebca6bu;
	h ^= h >> 13u;
	h *= 0xc2b2ae35u;
	return float(h ^ (h >> 16u)) / 4294967296.0;
}

float aurora_noise(float x, int seed) {
	int i = int(floor(x));
	return mix(aurora_hash(i, seed), aurora_hash(i + 1, seed), smoothstep(0.0, 1.0, fract(x)));
}

// Added to a sky, at a place of it in parts of the field
vec3 aurora_at(vec2 p) {
	if (aurora_bands == 0) return vec3(0.0);
	float t = TIME + aurora_from;
	// It glows a little over the whole sky, down to the land: only the bands fade out over it
	vec3 haze = aurora_haze * mix(0.03, 0.16, clamp(p.y, 0.0, 1.0));
	vec3 seen = vec3(0.0);
	float y = p.y / AURORA_DEPTH;
	if (y > 1.0) return haze;
	float x = p.x;
	for (int i = 0; i < aurora_bands; i++) {
		vec4 shape = aurora_shapes[i];
		vec4 more = aurora_more[i];
		vec4 a = aurora_phases[i * 2];
		vec4 b = aurora_phases[i * 2 + 1];
		float base = shape.y + shape.z * (0.6 * sin(TAU * (1.1 * x + 0.012 * t) + a.x) + 0.3 * sin(TAU * (2.7 * x - 0.02 * t) + a.y) + 0.1 * sin(TAU * (6.3 * x + 0.05 * t) + a.z));
		float up = (base - y) / shape.w;
		if (up > 1.0 || up < -0.27) continue;
		float from = abs(x - more.z - 0.06 * sin(t / 25.0 + b.x));
		float along = more.x >= 1.0 ? 1.0 : 1.0 - smoothstep(more.x * 0.3, more.x * 0.5, from);
		if (along <= 0.0) continue;
		int seed = aurora_seed + i;
		float rays = 1.0 - more.y + more.y * (0.6 * aurora_noise(x * 30.0 + t * 0.08, seed) + 0.4 * aurora_noise(x * 90.0 - t * 0.2, seed + 9));
		float wave = pow(0.5 + 0.5 * sin(TAU * (2.2 * x - aurora_pulse.y * t) + a.w), 2.0);
		float flare = smoothstep(0.55, 0.9, aurora_noise(x * 4.0 + t * aurora_pulse.y * 0.8, seed + 17));
		float pulse = 1.0 - aurora_pulse.x + aurora_pulse.x * min(1.0, wave + 0.6 * flare);
		float light = shape.x * along * rays * pulse * (0.75 + 0.25 * sin(t * 0.45 + b.y));
		// Brightest at its base, up into the dark and softly out under it
		float fades = up < 0.0 ? pow(1.0 - smoothstep(0.0, 1.0, -up / 0.27), 1.5) : pow(1.0 - up, 1.4);
		vec2 strip = vec2((clamp(up, 0.0, 1.0) * 63.0 + 0.5) / 64.0, (float(i) + 0.5) / float(aurora_bands));
		seen += texture(aurora_strips, strip).rgb * light * fades * 0.8;
	}
	return haze + seen * (1.0 - smoothstep(0.75, 1.0, y));
}
