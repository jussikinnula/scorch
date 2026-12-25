// Dirt in layers, worn like sandstone. All is worked out from the place, so land that is dug or falls needs no
// textures or coordinates of its own. Inputs: P and N (world), Light and Dark (colours), Blast0 to Blast2 (where in
// pixels of the field, and the radius), Heats (how much each still glows).
struct Dirt
{
	float hash(float3 p)
	{
		p = frac(p * 0.3183099 + 0.1);
		p *= 17.0;
		return frac(p.x * p.y * p.z * (p.x + p.y + p.z));
	}
	float noise(float3 x)
	{
		float3 i = floor(x), f = frac(x);
		f = f * f * (3.0 - 2.0 * f);
		return lerp(lerp(lerp(hash(i), hash(i + float3(1, 0, 0)), f.x), lerp(hash(i + float3(0, 1, 0)), hash(i + float3(1, 1, 0)), f.x), f.y),
			lerp(lerp(hash(i + float3(0, 0, 1)), hash(i + float3(1, 0, 1)), f.x), lerp(hash(i + float3(0, 1, 1)), hash(i + float3(1, 1, 1)), f.x), f.y), f.z);
	}
	float layers(float3 p)
	{
		return p.y * 0.052 + (noise(p * float3(0.0085, 0.012, 0.0085)) - 0.5) * 3.6 + (noise(p * float3(0.03, 0.04, 0.03)) - 0.5) * 0.9;
	}
	float height(float3 p)
	{
		float l = layers(p);
		float ledge = frac(l);
		ledge = smoothstep(0.0, 0.62, ledge) * (1.0 - smoothstep(0.8, 1.0, ledge));
		float broken = noise(p * float3(0.055, 0.12, 0.055) + floor(l) * 7.3);
		// Some layers stand out, others are nearly worn away, and cracks go across them
		float strong = smoothstep(0.25, 0.8, noise(float3(p.x * 0.006, floor(l) * 2.3, p.z * 0.02)));
		float cracks = 1.0 - smoothstep(0.0, 0.10, abs(noise(p * float3(0.045, 0.02, 0.045) + floor(l) * 3.1) - 0.5));
		return ledge * lerp(0.12, 0.95, strong) * (0.6 + 0.6 * broken) - cracks * 0.28 * strong
			+ noise(p * 0.085) * 0.42 + noise(p * 0.21) * 0.26 + noise(p * 0.55) * 0.13;
	}
} dirt;

float3 p = float3(P.y / 10.0 + 640.0, 720.0 - P.z / 10.0, P.x / 10.0) + 2000.0;
float3 n = normalize(N);
float h = dirt.height(p);
float2 e = float2(0.7, 0.0);
float3 slope = (float3(dirt.height(p + e.xyy), dirt.height(p + e.yxy), dirt.height(p + e.yyx)) - h) / e.x;
float3 g = float3(slope.z, slope.x, -slope.y);
g -= n * dot(g, n);
Normal = normalize(n - g * 4.2);

float l = dirt.layers(p);
float band = dirt.noise(float3(floor(l) * 3.7, 1.0, 1.0));
float3 color = lerp(Dark, Light, saturate(h * 0.8 - 0.05)) * (0.72 + 0.5 * band);
color *= 0.85 + 0.3 * dirt.noise(p * 0.9);

// What has been dug is darker, black at the edge of the crater, and glows there for a while
// In front of the plane of play an explosion digs through to the eye
float3 at = p - 2000.0;
bool cut = at.z < -59.0;
at.z = max(at.z, 0.0);
float4 blasts[3] = { Blast0, Blast1, Blast2 };
float3 heats = Heats;
Emissive = 0.0;
float burnt = 0.0;
for (int i = 0; i < 3; i++)
{
	if (blasts[i].w <= 0.0) continue;
	float far = length(at - blasts[i].xyz) - blasts[i].w;
	float ragged = (h - 0.5) * 16.0;
	float inside = smoothstep(22.0, -2.0, far + ragged) * (!cut ? 1.0 : 0.85 * smoothstep(20.0, 0.0, abs(far) + ragged));
	burnt = max(burnt, inside);
	float ember = smoothstep(13.0, 0.0, abs(far) + ragged * 0.9) * smoothstep(0.72, 1.05, 1.0 - h + dirt.noise(p * 0.10) * 0.55);
	Emissive += float3(9.0, 1.7, 0.18) * ember * heats[i];
}
color *= 1.0 - 0.62 * burnt;
Roughness = 0.94 - 0.12 * h;
Hollow = saturate(0.35 + h * 0.9);
return color;
