shader_type canvas_item;
// A weapon in flight: its colours, the way its surface faces and how it gleams are in three pictures above each other
// (shapes.mjs). The sun, the sky and the fires light it as it turns.

// The same picture twice: its colours are turned to linear ones, and what is not a colour is read as it is
uniform sampler2D colors : source_color, filter_linear_mipmap;
uniform sampler2D numbers : filter_linear_mipmap;
uniform vec4 lights[8];
uniform int light_count = 0;
uniform vec3 light_colors[8];
uniform vec2 sun = vec2(600.0, 520.0);
uniform vec3 sun_color : source_color = vec3(1.0);
uniform vec3 ambient : source_color = vec3(0.5);
uniform float field_scale = 1.0;

varying vec2 at;
varying float seen;

void vertex() {
	at = (MODEL_MATRIX * vec4(VERTEX, 0.0, 1.0)).xy / field_scale;
	seen = COLOR.a;
}

void fragment() {
	vec4 paint = texture(colors, UV);
	vec4 faces = texture(numbers, UV + vec2(0.0, 1.0 / 3.0));
	float shines = texture(numbers, UV + vec2(0.0, 2.0 / 3.0)).r;
	// How the picture is turned on the screen is how its places change from a pixel to the next
	vec2 along = normalize(vec2(dFdx(UV.x), dFdy(UV.x)) + vec2(1e-9, 0.0));
	vec2 n = faces.rg * 2.0 - 1.0;
	vec3 normal = vec3(along * n.x + vec2(-along.y, along.x) * n.y, 0.0);
	normal.z = sqrt(max(0.02, 1.0 - dot(normal.xy, normal.xy)));
	float gleam = faces.b * 1.5;

	vec3 surface = paint.rgb;
	// From above as in the web game, a little from the side of the sun
	vec3 to_sun = normalize(vec3(clamp((sun.x - at.x) / 500.0, -0.6, 0.6), -0.8, 0.55));
	float toward = max(0.0, dot(normal, to_sun));
	vec3 key = mix(vec3(1.0), sun_color, 0.45);
	vec3 lit = key * (toward * 1.9) + mix(vec3(0.7), ambient, 0.4) * (0.7 + 0.5 * max(0.0, -normal.y));
	vec3 color = surface * lit;
	float mirror = max(0.0, 2.0 * toward * normal.z - to_sun.z);
	color += key * gleam * (1.5 * pow(mirror, 14.0) + 0.1 * pow(toward, 6.0));
	for (int i = 0; i < light_count; i++) {
		vec2 way = lights[i].xy - at;
		float far = length(way);
		// The nearest light may be the shot itself
		if (far > lights[i].z || far < 24.0) continue;
		vec3 to_light = normalize(vec3(way, 50.0));
		color += (surface + gleam * 0.06) * light_colors[i] * lights[i].w * pow(1.0 - far / lights[i].z, 2.0) * (0.2 + max(0.0, dot(normal, to_light)));
	}
	color = max(color, surface * shines * 1.6);
	// A soft dark edge, so that it is seen over every sky
	float around = 0.0;
	vec2 step_x = vec2(dFdx(UV.x), dFdx(UV.y));
	vec2 step_y = vec2(dFdy(UV.x), dFdy(UV.y));
	for (int i = 0; i < 8; i++) {
		float turn = float(i) * 0.785398;
		around = max(around, texture(numbers, UV + (step_x * cos(turn) + step_y * sin(turn)) * 0.9).a);
	}
	float under = around * 0.5 * (1.0 - paint.a);
	float whole = paint.a + under;
	COLOR = vec4(color * paint.a / max(whole, 0.001), whole * seen);
}
