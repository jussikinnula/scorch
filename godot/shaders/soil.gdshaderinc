// What lies on the dirt, as soil.gd tells of each column: how much snow had fallen when it was dug last, when mud came on
// it, how high the ground was before the mud, and how high it was when the round began.

uniform sampler2D ground_told : filter_nearest;
uniform float soil_time = 0.0;
// When Liquid Dirt last poured out
uniform float poured = -1e6;
uniform float fallen = 0.0;
uniform float wet = 0.0;
uniform vec3 turf : source_color = vec3(0.0);
uniform float turfed = 0.0;

// The mud of the web game (MUD_WET and MUD_DRY in mud.ts), and new snow in every sky: the light falls on it here
const vec3 MUD_WET = vec3(0.30, 0.19, 0.12);
const float MUD_DRY = 4.0;
const float MUD_FLOWING = 0.2;
const vec3 NEW_SNOW = vec3(0.6, 0.65, 0.74);

vec4 soil_at(float x) {
	return texelFetch(ground_told, ivec2(clamp(int(floor(x)), 0, textureSize(ground_told, 0).x - 1), 0), 0);
}

// How much new snow lies in a column, from 0 to 1: it begins in patches, which grow together
float snow_in(vec4 told, float patchy) {
	return clamp(clamp(fallen - told.r, 0.0, 1.0) * 1.6 - patchy * 0.6, 0.0, 1.0);
}

float mud_in(vec4 told) {
	return 1.0 - smoothstep(0.0, 1.0, (soil_time - told.g - MUD_FLOWING) / MUD_DRY);
}
