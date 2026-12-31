shader_type spatial;
render_mode unshaded, fog_disabled, shadows_disabled, cull_disabled, depth_draw_never;
// A drop of rain or a flake of snow in the room of the field with depth (drops.gd). Each has a place in the picture and a
// depth. It goes round in the picture, and faster the nearer it is, so as many are seen everywhere at every time.

uniform bool snows = false;
// How much falls, from 0 to 1, and how far a drop in the plane of play has come, and to which side it goes
uniform float falls = 0.0;
uniform vec2 gone = vec2(0.0);
uniform vec2 way = vec2(0.0, 1.0);
uniform float flash = 0.0;
// The corner and the size of what the window shows, the eye, and how high the field is, in pixels of the field
uniform vec4 shown = vec4(0.0, 0.0, 1280.0, 720.0);
uniform vec3 eye = vec3(640.0, 40.0, 1500.0);
uniform float high = 720.0;
uniform vec3 tint : source_color = vec3(1.0);
// Those of the flat field: where each is, how far it reaches and how strong it is
const int LIGHTS = 8;
uniform vec4 lights[LIGHTS];
uniform vec3 light_colors[LIGHTS];
uniform int light_count = 0;

const float PIXEL = 0.01;
const float EDGE = 40.0;

varying flat vec4 paint;

void vertex() {
	vec4 own = INSTANCE_CUSTOM;
	float z = own.z;
	// How large something there is seen, against the plane of play
	float near = eye.z / (eye.z - z);
	vec2 box = shown.zw + 2.0 * EDGE;
	vec2 seen = own.xy * box + gone * near * (0.85 + 0.3 * own.w);
	if (snows) seen.x += sin(TIME * (0.8 + own.x) + own.y * 20.0) * 5.0 * near;
	seen = mod(seen, box) + shown.xy - EDGE;
	vec2 at = eye.xy + (seen - eye.xy) / near;

	// Not thinner than a pixel of the picture, but fainter
	float least = 0.6 * shown.w / VIEWPORT_SIZE.y / near;
	float half_wide = snows ? 1.5 + 1.1 * own.w : 0.6;
	float strength = min(1.0, half_wide / least);
	half_wide = max(half_wide, least);
	vec2 corner = snows ? VERTEX.xy * half_wide
		: vec2(-way.y, way.x) * VERTEX.x * half_wide + way * VERTEX.y * (8.0 + 5.0 * own.w);
	at += corner;

	vec3 color = snows ? tint * 1.2 : tint;
	for (int i = 0; i < light_count; i++) {
		float left = 1.0 - clamp(length(vec3(at - lights[i].xy, z)) / max(1.0, lights[i].z), 0.0, 1.0);
		color += light_colors[i] * lights[i].w * left * left * (snows ? 0.8 : 0.5);
	}
	// More of them fall when it falls heavily. The furthest are lost in the air
	float there = smoothstep(own.w - 0.1, own.w + 0.1, falls * 1.2 - 0.1);
	float clear = snows ? 0.9 : 0.37;
	paint = vec4(color * (1.0 + flash * 2.0), clear * strength * there * mix(1.0, 0.5, smoothstep(0.0, 800.0, -z)));
	VERTEX = vec3(at.x, high - at.y, z) * PIXEL;
}

void fragment() {
	// Smoothed edges ask for a little more than the mesh. A drop is brightest at its lower end, the upper one of the mesh
	vec2 p = clamp(UV * 2.0 - 1.0, -1.0, 1.0);
	float inside = snows ? (1.0 - smoothstep(0.25, 1.0, length(p))) : (1.0 - p.x * p.x) * (1.0 - smoothstep(-0.7, 1.0, p.y)) * smoothstep(-1.0, -0.8, p.y);
	ALBEDO = paint.rgb;
	ALPHA = paint.a * inside;
}
