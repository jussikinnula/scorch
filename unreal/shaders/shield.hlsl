// The shields of client/components/shieldBubble.ts: a bubble of energy seen straight ahead, with a net of cells on the
// thick ones, sparks where it is hit, a dent where it throws a shot back, and pieces as it bursts. A Mag Deflector is two
// bars with field lines over them. Inputs: P (world), T (time), Place (where in the plane of play, and the radius), Color
// (and whether it is thick), State (strength, how far it has burst, 0 bubble / 1 Super Mag / 2 bars, a number of its own),
// Hit0 and Hit1 (angle, age, key, 1 when there is one), Bounce (angle, age, 1 when there is one), Behind and Here (how far
// away what is behind the bubble is, and the bubble)
struct Shield
{
	float hash(float a, float b) { return frac(sin(dot(float2(a, b), float2(12.9898, 78.233))) * 43758.5453); }
	float turn(float a, float b) { float d = a - b; return atan2(sin(d), cos(d)); }
	/** How far the edge of the nearest six-sided cell is, and which cell it is. */
	float3 cell(float2 q, float size)
	{
		float2 r = float2(1.7320508, 3.0) * size, h = r * 0.5;
		float2 a = q - r * floor(q / r) - h, b = (q - h) - r * floor((q - h) / r) - h;
		float2 g = dot(a, a) < dot(b, b) ? a : b;
		float2 w = abs(g);
		return float3(size * 0.8660254 - max(w.x, dot(w, float2(0.5, 0.8660254))), q - g);
	}
	/** A line that jumps to and fro between points, and ends in them. */
	float jag(float along, float parts, float key, float step)
	{
		float at = saturate(along) * parts, i = floor(at);
		float a = i <= 0.0 ? 0.5 : hash(key + i, step), b = i + 1.0 >= parts ? 0.5 : hash(key + i + 1.0, step);
		return (lerp(a, b, at - i) - 0.5) * 2.0;
	}
	float edge(float far, float wide, float soft) { return smoothstep(wide * 0.5 + soft, wide * 0.5 - soft, abs(far)); }
	float4 hit(float4 told, float2 p, float r, float angle, float3 color)
	{
		float life = told.y / 0.65;
		if (told.w < 0.5 || life >= 1.0) return 0.0;
		float2 at = float2(cos(told.x), sin(told.x));
		float step = floor(told.y / 0.04), grown = saturate(life * 1.6), light = 0.0, halo = 0.0;
		float flash = saturate(1.0 - told.y / 0.16);
		float3 sum = (1.0 - smoothstep(0.0, 0.45, length(p - at))) * flash * lerp(color, 1.0, 0.6) * 6.0;
		float reach = 0.4 + (1.0 - pow(1.0 - grown, 3.0)) * 2.4, off = turn(angle, told.x);
		for (int n = 0; n < 2; n++)
		{
			float side = off < 0.0 ? -1.0 : 1.0, wide = reach * (0.7 + 0.3 * hash(told.z + n, side + 3.0));
			float along = abs(off) / wide;
			if (along < 1.0)
			{
				float far = r - (n == 0 ? 1.04 : 0.94) - 0.09 * jag(along, 8.0, told.z * 7.0 + n * 20.0 + side * 9.0, step);
				light += edge(far, 0.05, 0.02);
				halo += exp(-far * far * 220.0);
			}
		}
		for (int k = 0; k < 3; k++)
		{
			float a = told.x + 3.14159 + (hash(told.z + k, 11.0) - 0.5) * 1.4, deep = (0.35 + 0.4 * hash(told.z + k, 12.0)) * (1.0 - pow(1.0 - saturate(life * 2.0), 3.0));
			float2 way = float2(cos(a), sin(a)), d = p - at;
			float along = dot(d, way) / max(deep, 0.01), far = dot(d, float2(-way.y, way.x)) - 0.07 * jag(along, 4.0, told.z * 13.0 + k * 9.0, step);
			if (along > 0.0 && along < 1.0) light += edge(far, 0.04, 0.02) * 0.8;
		}
		sum += (light * 5.0 + halo * 1.6 * color) * (1.0 - life);
		return float4(sum, saturate(light) * (1.0 - life));
	}
} s;
//PLACE
float soft = max(fwidth(p.x), 0.004), strong = State.x, burst = State.y;
float3 color = Color.rgb, pale = lerp(color, 1.0, 0.45);
float4 seen = 0.0;
if (State.z > 1.5)
{
	// Two bars as wide as the tank, and the field lines of a magnet over them; Place.z is a pixel here
	float2 q = p;
	for (int bar = 0; bar < 2; bar++)
	{
		float y = q.y - (bar == 0 ? -10.0 : -4.0) - 2.0 * saturate(abs(q.x) - 11.0);
		float on_it = s.edge(y, 2.0, 0.5) * step(abs(q.x), 13.0);
		seen = max(seen, float4(color * 2.6, 1.0) * on_it);
	}
	for (int n = 0; n < 4; n++)
	{
		float part = (n + 1.0) / 4.0;
		float2 size = float2(16.0 + part * 5.0, 4.0 + part * 11.0), u = float2(q.x, q.y + 2.0) / size;
		float far = (length(u) - 1.0) * length(u) / max(length(u / size), 0.001);
		float around = atan2(u.y, u.x) * (size.x + size.y) * 0.5;
		float dash = smoothstep(0.35, 0.5, abs(frac(around / 5.0 - T * 2.6 - n * 0.26) - 0.5) * 2.0);
		if (u.y < 0.0) seen += float4(color * 2.2, 0.6) * s.edge(far, 1.0, 0.5) * dash * (0.95 - part * 0.45);
		if (u.y < 0.0) seen.rgb += color * exp(-far * far * 0.25) * 0.04;
	}
	seen *= strong * (1.0 - burst);
}
else
{
	float angle = atan2(p.y, p.x), size = 1.0;
	if (Bounce.z > 0.5)
	{
		// The dent springs out past where it was and back, and the bubble wobbles like jelly
		float off = s.turn(angle, Bounce.x), after = max(0.0, Bounce.y - 0.2) * 1000.0, damp = exp(-after / 520.0);
		float depth = 0.42 * (Bounce.y < 0.2 ? sin(Bounce.y / 0.2 * 1.5708) : damp * cos(after * 0.024));
		float pressed = Bounce.y < 0.2 ? Bounce.y / 0.2 : max(0.0, 1.0 - after / 300.0);
		size -= depth * exp(-off * off / 0.36);
		size += 0.06 * pressed * (pow(sin(off), 2.0) - pow(cos(off), 2.0) * 0.6);
		if (Bounce.y > 0.2) size += damp * (0.09 * cos(2.0 * off) * sin(after * 0.019) + 0.05 * cos(3.0 * off) * sin(after * 0.031));
	}
	float r = length(p) / size;
	float2 q = p / size;
	float inside = smoothstep(1.0 + soft, 1.0 - soft, r), thick = Color.a;
	// Clear in the middle and denser to its edge, where it is seen through more of itself
	float deep = saturate(length(q - float2(-0.2, -0.25) * (1.0 - r)));
	float body = 0.03 + 0.07 * smoothstep(0.1, 0.7, deep) + 0.32 * pow(saturate(deep), 5.0);
	float3 light = color * body * 1.5;
	float cover = body * 0.8;
	if (thick > 0.5)
	{
		// The cells are laid on a ball: smaller and closer together to its edge
		float d = asin(min(r / 1.008, 1.0)) * 0.63662;
		float2 flat_on = q / max(r, 0.001) * d * 1.4;
		float3 cell = s.cell(flat_on + float2(0.0, 0.0), 0.2);
		float line_ = smoothstep(0.016 + soft, 0.004, cell.x) * lerp(0.42, 0.2, r);
		// They light up in a ring that runs out from where it was hit, and a few by themselves
		float lit = 0.05 * smoothstep(0.86, 1.0, s.hash(floor(cell.y * 40.0 + 0.5), floor(cell.z * 40.0 + 0.5) + floor(T * 1.5)));
		float4 hits[2] = { Hit0, Hit1 };
		for (int h = 0; h < 2; h++)
		{
			float far = length(q - float2(cos(hits[h].x), sin(hits[h].x))) - hits[h].y * 4.0;
			lit += hits[h].w * exp(-far * far * 14.0) * saturate(1.0 - hits[h].y / 0.65) * 0.35;
		}
		light += color * (line_ * 1.5 + lit * smoothstep(0.0, 0.05, cell.x));
		cover += line_ * 0.4;
	}
	for (int n = 0; n < 2; n++)
	{
		// Bands of light that drift down over it, bent as on a ball
		float at = frac(T * 0.346 + n * 0.5) * 2.0 - 1.0;
		light += pale * 0.42 * saturate(1.0 - abs(q.y + 0.12 * (1.0 - q.x * q.x) - at) / 0.25);
	}
	if (State.z > 0.5)
	{
		// A Super Mag has the field lines of a magnet from pole to pole
		for (int n = 1; n <= 3; n++)
		{
			float wide = (0.25 + n * 0.22) * (0.85 + 0.15 * sin(T * 0.714 + n)), far = abs(q.x) - wide * sqrt(max(0.0, 1.0 - q.y * q.y));
			light += pale * s.edge(far, 0.04, 0.015 + soft) * 0.9;
		}
	}
	// The glint of the sky on its upper left, and the light that comes through on the inside of its far side
	float2 g = q - float2(-0.4, -0.42);
	g = float2(g.x - g.y, (g.x + g.y) * 2.0) * 0.7071;
	light += float3(1.0, 0.72, 0.5) * 0.9 * pow(saturate(1.0 - length(g) / 0.34), 1.8);
	float under = s.turn(angle, 0.785);
	light += float3(1.0, 0.72, 0.5) * 0.30 * exp(-pow((r - 0.8) / 0.035, 2.0)) * smoothstep(0.55, 0.3, abs(under));
	light *= inside;
	cover *= inside;
	float line_ = s.edge((r - 0.985) * size, thick > 0.5 ? 0.075 : 0.042, max(soft, 0.012));
	light += pale * (line_ * 2.6 + exp(-pow((r - 0.985) / 0.07, 2.0)) * 0.55);
	cover = max(cover, line_ * 0.95);
	float left = strong * (1.0 - sqrt(burst));
	seen = float4(light, cover) * left;
	if (burst > 0.0)
	{
		for (int n = 0; n < 14; n++)
		{
			float a = n / 14.0 * 6.28318 + s.hash(State.w + n, 31.0) * 0.4, out_ = 1.0 + burst * (0.6 + s.hash(State.w + n, 32.0) * 0.8);
			float2 bit = float2(cos(a), sin(a)) * out_ + float2(0.0, burst * burst);
			float far = max(abs(length(p) - out_) - 0.02, (abs(s.turn(angle, a)) - 0.12) * out_);
			float piece = smoothstep(0.02, 0.0, far), dot_ = smoothstep(0.05, 0.02, length(p - bit));
			seen += float4(pale * 2.4 * piece + 3.0 * dot_, saturate(piece + dot_) * 0.8) * (1.0 - burst);
		}
	}
	seen += s.hit(Hit0, p, r, angle, color) + s.hit(Hit1, p, r, angle, color);
	if (Bounce.z > 0.5 && Bounce.y < 0.6)
	{
		float flare = 1.0 - saturate((Bounce.y - 0.2) / 0.4);
		seen.rgb += pale * 3.0 * flare * pow(saturate(1.0 - length(p - float2(cos(Bounce.x), sin(Bounce.x)) * size) / 0.6), 2.0);
	}
}
// Where the land is in front of it, it is seen faintly, so that the whole of it is seen around its tank; and it shines
// where it goes into the ground
float over = (Behind - Here) / 10.0;
float buried = smoothstep(0.5, -0.5, over);
if (State.z < 1.5)
{
	float within = smoothstep(1.02, 0.96, length(p));
	seen.rgb += color * exp(-over * over * 1.2) * within * 0.45 * strong * (1.0 - burst);
	seen *= lerp(1.0, 0.34, buried);
}
Alpha = saturate(seen.a);
return seen.rgb;
