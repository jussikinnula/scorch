// The sky of the flat field, on a pane far behind. Each place is told by where it is seen in the plane of play.
// Inputs: P (world), T (seconds), Sun (where, in pixels of the field), Top, Middle, Low, SunColor, Flash, Wind
struct Sky
{
	float hash(float2 p) { return frac(sin(dot(p, float2(127.1, 311.7))) * 43758.5453); }
	float noise(float2 x)
	{
		float2 i = floor(x), f = frac(x);
		f = f * f * (3.0 - 2.0 * f);
		return lerp(lerp(hash(i), hash(i + float2(1, 0)), f.x), lerp(hash(i + float2(0, 1)), hash(i + float2(1, 1)), f.x), f.y);
	}
	float fbm(float2 p)
	{
		float sum = 0.0, much = 0.5;
		for (int i = 0; i < 5; i++) { sum += noise(p) * much; p = p * 2.07 + 13.1; much *= 0.5; }
		return sum;
	}
	float ridge(float x, float seed)
	{
		return fbm(float2(x, seed)) + 0.18 * (1.0 - abs(noise(float2(x * 3.1, seed + 5.0)) * 2.0 - 1.0));
	}
} sky;

float larger = 1500.0 / (1500.0 + P.x / 10.0);
float2 at = float2(640.0, 40.0) + (float2(P.y / 10.0 + 640.0, 720.0 - P.z / 10.0) - float2(640.0, 40.0)) * larger;
float y = at.y / 720.0;
float3 color = lerp(Top, Middle, smoothstep(0.0, 0.5, y));
color = lerp(color, Low, smoothstep(0.35, 0.85, y));
float2 cell = floor(at / 9.0);
color += float3(0.8, 0.9, 1.2) * step(0.965, sky.hash(cell)) * smoothstep(1.2, 0.2, length(at - (cell + 0.5) * 9.0)) * 0.35 * smoothstep(0.5, 0.1, y);
float far = length((at - Sun.xy) * float2(1.0, 1.25));
color += SunColor * (0.55 * exp(-far / 210.0) + 0.9 * exp(-far / 60.0));
color = lerp(color, SunColor * 14.0, smoothstep(27.5, 24.5, length(at - Sun.xy)));

for (int i = 0; i < 2; i++)
{
	float near = i;
	float2 c = float2(at.x / (230.0 - 90.0 * near) - T * Wind * (0.0002 + 0.0002 * near) + near * 4.3, y * (11.0 + 9.0 * y) * (1.0 - 0.3 * near));
	float2 way = normalize(Sun.xy - at) * float2(0.1, 0.25);
	float thick = sky.fbm(c), nearer = sky.fbm(c + way);
	float cover = smoothstep(0.50, 0.68, thick) * smoothstep(0.0, 0.2, y) * smoothstep(0.80 - near * 0.3, 0.5 - near * 0.3, y);
	float edge = saturate((thick - nearer) * 5.0 + 0.35);
	float3 cloud = lerp(Middle * 0.45 + Top * 0.25, SunColor * 1.25 + Low * 0.3, edge * (0.35 + 0.65 * exp(-far / 520.0)));
	color = lerp(color, cloud, cover * 0.85);
}
// Ranges of hills that go down into the haze
for (int k = 0; k < 4; k++)
{
	float n = k / 3.0;
	float top = 720.0 * lerp(0.80, 1.0, n) - (sky.ridge(at.x / lerp(150.0, 330.0, n) + k * 9.7, k * 3.3) - 0.35) * lerp(190.0, 260.0, n);
	float3 haze = Low * 0.62 + Middle * 0.12 + SunColor * 0.5 * exp(-far / 240.0);
	color = lerp(color, lerp(haze * 0.85, Top * 0.5 + Low * 0.10, 0.12 + 0.55 * n), smoothstep(-0.8, 0.8, at.y - top));
}
// The film of the engine takes colour away, so there is more of it here
color = max(0.0, lerp(dot(color, float3(0.3, 0.59, 0.11)), color, 1.35)) * lerp(0.42, 0.95, smoothstep(0.1, 0.8, y));
return color + float3(1.0, 0.5, 0.2) * Flash * 0.2;
