shader_type canvas_item;
render_mode blend_premul_alpha;
// An explosion: a ball of round billows on billows, as that of the web game (client/components/fireFilm.ts) and from the
// same block of noise. The fire shows where the billows meet, their tops soot over, and in the end it comes apart into
// smoke. Here it is a solid in space: the eye goes in until it meets the surface, and the light falls on that. The
// square it is drawn on is REACH times as large as the explosion.

uniform sampler3D volume : filter_linear, repeat_enable;
uniform float age = 0.0;
// How long it is from the flash to the last smoke, in seconds
uniform float life = 4.0;
uniform float seed = 0.0;
uniform vec3 sky_light : source_color = vec3(0.5, 0.35, 0.4);
uniform vec3 sun_color : source_color = vec3(1.0, 0.5, 0.25);
uniform float sun_side = 1.0;
// The way to burn, as the web game has them: a nuke is finer, burns longer and soots over later
uniform float hot = 0.8;
uniform float soot = 0.3;
uniform float soot_end = 0.84;
uniform float fine = 1.0;
uniform float parts = 0.68;
uniform float darkness = 0.5;
// The hue of the smoke and of what glows behind it, and how much of the fire itself has it
uniform vec3 hue : source_color = vec3(1.0);
uniform float dyed = 0.0;
uniform float dyed_fire = 0.0;
uniform float dust = 0.0;
uniform vec3 dust_color : source_color = vec3(0.5, 0.4, 0.3);

const float REACH = 1.7;
const int STEPS = 44;

float rise(float value, float from, float to) {
	return smoothstep(from, to, value);
}

// How far a place is outside the surface, and how high on its billow it is: the large ones, and all of them
vec3 surface(vec3 q, float t, float ball) {
	vec3 flow = q * 0.62 + vec3(seed, seed * 0.37 + 0.10 * t, seed * 0.71 - 0.06 * t);
	float large = texture(volume, flow).r;
	float small = texture(volume, flow * 2.3 * (0.6 + 0.4 * fine) + 0.31).r;
	float high = (large - 0.66) * 0.62 + (small - 0.62) * 0.09;
	return vec3((length(q) - ball * (0.95 + high)) * 0.6, large, small);
}

// The colours of fire by how hot it is: those of the web game, and more than white where it is the hottest
vec3 burning(float heat) {
	heat = clamp(heat, 0.0, 1.25);
	vec3 color = mix(vec3(0.003, 0.001, 0.001), vec3(0.22, 0.011, 0.002), rise(heat, 0.0, 0.30));
	color = mix(color, vec3(0.84, 0.13, 0.006), rise(heat, 0.22, 0.58));
	color = mix(color, vec3(1.25, 0.52, 0.07), rise(heat, 0.50, 0.82));
	return mix(color, vec3(2.7, 1.75, 0.62), rise(heat, 0.76, 1.2));
}

vec3 tinted(vec3 fire, float much) {
	float level = dot(fire, vec3(0.3, 0.59, 0.11));
	return mix(fire, hue * level / max(dot(hue, vec3(0.3, 0.59, 0.11)), 0.12), much);
}

void fragment() {
	vec2 p = (UV * 2.0 - 1.0) * REACH;
	float t = clamp(age / life, 0.0, 1.0);
	float ball = 1.0 - exp(-age * 9.0 / max(1.0, life * 0.5));
	float part = rise(t, parts, 1.0);
	// What is left rises and spreads as it comes apart
	p.y += part * 0.22;
	p /= 1.0 + part * 0.14;
	ball *= 0.985 + 0.05 * t;

	float reach = ball * 1.22;
	float across = reach * reach - dot(p, p);
	vec4 seen = vec4(0.0);
	if (across > 0.0 && t < 1.0) {
		float z = -sqrt(across);
		float closest = 1.0;
		vec3 at = vec3(0.0);
		bool met = false;
		for (int i = 0; i < STEPS; i++) {
			at = vec3(p, z);
			float far = surface(at, t, ball).x;
			closest = min(closest, far);
			if (far < 0.004) {
				met = true;
				break;
			}
			z += max(far, 0.006);
			if (z > 0.35) break;
		}
		// The edge is a pixel soft at first, and as smoke is later
		float soft = 0.012 + 0.09 * t * t;
		float alpha = met ? 1.0 : 1.0 - smoothstep(0.0, soft, closest);
		if (alpha > 0.0) {
			vec3 told = surface(at, t, ball);
			vec2 e = vec2(0.022, -0.022);
			vec3 normal = normalize(e.xyy * surface(at + e.xyy, t, ball).x + e.yyx * surface(at + e.yyx, t, ball).x
				+ e.yxy * surface(at + e.yxy, t, ball).x + e.xxx * surface(at + e.xxx, t, ball).x + vec3(0.0, 0.0, -1e-5));
			vec3 flow = at * 0.62 * fine + vec3(seed, seed * 0.37 + 0.10 * t, seed * 0.71 - 0.06 * t);
			float grain = texture(volume, flow * 4.1 + 0.17).r;
			float rough = told.y * 0.66 + told.z * 0.22 + grain * 0.12;
			// Whole billows burn hotter and soot over later than others
			float uneven = texture(volume, at * 0.23 + seed * 1.7).r - 0.62;
			float thick = clamp(-at.z / max(ball, 0.05), 0.0, 1.0);
			float heat = hot - 0.42 * pow(t, 0.8) + uneven * 0.9 + (0.62 - rough) * 1.8 + (thick - 0.6) * 0.3 + 0.45 * exp(-age * 8.0);
			float sooty = mix(soot, soot_end, t * t * (3.0 - 2.0 * t)) + 0.5 * part - 0.35 * exp(-age * 6.0);
			float covered = rise((rough - 0.52) * 1.9 - uneven * 1.0 + sooty + (0.6 - thick) * 0.2, 0.3, 0.68);

			// Lit from above and from the side of the sun, dark where the billows meet
			float hollow = smoothstep(0.32, 0.72, rough);
			float above = max(0.0, dot(normal, normalize(vec3(sun_side * 0.45, -0.85, -0.45))));
			vec3 light = (sky_light * 0.75 + 0.12) * (0.45 + 0.55 * max(0.0, -normal.y)) + (sun_color * 0.7 + 0.3) * above * 1.15;
			light *= 0.25 + 0.75 * hollow;
			vec3 own = mix(vec3(0.20, 0.165, 0.15) * mix(darkness, 1.0, t * t), hue * 0.42, dyed * 0.94);
			vec3 smoke = own * light;
			float glows = 0.75 * (1.0 - rise(t, 0.7, 1.0));
			vec3 fire = tinted(burning(heat), dyed_fire);
			vec3 behind = tinted(burning(heat * 0.68), max(dyed * 0.9, dyed_fire)) * clamp(heat - 0.12, 0.0, 1.0) * glows;
			vec3 color = mix(fire * (0.75 + 0.25 * light.g), smoke + behind, covered);
			color = mix(color, dust_color * light * (0.75 + 0.5 * rough), dust);

			// It comes apart from its thin places and its edge
			float going = max(part, dust * rise(t, 0.35, 1.0));
			float left = going <= 0.0 ? 1.0 : rise(rough * 0.8 + thick * 0.35, going * 1.12 - 0.35, going * 1.12 + 0.06);
			alpha *= left * (1.0 - going * 0.35);
			seen = vec4(color * alpha, alpha);
		}
	}
	// Hot air around it, for a moment
	float haze = exp(-max(0.0, length(p) - ball) * 7.0) * exp(-t * 6.0) * (1.0 - dust) * smoothstep(REACH, 1.0, length(p));
	seen.rgb += tinted(vec3(0.55, 0.14, 0.03), max(dyed, dyed_fire)) * haze * (1.0 - seen.a);
	COLOR = seen;
}
