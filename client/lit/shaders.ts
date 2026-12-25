/**
 * The programs of the graphics chip for the lit field (issue 529), after those of the experiment in Godot (godot/shaders
 * on the branch of pull request 531). What differs from them:
 *
 * - How light comes through the dirt is worked out once for all, on a picture half as fine as the field (LIGHT), and not
 *   for each pixel of the screen: a 4K screen costs no more of it than a small one.
 * - The relief of the rock is worked out once a round (ROCK), as it does not change.
 * - A fire is worked out on a picture of its own of at most so many pixels, and then enlarged (FIRE, BALL).
 *
 * `at` is a place in pixels of the field, with y down as in the game.
 */
const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler3D;
precision highp usampler2D;
`;

/** A triangle that covers all of the picture. */
export const COVER = `${HEAD}
uniform vec2 size;
out vec2 at;
out vec2 uv;
void main() {
  uv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  at = vec2(uv.x, 1.0 - uv.y) * size;
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}`;

const FIELD = `
uniform usampler2D runs;
uniform vec2 size;
uniform vec4 lights[8];
uniform vec3 light_colors[8];
uniform int light_count;

// How deep under the top of its run a point is, or -1 when it is in none
float depth_in(usampler2D pairs, vec2 p) {
  ivec2 cells = textureSize(pairs, 0);
  float y = min(p.y, size.y - 0.5);
  int column = clamp(int(p.x), 0, cells.x - 1);
  for (int i = 0; i < cells.y; i++) {
    vec2 run = vec2(texelFetch(pairs, ivec2(column, i), 0).rg);
    if (run.y <= run.x) break;
    if (y >= run.x && y < run.y) return y - run.x;
  }
  return -1.0;
}

// A different number for each pixel, which hides the steps of a march
float dither(vec2 pixel) {
  return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
}
`;

/** The noise that everything else is made of: clouds of it in red, and the cracks between cells in green. It repeats. */
export const NOISE = `${HEAD}
in vec2 uv;
out vec4 color;
uvec3 mixed(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec2 chance(ivec2 cell, int around, int salt) {
  ivec2 c = ((cell % around) + around) % around;
  return vec2(mixed(uvec3(c, salt)).xy & 0xffffu) / 65535.0;
}
float slope(ivec2 cell, vec2 way, int around, int salt) {
  float turn = chance(cell, around, salt).x * 6.2831853;
  return dot(vec2(cos(turn), sin(turn)), way);
}
float gradient(vec2 p, int around, int salt) {
  ivec2 c = ivec2(floor(p));
  vec2 f = fract(p);
  vec2 t = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(slope(c, f, around, salt), slope(c + ivec2(1, 0), f - vec2(1, 0), around, salt), t.x),
    mix(slope(c + ivec2(0, 1), f - vec2(0, 1), around, salt), slope(c + 1, f - 1.0, around, salt), t.x), t.y);
}
void main() {
  float sum = 0.0;
  float weight = 0.5;
  int around = 7;
  for (int i = 0; i < 5; i++) {
    sum += weight * gradient(uv * float(around), around, i);
    weight *= 0.5;
    around *= 2;
  }
  const int CELLS = 15;
  vec2 p = uv * float(CELLS);
  float first = 9.0;
  float second = 9.0;
  for (int j = -1; j <= 1; j++)
    for (int i = -1; i <= 1; i++) {
      ivec2 cell = ivec2(floor(p)) + ivec2(i, j);
      float far = length(vec2(cell) + chance(cell, CELLS, 40) - p);
      if (far < first) { second = first; first = far; } else if (far < second) second = far;
    }
  color = vec4(clamp(0.5 + sum * 1.4, 0.0, 1.0), clamp((second - first) * 1.1, 0.0, 1.0), 0.0, 1.0);
}`;

/** The rock without light: which layer it is, how high its relief stands, and how that slopes. */
export const ROCK = `${HEAD}
uniform sampler2D noise;
in vec2 at;
out vec4 color;
float wave(vec2 p) {
  return texture(noise, p / vec2(1500.0, 1900.0)).r * 90.0;
}
// Wavy layers, broken by cracks
float relief(vec2 p) {
  float y = p.y + wave(p);
  float layers = texture(noise, vec2(p.x / 2600.0, y / 170.0)).r;
  float crack = texture(noise, vec2(p.x / 620.0, y / 330.0)).g;
  float grain = texture(noise, p / 130.0).r;
  return layers * 1.1 + smoothstep(0.0, 0.35, crack) * 0.55 + grain * 0.3;
}
void main() {
  float high = relief(at);
  vec2 slope = vec2(relief(at + vec2(1.5, 0.0)) - high, relief(at + vec2(0.0, 1.5)) - high);
  vec3 normal = normalize(vec3(-slope * 11.0, 1.0));
  float layer = texture(noise, vec2(at.x / 3000.0, (at.y + wave(at)) / 420.0)).r;
  color = vec4(smoothstep(0.25, 0.75, layer), high * 0.5, normal.xy * 0.5 + 0.5);
}`;

/** The light that comes to each place: of the fires with that of the sun in alpha, and of the fires in the haze. */
export const LIGHT = `${HEAD}
${FIELD}
uniform vec2 sun;
in vec2 at;
layout(location = 0) out vec4 light;
layout(location = 1) out vec4 haze;

// How many pixels of dirt there are on the way from a point to another
float dirt_between(vec2 from, vec2 to, int steps, float jitter) {
  vec2 way = (to - from) / float(steps);
  float inside = 0.0;
  for (int i = 0; i < steps; i++)
    if (depth_in(runs, from + way * (float(i) + jitter)) >= 0.0) inside += 1.0;
  return inside * length(way);
}
void main() {
  float jitter = dither(gl_FragCoord.xy);
  // The sun is low behind the field: it comes over the edges from its side
  vec2 to_sun = normalize(vec2(clamp((sun.x - at.x) / 260.0, -1.0, 1.0), -0.85));
  light = vec4(0.0, 0.0, 0.0, exp(-dirt_between(at, at + to_sun * 130.0, 20, jitter) / 16.0));
  haze = vec4(0.0);
  for (int i = 0; i < light_count; i++) {
    float near = 1.0 - distance(at, lights[i].xy) / lights[i].z;
    if (near <= 0.0) continue;
    float buried = dirt_between(at, lights[i].xy, 24, jitter);
    vec3 shine = light_colors[i] * lights[i].w * near * near;
    light.rgb += shine * exp(-buried / 42.0);
    haze.rgb += shine * near * exp(-buried / 22.0);
  }
}`;

/** The sky and the dirt before it, in the light. */
export const GROUND = `${HEAD}
${FIELD}
uniform usampler2D marks;
uniform sampler2D noise;
uniform sampler2D rock;
uniform sampler2D light;
uniform sampler2D haze;
uniform vec2 sun;
uniform vec3 sun_color;
uniform vec3 ambient;
uniform vec3 pale;
uniform vec3 dark;
uniform vec3 top;
uniform vec3 middle;
uniform vec3 low;
uniform float sun_size;
uniform float clouds;
uniform float stars;
uniform float drift;
uniform float time;
uniform float flash;
// Pixels of the screen for a pixel of the field
uniform float scale;
in vec2 at;
in vec2 uv;
out vec4 color;

float cloudy(vec2 p) {
  return texture(noise, p).r * 0.6 + texture(noise, p * 2.7 + 0.3).r * 0.28 + texture(noise, p * 7.1 + 0.7).r * 0.12;
}
float star(vec2 p) {
  vec2 cell = floor(p / 9.0);
  vec3 random = fract(sin(vec3(dot(cell, vec2(12.9, 78.2)), dot(cell, vec2(39.3, 11.1)), dot(cell, vec2(73.1, 52.2)))) * 43758.5);
  float bright = step(0.955, random.z) * (0.4 + 0.6 * sin(time * (1.0 + 2.0 * random.x) + random.y * 40.0) * 0.5 + 0.3);
  return bright * (1.0 - smoothstep(0.2, 1.3, length(p - (cell + 0.2 + 0.6 * random.xy) * 9.0)));
}
vec3 sky() {
  float y = at.y / size.y;
  vec3 seen = mix(top, middle, smoothstep(0.0, 0.5, y));
  seen = mix(seen, low, smoothstep(0.35, 0.85, y));
  if (stars > 0.0) seen += vec3(0.8, 0.9, 1.2) * star(at) * stars * (1.0 - smoothstep(0.2, 0.75, y));
  float far = length((at - sun) * vec2(1.0, 1.25));
  seen += sun_color * (0.55 * exp(-far / 210.0) + 0.9 * exp(-far / 60.0));
  if (sun_size > 0.0)
    seen = mix(seen, sun_color * 5.0, 1.0 - smoothstep(sun_size - 1.5, sun_size + 1.5, length(at - sun)));

  // The clouds are thinner towards the horizon, as they are further away there
  if (clouds > 0.0) {
    vec2 place = vec2((at.x - drift) / 1700.0, y * (1.1 + y));
    float thick = cloudy(place) + (clouds - 1.0) * 0.55;
    float cover = smoothstep(0.42, 0.72, thick) * smoothstep(0.02, 0.2, y) * (1.0 - smoothstep(0.55, 0.86, y));
    // Lit where the cloud is thinner a step towards the sun
    float nearer = cloudy(place + normalize(sun - at) * vec2(0.012, 0.03)) + (clouds - 1.0) * 0.55;
    float edge = clamp((thick - nearer) * 7.0 + 0.35, 0.0, 1.0);
    vec3 cloud = mix(middle * 0.45 + top * 0.25, sun_color * 1.25 + low * 0.3, edge * (0.35 + 0.65 * exp(-far / 520.0)));
    seen = mix(seen, cloud, cover * 0.88);
  }
  // Three rows of hills, each nearer and darker
  for (int i = 0; i < 3; i++) {
    float row = float(i);
    float shape = texture(noise, vec2(at.x / (2900.0 - row * 700.0) + row * 0.37, 0.21 + row * 0.3)).r;
    float ridge = smoothstep(0.3, 0.7, shape) + texture(noise, vec2(at.x / 420.0 + row * 0.6, 0.5)).r * 0.16;
    float line = size.y * (0.80 + row * 0.055 - ridge * (0.20 - row * 0.03));
    vec3 hill = mix(low * 0.75 + sun_color * 0.22 * exp(-far / 260.0), top * 0.6 + middle * 0.12, 0.35 + row * 0.25);
    hill = mix(hill, low + sun_color * 0.15, smoothstep(line, size.y * 1.05, at.y) * 0.55);
    seen = mix(seen, hill, smoothstep(line - 0.8, line + 0.8, at.y));
  }
  return seen + vec3(1.0, 0.75, 0.5) * flash * 0.35;
}
vec3 dirt(float depth, vec4 comes) {
  vec4 stone = texture(rock, uv);
  vec3 normal = vec3(stone.ba * 2.0 - 1.0, 0.0);
  normal.z = sqrt(max(0.0, 1.0 - dot(normal.xy, normal.xy)));
  vec3 paint = mix(dark, pale, stone.r) * (0.55 + 0.9 * stone.g);
  if (depth_in(marks, at) >= 0.0) paint *= 0.12;
  vec3 to_sun = normalize(vec3(clamp((sun.x - at.x) / 260.0, -1.0, 1.0), -0.85, 0.5));
  vec3 lit = ambient * 1.7 * (0.62 + 0.38 * exp(-depth / 110.0)) * (0.7 + 0.3 * dot(normal, normalize(vec3(0.0, -1.0, 1.0))));
  lit += sun_color * (comes.a * 2.0 + 0.3) * max(0.0, dot(normal, to_sun));
  lit += sun_color * 0.9 * exp(-depth / 2.0) * comes.a;
  // Which way the light of the fires comes from, by how much of it each gives here
  float faces = 0.0;
  float all = 0.0;
  for (int i = 0; i < light_count; i++) {
    vec2 way = lights[i].xy - at;
    float near = max(0.0, 1.0 - length(way) / lights[i].z);
    float share = lights[i].w * near * near;
    faces += share * (0.25 + max(0.0, dot(normal, normalize(vec3(way, 60.0)))));
    all += share;
  }
  if (all > 0.0) lit += comes.rgb * faces / all;
  return paint * lit;
}
// How much of a pixel is dirt, between the middles of two columns: a slope is smooth and not stairs
float covered() {
  float x = at.x - 0.5;
  float part = fract(x);
  float cover = 0.0;
  for (int i = 0; i < 2; i++) {
    vec2 p = vec2(floor(x) + float(i) + 0.5, at.y);
    float inside = 0.25 * (step(0.0, depth_in(runs, p - vec2(0.0, 0.5))) + step(0.0, depth_in(runs, p + vec2(0.0, 0.5))))
      + 0.5 * step(0.0, depth_in(runs, p));
    cover += inside * (i == 0 ? 1.0 - part : part);
  }
  return clamp((cover - 0.5) * max(1.0, scale) + 0.5, 0.0, 1.0);
}
void main() {
  float cover = covered();
  vec4 comes = texture(light, uv);
  vec3 seen = vec3(0.0);
  if (cover < 1.0) seen = sky();
  if (cover > 0.0) seen = mix(seen, dirt(max(0.0, depth_in(runs, at)), comes), cover);
  float mist = 0.65 + 0.7 * texture(noise, at / vec2(900.0, 500.0) + vec2(time * 0.006, 0.0)).r;
  seen += texture(haze, uv).rgb * 0.5 * mist * mix(0.4, 0.12, cover);
  // How much of what is on the field a fire hides is counted in alpha, and nothing does yet
  color = vec4(seen, 0.0);
}`;

/** How much larger than the ball the square is that it is drawn on. */
export const REACH = 1.7;

/** A nuke: a ball of round billows on billows, from the same block of noise as that of the canvas (fireFilm.ts). */
export const FIRE = `${HEAD}
uniform sampler3D volume;
uniform float age;
uniform float life;
uniform float seed;
uniform vec3 sky_light;
uniform vec3 sun_color;
uniform float sun_side;
in vec2 uv;
out vec4 color;

const float REACH = ${REACH};
const int STEPS = 44;
// The way a nuke burns, as BURNS.nuke of the canvas has it
const float HOT = 0.84;
const float SOOT = 0.08;
const float SOOT_END = 0.66;
const float FINE = 1.5;
const float PARTS = 0.76;
const float DARKNESS = 0.85;

// How far a place is outside the surface, and how high on its billow it is: the large ones, and all of them
vec3 surface(vec3 q, float t, float ball) {
  vec3 flow = q * 0.62 + vec3(seed, seed * 0.37 + 0.10 * t, seed * 0.71 - 0.06 * t);
  float large = texture(volume, flow).r;
  float small = texture(volume, flow * 2.3 * (0.6 + 0.4 * FINE) + 0.31).r;
  float high = (large - 0.66) * 0.62 + (small - 0.62) * 0.09;
  return vec3((length(q) - ball * (0.95 + high)) * 0.6, large, small);
}
// The colours of fire by how hot it is, and more than white where it is the hottest
vec3 burning(float heat) {
  heat = clamp(heat, 0.0, 1.25);
  vec3 fire = mix(vec3(0.003, 0.001, 0.001), vec3(0.22, 0.011, 0.002), smoothstep(0.0, 0.30, heat));
  fire = mix(fire, vec3(0.84, 0.13, 0.006), smoothstep(0.22, 0.58, heat));
  fire = mix(fire, vec3(1.25, 0.52, 0.07), smoothstep(0.50, 0.82, heat));
  return mix(fire, vec3(2.7, 1.75, 0.62), smoothstep(0.76, 1.2, heat));
}
void main() {
  vec2 p = vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0) * REACH;
  float t = clamp(age / life, 0.0, 1.0);
  float ball = 1.0 - exp(-age * 9.0 / max(1.0, life * 0.5));
  float part = smoothstep(PARTS, 1.0, t);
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
      if (far < 0.004) { met = true; break; }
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
      vec3 flow = at * 0.62 * FINE + vec3(seed, seed * 0.37 + 0.10 * t, seed * 0.71 - 0.06 * t);
      float grain = texture(volume, flow * 4.1 + 0.17).r;
      float rough = told.y * 0.66 + told.z * 0.22 + grain * 0.12;
      // Whole billows burn hotter and soot over later than others
      float uneven = texture(volume, at * 0.23 + seed * 1.7).r - 0.62;
      float thick = clamp(-at.z / max(ball, 0.05), 0.0, 1.0);
      float heat = HOT - 0.42 * pow(t, 0.8) + uneven * 0.9 + (0.62 - rough) * 1.8 + (thick - 0.6) * 0.3 + 0.45 * exp(-age * 8.0);
      float sooty = mix(SOOT, SOOT_END, t * t * (3.0 - 2.0 * t)) + 0.5 * part - 0.35 * exp(-age * 6.0);
      float covered = smoothstep(0.3, 0.68, (rough - 0.52) * 1.9 - uneven + sooty + (0.6 - thick) * 0.2);
      // Lit from above and from the side of the sun, dark where the billows meet
      float hollow = smoothstep(0.32, 0.72, rough);
      float above = max(0.0, dot(normal, normalize(vec3(sun_side * 0.45, -0.85, -0.45))));
      vec3 light = (sky_light * 0.75 + 0.12) * (0.45 + 0.55 * max(0.0, -normal.y)) + (sun_color * 0.7 + 0.3) * above * 1.15;
      light *= 0.25 + 0.75 * hollow;
      vec3 smoke = vec3(0.20, 0.165, 0.15) * mix(DARKNESS, 1.0, t * t) * light;
      float glows = 0.75 * (1.0 - smoothstep(0.7, 1.0, t));
      vec3 behind = burning(heat * 0.68) * clamp(heat - 0.12, 0.0, 1.0) * glows;
      vec3 whole = mix(burning(heat) * (0.75 + 0.25 * light.g), smoke + behind, covered);
      // It comes apart from its thin places and its edge
      float left = part <= 0.0 ? 1.0 : smoothstep(part * 1.12 - 0.35, part * 1.12 + 0.06, rough * 0.8 + thick * 0.35);
      alpha *= left * (1.0 - part * 0.35);
      seen = vec4(whole * alpha, alpha);
    }
  }
  // Hot air around it, for a moment
  float haze = exp(-max(0.0, length(p) - ball) * 7.0) * exp(-t * 6.0) * (1.0 - smoothstep(1.0, REACH, length(p)));
  seen.rgb += vec3(0.55, 0.14, 0.03) * haze * (1.0 - seen.a);
  color = seen;
}`;

/** A square on the field, for the picture of a fire. */
export const SQUARE = `${HEAD}
uniform vec2 size;
uniform vec3 place;
out vec2 uv;
void main() {
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  vec2 at = place.xy + vec2(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0) * place.z;
  gl_Position = vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
}`;
export const BALL = `${HEAD}
uniform sampler2D fire;
in vec2 uv;
out vec4 color;
void main() { color = texture(fire, uv); }`;

/**
 * The sparks and the stones that a nuke throws. Where each is follows from its number and the time alone, so that the
 * processor counts nothing.
 */
export const THROWN = `${HEAD}
uniform vec2 size;
uniform vec3 place;
uniform float age;
uniform float seed;
uniform bool glows;
out vec4 tint;
vec4 chance(float n) {
  return fract(sin(vec4(n, n + 17.3, n + 41.7, n + 73.1) * 12.9898 + seed * 7.13) * 43758.5453);
}
void main() {
  float large = place.z / 150.0;
  float time = glows ? 1.7 : 2.4;
  vec4 a = chance(float(gl_InstanceID) + (glows ? 0.0 : 500.0));
  vec4 b = chance(float(gl_InstanceID) * 1.7 + 211.0);
  float speed = (glows ? 260.0 + 620.0 * large : 180.0 + 440.0 * large) * mix(0.15, 1.0, a.x);
  float turn = (a.y * 2.0 - 1.0) * 1.8326;
  vec2 way = vec2(sin(turn), -cos(turn));
  float pull = glows ? 520.0 : 760.0;
  vec2 start = place.xy + vec2(cos(a.z * 6.2832), sin(a.z * 6.2832)) * sqrt(a.w) * place.z * 0.35;
  float slows = max(0.0, 1.0 - 55.0 * age / max(speed, 60.0) * 0.5);
  vec2 at = start + way * speed * slows * age + vec2(0.0, 0.5 * pull * age * age);
  vec2 flies = way * speed * slows + vec2(0.0, pull * age);
  vec2 along = glows ? normalize(flies) : vec2(cos(b.x * 6.3 + (b.y - 0.5) * 17.0 * age), sin(b.x * 6.3 + (b.y - 0.5) * 17.0 * age));
  vec2 corner = vec2(gl_VertexID & 1, gl_VertexID >> 1) - 0.5;
  corner *= (glows ? vec2(9.0, 1.6) * mix(0.4, 1.3, b.z) : vec2(5.0, 4.0) * mix(0.4, 1.7, b.z));
  at += along * corner.x + vec2(-along.y, along.x) * corner.y;
  float t = clamp(age / time, 0.0, 1.0);
  vec3 cools = t < 0.6 ? mix(vec3(1.0), vec3(1.0, 0.45, 0.21), t / 0.6) : mix(vec3(1.0, 0.45, 0.21), vec3(1.0, 0.1, 0.03), (t - 0.6) / 0.4);
  float left = t < 0.6 ? 1.0 : (1.0 - t) / 0.4;
  tint = glows ? vec4(vec3(4.5, 2.0, 0.6) * cools * left, 0.0) : vec4(vec3(0.010, 0.007, 0.005) * left, left);
  gl_Position = t >= 1.0 ? vec4(2.0, 2.0, 0.0, 1.0) : vec4(at.x / size.x * 2.0 - 1.0, 1.0 - at.y / size.y * 2.0, 0.0, 1.0);
}`;
export const PLAIN = `${HEAD}
in vec4 tint;
out vec4 color;
void main() { color = tint; }`;

/** A picture half or a quarter as large. The first time only what is brighter than white is kept, which is what glows. */
export const SMALLER = `${HEAD}
uniform sampler2D picture;
uniform vec2 pixel;
uniform bool glowing;
in vec2 uv;
out vec4 color;
void main() {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 aside = vec2(i & 1, i >> 1) * 2.0 - 1.0;
    sum += min(texture(picture, uv + aside * pixel).rgb, vec3(12.0));
  }
  sum *= 0.25;
  if (glowing) sum *= max(0.02, smoothstep(1.3, 3.3, max(sum.r, max(sum.g, sum.b))));
  color = vec4(sum, 1.0);
}`;

/** A glow of twice the size, softly, to be added to the finer one. */
export const LARGER = `${HEAD}
uniform sampler2D picture;
uniform vec2 pixel;
in vec2 uv;
out vec4 color;
void main() {
  vec3 sum = texture(picture, uv).rgb * 4.0;
  for (int i = 0; i < 4; i++) {
    vec2 aside = vec2(i & 1, i >> 1) * 2.0 - 1.0;
    sum += texture(picture, uv + aside * pixel).rgb;
    sum += texture(picture, uv + (i < 2 ? vec2(aside.x, 0.0) : vec2(0.0, aside.x)) * pixel).rgb * 2.0;
  }
  color = vec4(sum / 16.0, 1.0);
}`;

/** The sun shines past the edges of the hills. */
export const RAYS = `${HEAD}
uniform sampler2D picture;
uniform vec2 sun;
uniform float aspect;
in vec2 uv;
out vec4 color;
void main() {
  vec2 way = (sun - uv) / 28.0;
  vec2 place = uv + way * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 shine = vec3(0.0);
  for (int i = 0; i < 28; i++) {
    shine += max(vec3(0.0), min(texture(picture, place).rgb, vec3(4.0)) - 0.9) * (1.0 - float(i) / 40.0);
    place += way;
  }
  color = vec4(shine / 28.0 * exp(-distance(uv * vec2(aspect, 1.0), sun * vec2(aspect, 1.0)) * 1.6), 1.0);
}`;

/**
 * The finished picture: what is brighter than white is brought into what a screen can show, waves of pressure bend it, and
 * the canvas of the game, with the tanks, the names and all else that is not drawn here, is laid on it. A fire hides what
 * is behind it, and lights what is beside it.
 */
export const FINISH = `${HEAD}
uniform sampler2D picture;
uniform sampler2D glow;
uniform sampler2D rays;
uniform sampler2D light;
uniform sampler2D things;
// Of the canvas: where the field starts, in pixels from the bottom left, how large it is, and how large the canvas is
uniform vec4 box;
uniform vec2 canvas;
uniform float ray_strength;
uniform float aspect;
// Each wave, in parts of the height of the field: where it is, its radius and how strong it is
uniform vec4 waves[4];
uniform int wave_count;
out vec4 color;

vec3 shown(vec3 light) {
  const mat3 INTO = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 BACK = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  vec3 c = INTO * light * 1.8;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.432951) + 0.238081);
  const float W = 9.0;
  const float WHITE = (W * (W + 0.0245786) - 0.000090537) / (W * (0.983729 * W + 0.432951) + 0.238081);
  c = clamp(BACK * c / WHITE, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  vec2 uv = (gl_FragCoord.xy - box.xy) / box.zw;
  vec2 bend = vec2(0.0);
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) {
    color = texture(things, gl_FragCoord.xy / canvas);
    return;
  }
  vec4 seen;
  if (wave_count > 0) {
    for (int i = 0; i < wave_count; i++) {
      vec2 way = uv * vec2(aspect, 1.0) - waves[i].xy;
      float ring = (length(way) - waves[i].z) / 0.045;
      bend += normalize(way + 1e-5) * exp(-ring * ring) * waves[i].w;
    }
    bend /= vec2(aspect, 1.0);
    seen = texture(picture, uv - bend);
    seen.r = texture(picture, uv - bend * 1.12).r;
    seen.b = texture(picture, uv - bend * 0.88).b;
  } else seen = texture(picture, uv);
  vec3 all = seen.rgb + texture(glow, uv).rgb * 0.22;
  if (ray_strength > 0.0) all += texture(rays, uv).rgb * ray_strength;
  all *= 1.0 - 0.32 * pow(length((uv - 0.5) * 1.25), 3.0);
  vec4 thing = texture(things, (gl_FragCoord.xy - bend * box.zw) / canvas);
  thing.rgb = min(thing.rgb * (1.0 + min(texture(light, uv).rgb * 0.5, vec3(1.2))), vec3(thing.a));
  thing *= 1.0 - clamp(seen.a, 0.0, 1.0);
  color = vec4(shown(all * 0.72) * (1.0 - thing.a) + thing.rgb, 1.0);
}`;
