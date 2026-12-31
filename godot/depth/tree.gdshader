shader_type spatial;
render_mode cull_disabled;
// The wood or the leaves of a tree (plants.gd). The leaves are torn at their edges, and burn away; the wood is charred.

uniform sampler2D noise : filter_linear_mipmap, repeat_enable;
uniform bool leaves = false;
uniform bool glows = false;
uniform float burnt = 0.0;
// What of it is left, by the height
uniform vec2 part = vec2(-1.0, 1.0);
uniform float own = 0.0;
// How much light the smoke over it leaves to it, and how clear it is
uniform float left = 1.0;
uniform float fades = 1.0;

varying vec3 at;
// Of many that are drawn at once each has its own (growth.gd)
varying flat float own_burnt;

void vertex() {
	at = VERTEX;
	own_burnt = max(burnt, INSTANCE_CUSTOM.x);
}

void fragment() {
	if (at.y < part.x || at.y > part.y) discard;
	vec3 out_way = FRONT_FACING ? NORMAL : -NORMAL;
	float grain = texture(noise, vec2(at.x + at.z * 0.7, at.y + at.z * 0.4) * 9.0 + own).r;
	float fine = texture(noise, vec2(at.x - at.z * 0.6, at.y) * 27.0 + own * 1.7).r;
	if (fine > fades * 1.4) discard;
	vec3 color = COLOR.rgb * (0.62 + 0.76 * fine);
	vec3 shines = vec3(0.0);
	if (leaves) {
		float edge = abs(dot(NORMAL, VIEW));
		if (!glows && fine > 0.36 + edge * 1.1) discard;
		if (own_burnt > 0.0) {
			float gone = grain * 0.7 + fine * 0.5 - own_burnt * 1.25;
			if (gone < 0.0) discard;
			color *= mix(1.0, 0.12, smoothstep(0.35, 0.0, gone));
			shines += vec3(3.0, 0.6, 0.06) * smoothstep(0.1, 0.0, gone) * (own_burnt < 1.0 ? 1.0 : 0.0);
		}
		// Not as bright as the drawings of the web game, beside grass in the light
		if (!glows) color = mix(vec3(dot(color, vec3(0.3, 0.6, 0.1))), color, 0.72) * 0.85;
		BACKLIGHT = color * 0.55;
		shines += color * (glows ? 0.28 : 0.06);
	} else {
		color = mix(color, vec3(0.018, 0.015, 0.013) * (0.6 + fine), own_burnt);
		shines += color * 0.05;
		// The pale wood where it broke
		if (part.y < 1.0 && at.y > part.y - 0.006) color = mix(vec3(0.62, 0.5, 0.3), color, own_burnt);
	}
	NORMAL = out_way;
	ALBEDO = color * left;
	EMISSION = shines * left;
	ROUGHNESS = 0.95;
	SPECULAR = 0.1;
}
