shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, depth_test_disabled, cull_disabled;
// The fire of the flat field (shaders/fireball.gdshader) as a ball that is in the field, and cut by the dirt it is in.
// A ball that is seen from the side of the eye is drawn out long. This one is seen straight ahead wherever it is, so that it
// covers in the plane of play what the explosion does. The numbers of how it burns are the same, and are copied from there by blast.gd.

uniform sampler2D deep : hint_depth_texture, filter_nearest;
uniform sampler3D volume : filter_linear, repeat_enable;
// Where the middle of the ball is and how large the explosion is, in the world
uniform vec3 middle = vec3(0.0);
uniform float radius = 1.5;
uniform float age = 0.0;
uniform float life = 4.0;
uniform float seed = 0.0;
uniform vec3 sky_light : source_color = vec3(0.5, 0.35, 0.4);
uniform vec3 sun_color : source_color = vec3(1.0, 0.5, 0.25);
uniform float sun_side = 1.0;
uniform float hot = 0.8;
uniform float soot = 0.3;
uniform float soot_end = 0.84;
uniform float fine = 1.0;
uniform float parts = 0.68;
uniform float darkness = 0.5;
uniform vec3 hue : source_color = vec3(1.0);
uniform float dyed = 0.0;
uniform float dyed_fire = 0.0;
uniform float dust = 0.0;
uniform vec3 dust_color : source_color = vec3(0.5, 0.4, 0.3);

const float REACH = 1.7;
const int STEPS = 44;

varying vec3 world;

void vertex() {
	world = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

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

// A place in the ball: y goes down, and z away from the viewer
vec3 inside(vec3 at) {
	return (at - middle) / radius * vec3(1.0, -1.0, -1.0);
}

void fragment() {
	float t = clamp(age / life, 0.0, 1.0);
	float ball = 1.0 - exp(-age * 9.0 / max(1.0, life * 0.5));
	float part = rise(t, parts, 1.0);
	float wider = 1.0 + part * 0.14;
	vec3 lifted = vec3(0.0, part * 0.22, 0.0);
	ball *= 0.985 + 0.05 * t;

	vec3 from = (vec3(inside(world).xy, 0.0) + lifted) / wider;
	const vec3 way = vec3(0.0, 0.0, 1.0);
	// Where the eye is stopped by what is solid
	vec4 behind = INV_PROJECTION_MATRIX * vec4(SCREEN_UV * 2.0 - 1.0, texture(deep, SCREEN_UV).r, 1.0);
	vec3 solid = (INV_VIEW_MATRIX * vec4(behind.xyz / behind.w, 1.0)).xyz;
	// but not by the land in front of the plane of play: the fire is told to be in that plane, and has to be seen
	float stops = max(inside(solid).z, 0.0) / wider + 0.05;

	float reach = ball * 1.22;
	float across = reach * reach - dot(from, from);
	vec4 seen = vec4(0.0);
	if (across > 0.0 && t < 1.0) {
		float s = -sqrt(across);
		float last = min(stops, 0.35);
		float closest = 1.0;
		vec3 at = vec3(0.0);
		bool met = false;
		for (int i = 0; i < STEPS; i++) {
			if (s > last) break;
			at = from + way * s;
			float far = surface(at, t, ball).x;
			closest = min(closest, far);
			if (far < 0.004) {
				met = true;
				break;
			}
			s += max(far, 0.006);
		}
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
			float uneven = texture(volume, at * 0.23 + seed * 1.7).r - 0.62;
			float thick = clamp(-at.z / max(ball, 0.05), 0.0, 1.0);
			float heat = hot - 0.42 * pow(t, 0.8) + uneven * 0.9 + (0.62 - rough) * 1.8 + (thick - 0.6) * 0.3 + 0.45 * exp(-age * 8.0);
			float sooty = mix(soot, soot_end, t * t * (3.0 - 2.0 * t)) + 0.5 * part - 0.35 * exp(-age * 6.0);
			float covered = rise((rough - 0.52) * 1.9 - uneven * 1.0 + sooty + (0.6 - thick) * 0.2, 0.3, 0.68);

			float hollow = smoothstep(0.32, 0.72, rough);
			float above = max(0.0, dot(normal, normalize(vec3(sun_side * 0.45, -0.85, -0.45))));
			// The low sun behind it shines through its edge
			float edge = pow(1.0 - abs(dot(normal, way)), 3.0) * max(0.0, normal.x * sun_side * 0.7 + 0.5);
			vec3 light = (sky_light * 0.75 + 0.12) * (0.45 + 0.55 * max(0.0, -normal.y)) + (sun_color * 0.7 + 0.3) * above * 1.15;
			light *= 0.25 + 0.75 * hollow;
			light += sun_color * edge * 1.6;
			vec3 own = mix(vec3(0.20, 0.165, 0.15) * mix(darkness, 1.0, t * t), hue * 0.42, dyed * 0.94);
			vec3 smoke = own * light;
			float glows = 0.75 * (1.0 - rise(t, 0.7, 1.0));
			vec3 fire = tinted(burning(heat), dyed_fire);
			vec3 under = tinted(burning(heat * 0.68), max(dyed * 0.9, dyed_fire)) * clamp(heat - 0.12, 0.0, 1.0) * glows;
			vec3 color = mix(fire * (0.75 + 0.25 * light.g), smoke + under, covered);
			color = mix(color, dust_color * light * (0.75 + 0.5 * rough), dust);

			float going = max(part, dust * rise(t, 0.35, 1.0));
			float left = going <= 0.0 ? 1.0 : rise(rough * 0.8 + thick * 0.35, going * 1.12 - 0.35, going * 1.12 + 0.06);
			alpha *= left * (1.0 - going * 0.35);
			// Soft where it goes into the dirt
			alpha *= smoothstep(0.0, 0.07, stops - s);
			seen = vec4(color * alpha, alpha);
		}
	}
	float past = length(from);
	float haze = exp(-max(0.0, past - ball) * 7.0) * exp(-t * 6.0) * (1.0 - dust) * smoothstep(REACH, 1.0, past);
	vec3 glow = tinted(vec3(0.55, 0.14, 0.03), max(dyed, dyed_fire)) * haze * (1.0 - seen.a);
	float cover = max(seen.a, min(0.5, haze) * (1.0 - seen.a));
	ALBEDO = (seen.rgb + glow) / max(cover, 1e-3);
	ALPHA = cover;
}
