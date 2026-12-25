/**
 * Draws the field with light, by the graphics chip (issue 529): a trial of what the experiment in Godot showed, in the web
 * game itself and without an engine. It draws the sky, the dirt, the nukes and the glow, and lays the canvas of the game on
 * them: all else (the tanks, the names, the shots, the other explosions, the rain) is drawn by the canvas as always. The
 * canvas alone is the game without it, and what is shown whenever this can not be.
 *
 * It is plain WebGL 2: a few pictures, each drawn from the one before it. There is no scene of things to keep, which is
 * what a library would be for.
 */
import type { FieldState } from "../../shared/protocol";
import { billows } from "../components/fireFilm";
import { Fireball, Light } from "./lights";
import { groundLook, linear, SKY_LOOKS, sunPlace } from "./palette";
import { packRuns } from "./runs";
import * as shaders from "./shaders";

type GL = WebGL2RenderingContext;
type Uniform = number | boolean | readonly number[] | Float32Array;

/** The pictures that a frame is made of are half floats: more than white is kept in them, and is what glows. */
interface Target {
  frame: WebGLFramebuffer;
  textures: WebGLTexture[];
  width: number;
  height: number;
}

/** What is drawn in a frame. */
export interface LitFrame {
  field: Pick<FieldState, "width" | "height" | "terrain" | "burnt" | "scenery">;
  /** Where the field is on the canvas, in pixels of it. */
  layout: { scale: number; left: number; top: number };
  /** The canvas of the game, with all that is not drawn here, over nothing. */
  things: HTMLCanvasElement;
  balls: readonly Fireball[];
  lights: readonly Light[];
  /** How bright the flash of a nuke is, from 0 to 1. */
  flash: number;
  /** How far the wind has moved the clouds, in pixels of the field. */
  drift: number;
  /** In seconds. */
  time: number;
  /** Whether less motion is asked for. */
  soft: boolean;
}

/** The picture of the light in the dirt and in the haze has a pixel for so many pixels of the field each way. */
const LIGHT_CELL = 2;
/** At most so many pixels across is the picture of a fire: enlarged from it, it is still finer than its billows. */
const FIRE_PIXELS = 720;
/** How long a wave of pressure lasts, in seconds, and how many are shown at a time. */
const WAVE_TIME = 0.55;
const MOST_WAVES = 4;
const BLOCK = 48;

export class LitField {
  private programs = new Map<string, { program: WebGLProgram; places: Map<string, WebGLUniformLocation | null> }>();
  private waiting: { name: string; program: WebGLProgram; shaders: WebGLShader[] }[] = [];
  private parallel: { COMPLETION_STATUS_KHR: number } | null;
  private targets = new Map<string, Target>();
  private runs: { of: unknown; texture: WebGLTexture; version: number } | null = null;
  private marks: { of: unknown; texture: WebGLTexture } | null = null;
  private things: { texture: WebGLTexture; width: number; height: number } | null = null;
  private noise: WebGLTexture | null = null;
  private volume: WebGLTexture | null = null;
  private failed = false;
  /** What is made before it can draw, a thing in a frame so that no frame waits for all of them. */
  private starting = [
    () => this.makeNoise(),
    () => this.makeBillows(),
    // Drawn once, unseen, so that the first nuke does not wait for the graphics chip
    () => this.drawFire(0, { x: 0, y: 0, radius: 1, age: 0.5, life: 3, seed: 0 }, 8, [0, 0, 0], [0, 0, 0], 1)
  ];
  private rockOf = "";
  private lightOf = "";

  /** Null where the browser or its graphics chip can not draw it: the canvas is then all there is. */
  static make(canvas: HTMLCanvasElement): LitField | null {
    const gl = canvas.getContext("webgl2", { antialias: false, depth: false, alpha: true });
    if (!gl || !gl.getExtension("EXT_color_buffer_float")) return null;
    return new LitField(gl);
  }

  private constructor(private gl: GL) {
    this.parallel = gl.getExtension("KHR_parallel_shader_compile");
    gl.bindVertexArray(gl.createVertexArray());
    gl.disable(gl.DEPTH_TEST);
    const { COVER, SQUARE } = shaders;
    this.compile("noise", COVER, shaders.NOISE);
    this.compile("rock", COVER, shaders.ROCK);
    this.compile("light", COVER, shaders.LIGHT);
    this.compile("ground", COVER, shaders.GROUND);
    this.compile("fire", COVER, shaders.FIRE);
    this.compile("ball", SQUARE, shaders.BALL);
    this.compile("thrown", shaders.THROWN, shaders.PLAIN);
    this.compile("smaller", COVER, shaders.SMALLER);
    this.compile("larger", COVER, shaders.LARGER);
    this.compile("rays", COVER, shaders.RAYS);
    this.compile("finish", COVER, shaders.FINISH);
  }

  /**
   * Whether it can draw: its programs are made beside the page where the browser can do that, and the canvas is shown
   * until they are.
   */
  ready(): boolean {
    const { gl, parallel } = this;
    if (this.failed || gl.isContextLost()) return false;
    if (this.waiting.length === 0) {
      this.starting.shift()?.();
      return this.starting.length === 0;
    }
    if (
      parallel &&
      this.waiting.some(({ program }) => !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR))
    )
      return false;
    for (const { name, program, shaders: parts } of this.waiting) {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        // The canvas goes on alone
        const said = parts.map((part) => gl.getShaderInfoLog(part)).join(" ");
        console.error(`The program ${name} of the lit field was not made: ${said} ${gl.getProgramInfoLog(program)}`);
        this.failed = true;
        return false;
      }
      parts.forEach((part) => gl.deleteShader(part));
      this.programs.set(name, { program, places: new Map() });
    }
    this.waiting = [];
    return false;
  }

  draw({ field, layout, things, balls, lights, flash, drift, time, soft }: LitFrame) {
    const { gl } = this;
    if (!this.ready()) return false;
    const canvas = gl.canvas;
    if (canvas.width !== things.width || canvas.height !== things.height)
      [canvas.width, canvas.height] = [things.width, things.height];
    const width = Math.max(1, Math.round(field.width * layout.scale));
    const height = Math.max(1, Math.round(field.height * layout.scale));
    const size = [field.width, field.height];
    const place = sunPlace(field);
    const sun = [place.x, place.y];
    const look = SKY_LOOKS[field.scenery?.sky ?? "plain"];
    const sunColor = linear(look.sun);
    const ambient = linear(look.ambient);
    const [pale, dark] = groundLook(field.scenery).map(linear);
    this.sendDirt(field);
    this.sendThings(things);
    const light = this.drawLight(field, sun, lights);
    const rock = this.drawRock(width, height, size);
    const shine = this.lightUniforms(lights);

    // The fires, each on a picture of its own
    const fires = balls.map((ball, i) => {
      const pixels = Math.min(FIRE_PIXELS, Math.ceil(ball.radius * shaders.REACH * 2 * layout.scale));
      return this.drawFire(i, ball, pixels, ambient, sunColor, Math.sign(place.x - ball.x) || 1);
    });

    // The field, with more than white in it
    gl.disable(gl.BLEND);
    const scene = this.target("scene", width, height);
    this.into(scene);
    this.use("ground", {
      ...shine,
      size,
      sun,
      sun_color: sunColor,
      ambient,
      pale,
      dark,
      top: linear(look.top),
      middle: linear(look.middle),
      low: linear(look.low),
      sun_size: look.bare ? 26 : 0,
      clouds: look.clouds,
      stars: look.stars,
      drift,
      time: time % 3600,
      flash,
      scale: layout.scale
    });
    this.textures("ground", {
      runs: this.runs!.texture,
      marks: this.marks!.texture,
      noise: this.noise!,
      rock: rock.textures[0],
      light: light.textures[0],
      haze: light.textures[1]
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    balls.forEach((ball, i) => {
      const where = [ball.x, ball.y, ball.radius];
      const much = ball.radius / 150;
      if (!soft)
        for (const glows of [true, false]) {
          this.use("thrown", { size, place: where, age: ball.age, seed: ball.seed, glows });
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(glows ? 36 + 130 * much : 24 + 90 * much));
        }
      this.use("ball", { size, place: [ball.x, ball.y, ball.radius * shaders.REACH] });
      this.textures("ball", { fire: fires[i].textures[0] });
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    gl.disable(gl.BLEND);

    // What glows, smaller and smaller, and added together again on the way back
    const small = this.target("small", Math.ceil(width / 4), Math.ceil(height / 4));
    this.smaller(scene, small, false);
    const steps = [2, 4, 8, 16].map((by) =>
      this.target(`glow${by}`, Math.ceil(small.width / by), Math.ceil(small.height / by))
    );
    steps.forEach((step, i) => this.smaller(i === 0 ? small : steps[i - 1], step, i === 0));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = steps.length - 1; i > 0; i--) {
      this.into(steps[i - 1]);
      this.use("larger", { size, pixel: [1 / steps[i].width, 1 / steps[i].height] });
      this.textures("larger", { picture: steps[i].textures[0] });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
    const aspect = field.width / field.height;
    const rays = this.target("rays", small.width, small.height);
    if (look.bare) {
      this.into(rays);
      this.use("rays", { size, sun: [place.x / field.width, 1 - place.y / field.height], aspect });
      this.textures("rays", { picture: small.textures[0] });
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // The finished picture, with the canvas of the game on it
    const waves = new Float32Array(MOST_WAVES * 4);
    const bending = soft ? [] : balls.filter(({ age }) => age < WAVE_TIME).slice(0, MOST_WAVES);
    bending.forEach(({ x, y, radius, age }, i) => {
      const t = age / WAVE_TIME;
      const strength = 0.026 * Math.min(1, Math.max(0.2, radius / 150)) * (1 - t);
      waves.set([x / field.height, 1 - y / field.height, (radius * (0.4 + 3.4 * t)) / field.height, strength], i * 4);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    this.use("finish", {
      size,
      box: [layout.left, canvas.height - layout.top - height, width, height],
      canvas: [canvas.width, canvas.height],
      ray_strength: look.bare ? 0.55 : 0,
      aspect,
      waves,
      wave_count: bending.length
    });
    this.textures("finish", {
      picture: scene.textures[0],
      glow: steps[0].textures[0],
      rays: rays.textures[0],
      light: light.textures[0],
      things: this.things!.texture
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  }

  /** Gives back what the graphics chip keeps for it. */
  close() {
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  private compile(name: string, vertex: string, fragment: string) {
    const { gl } = this;
    const program = gl.createProgram();
    const parts = [vertex, fragment].map((source, i) => {
      const part = gl.createShader(i === 0 ? gl.VERTEX_SHADER : gl.FRAGMENT_SHADER)!;
      gl.shaderSource(part, source);
      gl.compileShader(part);
      gl.attachShader(program, part);
      return part;
    });
    gl.linkProgram(program);
    this.waiting.push({ name, program, shaders: parts });
  }

  /** Takes a program into use and tells it its numbers. One that it does not use is left out. */
  private use(name: string, values: Record<string, Uniform>) {
    const { gl } = this;
    const { program, places } = this.programs.get(name)!;
    gl.useProgram(program);
    for (const [key, value] of Object.entries(values)) {
      if (!places.has(key)) places.set(key, gl.getUniformLocation(program, key));
      const at = places.get(key)!;
      if (!at) continue;
      if (typeof value === "boolean" || key.endsWith("_count")) gl.uniform1i(at, Number(value));
      else if (typeof value === "number") gl.uniform1f(at, value);
      else if (key === "lights" || key === "waves" || value.length === 4) gl.uniform4fv(at, value);
      else if (key === "light_colors" || value.length === 3) gl.uniform3fv(at, value);
      else gl.uniform2fv(at, value);
    }
  }

  /** Gives the program in use its pictures. */
  private textures(name: string, pictures: Record<string, WebGLTexture>) {
    const { gl } = this;
    const { program, places } = this.programs.get(name)!;
    Object.entries(pictures).forEach(([key, texture], unit) => {
      if (!places.has(key)) places.set(key, gl.getUniformLocation(program, key));
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(key === "volume" ? gl.TEXTURE_3D : gl.TEXTURE_2D, texture);
      gl.uniform1i(places.get(key)!, unit);
    });
  }

  private texture(filter: number, wrap: number, kind: number = this.gl.TEXTURE_2D) {
    const { gl } = this;
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(kind, texture);
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, filter === gl.NEAREST ? filter : gl.LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(kind, side, wrap);
    return texture;
  }

  /** A picture to draw on, made anew when its size changes. */
  private target(name: string, width: number, height: number, count = 1, format: number = this.gl.RGBA16F) {
    const { gl } = this;
    const old = this.targets.get(name);
    if (old && old.width === width && old.height === height) return old;
    if (old) {
      gl.deleteFramebuffer(old.frame);
      old.textures.forEach((texture) => gl.deleteTexture(texture));
    }
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    const textures = Array.from({ length: count }, (_, i) => {
      const texture = this.texture(gl.LINEAR, gl.CLAMP_TO_EDGE);
      gl.texStorage2D(gl.TEXTURE_2D, 1, format, width, height);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, texture, 0);
      return texture;
    });
    gl.drawBuffers(textures.map((_, i) => gl.COLOR_ATTACHMENT0 + i));
    const made = { frame, textures, width, height };
    this.targets.set(name, made);
    return made;
  }

  private into({ frame, width, height }: Target) {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, frame);
    this.gl.viewport(0, 0, width, height);
  }

  private makeNoise() {
    const { gl } = this;
    const made = this.target("noise", 512, 512, 1, gl.RGBA8);
    this.into(made);
    this.use("noise", { size: [1, 1] });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Kept as a texture with smaller copies of itself, which a picture to draw on has not
    this.noise = this.texture(gl.LINEAR_MIPMAP_LINEAR, gl.REPEAT);
    gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 0, 0, 512, 512, 0);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  private makeBillows() {
    const { gl } = this;
    this.volume = this.texture(gl.LINEAR, gl.REPEAT, gl.TEXTURE_3D);
    const block = Uint8Array.from(billows(), (value) => Math.round(255 * Math.min(1, value)));
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, BLOCK, BLOCK, BLOCK, 0, gl.RED, gl.UNSIGNED_BYTE, block);
  }

  private pairsOf(columns: readonly (readonly number[])[], old?: WebGLTexture) {
    const { gl } = this;
    const { width, rows, pairs } = packRuns(columns);
    if (old) gl.deleteTexture(old);
    const texture = this.texture(gl.NEAREST, gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG16UI, width, rows, 0, gl.RG_INTEGER, gl.UNSIGNED_SHORT, pairs);
    return texture;
  }

  private sendDirt({ terrain, burnt }: LitFrame["field"]) {
    if (this.runs?.of !== terrain)
      this.runs = {
        of: terrain,
        texture: this.pairsOf(terrain, this.runs?.texture),
        version: (this.runs?.version ?? 0) + 1
      };
    if (!this.marks || this.marks.of !== burnt)
      this.marks = { of: burnt, texture: this.pairsOf(burnt?.length ? burnt : [[]], this.marks?.texture) };
  }

  private sendThings(canvas: HTMLCanvasElement) {
    const { gl } = this;
    const { width, height } = canvas;
    if (this.things?.width !== width || this.things.height !== height) {
      if (this.things) gl.deleteTexture(this.things.texture);
      this.things = { texture: this.texture(gl.LINEAR, gl.CLAMP_TO_EDGE), width, height };
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, width, height);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.things.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  private lightUniforms(lights: readonly Light[]): Record<string, Uniform> {
    const places = new Float32Array(32);
    const colors = new Float32Array(24);
    lights.forEach(({ x, y, reach, strength, color }, i) => {
      places.set([x, y, reach, strength], i * 4);
      colors.set(color, i * 3);
    });
    return { lights: places, light_colors: colors, light_count: lights.length };
  }

  /** The light in the dirt and in the haze. Without fires it changes only when the dirt does. */
  private drawLight(field: LitFrame["field"], sun: number[], lights: readonly Light[]) {
    const { gl } = this;
    const { width, height } = field;
    const target = this.target("light", Math.ceil(width / LIGHT_CELL), Math.ceil(height / LIGHT_CELL), 2);
    const of = `${this.runs!.version} ${sun} ${width} ${height} ${lights.length ? performance.now() : ""}`;
    if (of === this.lightOf) return target;
    this.lightOf = of;
    gl.disable(gl.BLEND);
    this.into(target);
    this.use("light", { ...this.lightUniforms(lights), size: [width, height], sun });
    this.textures("light", { runs: this.runs!.texture });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return target;
  }

  private drawRock(width: number, height: number, size: number[]) {
    const { gl } = this;
    const target = this.target("rock", width, height, 1, gl.RGBA8);
    const of = `${width} ${height} ${size}`;
    if (of === this.rockOf) return target;
    this.rockOf = of;
    gl.disable(gl.BLEND);
    this.into(target);
    this.use("rock", { size });
    this.textures("rock", { noise: this.noise! });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return target;
  }

  private drawFire(i: number, ball: Fireball, pixels: number, sky: number[], sun: number[], side: number) {
    const { gl } = this;
    const target = this.target(`fire${i}`, pixels, pixels);
    gl.disable(gl.BLEND);
    this.into(target);
    const { age, life, seed } = ball;
    this.use("fire", { size: [1, 1], age, life, seed, sky_light: sky, sun_color: sun, sun_side: side });
    this.textures("fire", { volume: this.volume! });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return target;
  }

  private smaller(from: Target, to: Target, glowing: boolean) {
    const { gl } = this;
    this.into(to);
    // A quarter as large reads between four pixels, half as large between two
    const reach = from.width / to.width > 3 ? 1 : 0.5;
    this.use("smaller", { size: [1, 1], pixel: [reach / from.width, reach / from.height], glowing });
    this.textures("smaller", { picture: from.textures[0] });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
