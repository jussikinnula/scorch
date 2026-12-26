shader_type canvas_item;
render_mode blend_premul_alpha;
// The cloud of a Plasma Blast: a glowing gas of violet and pink that streams out of the tank in wisps and veils, with a
// faint rim where it stops hurting. The gas is that of the web game (client/components/plasmaCloud.ts).

uniform sampler3D volume : filter_linear, repeat_enable;
// How large it is now, of the square, how far it is in its time, and its age in seconds
uniform float ball = 0.1;
uniform float t = 0.0;
uniform float age = 0.0;
uniform float seed = 0.0;
// How far the light at the tank reaches, of the cloud
uniform float heart_size = 0.2;

const float OUTSIDE = 1.12;

vec4 gas(float v) {
	vec4 color = mix(vec4(0.06, 0.004, 0.19, 0.0), vec4(0.21, 0.016, 0.55, 0.34), smoothstep(0.0, 0.2, v));
	color = mix(color, vec4(0.62, 0.051, 0.73, 0.62), smoothstep(0.2, 0.45, v));
	color = mix(color, vec4(1.0, 0.24, 0.85, 0.8), smoothstep(0.45, 0.7, v));
	return mix(color, vec4(1.5, 1.0, 1.45, 0.94), smoothstep(0.7, 1.15, v));
}

void fragment() {
	vec2 p = (UV * 2.0 - 1.0) * OUTSIDE / max(ball, 0.02);
	float r = length(p);
	vec4 seen = vec4(0.0);
	if (r < OUTSIDE) {
		vec2 way = p / max(r, 0.001);
		// It streams outwards: the noise is taken by the way from the middle, and moves out with the time
		float out_ = sqrt(r) * 0.75 - age * 0.22;
		float bend = texture(volume, vec3(way * 0.2, out_ * 0.7 + seed)).r - 0.62;
		vec3 at = vec3(way * 0.42 + bend * 0.25, out_ + seed);
		float cloud = clamp((0.62 - (texture(volume, at).r * 0.65 + texture(volume, at * 2.3 + 0.4).r * 0.35)) * 2.2 + 0.62, 0.0, 1.0);
		float apart = smoothstep(0.72, 1.0, t);
		float far = r + (0.5 - cloud) * 2.0 * (OUTSIDE - 1.0);
		float chord = sqrt(max(0.0, 1.0 - far * far));
		float veils = chord * max(0.0, 0.15 + 1.5 * (cloud - 0.3));
		float edge = (far - 0.94) / 0.06;
		float rim = 0.5 * cloud * exp(-edge * edge);
		float dense = max(0.0, veils * 0.85 + rim - apart * (0.15 + 0.7 * r)) * (1.0 - apart);
		dense += 0.12 * chord * (1.0 - apart) + 0.35 * exp(-r * r / 0.06) * (1.0 - apart);
		float level = smoothstep(0.03, 0.14, t) * (1.0 - pow(apart, 1.5));
		vec4 color = gas(dense * level);
		// Clearer over the tank, so that it is seen in the middle
		float clear = 0.3 + 0.7 * smoothstep(0.06, 0.16, r * ball);
		seen = vec4(color.rgb * color.a, color.a * 0.85) * clear;
	}
	// The light gathers at the tank before the cloud is out, and stays a little less
	float from = length((UV * 2.0 - 1.0) * OUTSIDE) / heart_size;
	float gathers = smoothstep(0.0, 0.08, t) * (0.35 + 0.55 * (1.0 - smoothstep(0.08, 0.3, t))) * (1.0 - smoothstep(0.72, 1.0, t));
	seen.rgb += vec3(1.3, 0.5, 1.2) * gathers * exp(-from * from * 3.0) * smoothstep(1.6, 0.8, from);
	COLOR = seen;
}
