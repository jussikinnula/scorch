shader_type canvas_item;
render_mode blend_premul_alpha;
// An explosion as a volume: a ball of burning gas that is marched through from the front to the back. It burns out from
// the outside in, turns to smoke and rises. The square it is drawn on is REACH times as large as the explosion.

uniform sampler3D volume : filter_linear, repeat_enable;
uniform float age = 0.0;
// How long it is from the flash to the last smoke, in seconds
uniform float life = 4.0;
uniform float seed = 0.0;
uniform vec3 sky_light : source_color = vec3(0.5, 0.35, 0.4);
uniform vec3 sun_color : source_color = vec3(1.0, 0.5, 0.25);
uniform float sun_side = 1.0;
// How the gas glows: its colour, and how fast each part of it fades as it cools. Dust does not glow.
uniform vec3 glow = vec3(4.6, 1.35, 0.26);
uniform vec3 cooling = vec3(1.7, 2.7, 4.2);
uniform float dust = 0.0;
uniform vec3 dust_color : source_color = vec3(0.5, 0.4, 0.3);

const float REACH = 2.2;
const int STEPS = 44;

float turbulence(vec3 p) {
	return texture(volume, p).r * 0.58 + texture(volume, p * 2.3 + 0.4).r * 0.28 + texture(volume, p * 5.1 + 0.1).r * 0.14;
}

// The colour of gas by how hot it is: fire goes from dark red to more than white
vec3 burning(float heat) {
	return glow * pow(vec3(max(heat, 0.0)), cooling);
}

void fragment() {
	vec2 p = (UV * 2.0 - 1.0) * REACH;
	float t = age / life;
	float grown = 1.0 - exp(-age * 9.0 / max(1.0, life * 0.5));
	float ball = grown * (0.96 + 0.25 * t);
	// The smoke rises, and spreads as it does
	// Nothing is cut off where the square ends
	float inside = smoothstep(REACH, REACH * 0.8, max(abs(p.x), abs(p.y)));
	p.y += t * t * 0.85;
	p /= 1.0 + t * 0.35;
	float jitter = fract(52.9829189 * fract(dot(FRAGCOORD.xy, vec2(0.06711056, 0.00583715))));
	vec3 color = vec3(0.0);
	float left = 1.0;
	float across = 2.6 / float(STEPS);
	for (int i = 0; i < STEPS; i++) {
		vec3 q = vec3(p, -1.3 + (float(i) + jitter) * across);
		float r = length(q);
		if (r > 1.45) continue;
		// It rolls: the outside goes down while the middle goes up
		vec3 flow = q * 0.42 - vec3(0.0, -age * 0.09 * (1.2 - r), 0.0) + seed;
		float n = turbulence(flow / (0.35 + 0.65 * grown));
		float dense = smoothstep(0.0, 0.16, ball * (0.52 + 0.92 * n) - r);
		dense *= smoothstep(0.92, 0.3, t + (0.5 - n) * 1.5);
		dense *= inside;
		if (dense <= 0.001) continue;
		float heat = 1.02 + 0.7 * exp(-age * 7.0) - r / max(ball, 0.05) * 0.55 + (n - 0.5) * 4.2 - t * 2.7;
		// Bright where there is less smoke a step towards the light
		float ahead = turbulence((flow + vec3(sun_side * 0.05, -0.05, -0.05)) / (0.35 + 0.65 * grown));
		float lit = clamp((n - ahead) * 5.0 + 0.4 + 0.3 * dot(q, vec3(sun_side, -0.7, -0.4)), 0.0, 1.0);
		vec3 smoke = sky_light * 0.2 + sun_color * 0.3 * lit * lit;
		smoke = mix(smoke, dust_color * (0.25 + 0.9 * lit) * (sky_light + sun_color * 0.5), dust);
		float solid = 1.0 - exp(-dense * across * (17.0 - 9.0 * t));
		color += left * solid * (smoke + burning(heat) * (1.0 - dust));
		left *= 1.0 - solid;
		if (left < 0.02) break;
	}
	COLOR = vec4(color, 1.0 - left);
}
