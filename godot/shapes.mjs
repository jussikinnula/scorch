/**
 * Writes the shapes of the weapons in flight and the billows of the fire as pictures for this screen (issue 529), with
 * the web game's own code: client/projectileShapes.ts and client/components/fireFilm.ts.
 *
 *   node godot/shapes.mjs
 *
 * shapes.png is three pictures above each other: the colours, which way the surface faces with its gleam, and how much
 * it shines by itself. The light falls on them here, not in the picture. shapes.json tells where each shape is.
 */
import { Buffer } from "node:buffer";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { crc32, deflateSync } from "node:zlib";
import { createServer } from "vite";

/** How many pixels of the picture a pixel of the field is, and from how many points across each is taken. */
const SCALE = 8;
const FINE = 3;
const WIDTH = 1024;
const GAP = 8;

/** The bytes of a PNG with a number of channels: 1 is grey, 4 is with alpha. */
function png(width, height, channels, bytes) {
  const chunk = (name, data) => {
    const body = Buffer.concat([Buffer.from(name), data]);
    const [size, check] = [Buffer.alloc(4), Buffer.alloc(4)];
    size.writeUInt32BE(data.length);
    check.writeUInt32BE(crc32(body));
    return Buffer.concat([size, body, check]);
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, channels === 1 ? 0 : 6, 0, 0, 0], 8);
  const rows = Buffer.alloc((width * channels + 1) * height);
  for (let y = 0; y < height; y++) {
    rows.set(bytes.subarray(y * width * channels, (y + 1) * width * channels), y * (width * channels + 1) + 1);
  }
  const start = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const data = deflateSync(rows, { level: 9 });
  return Buffer.concat([start, chunk("IHDR", head), chunk("IDAT", data), chunk("IEND", Buffer.alloc(0))]);
}

/** A shape pointing to the right: for each pixel its colour and cover, its normal and gleam, and its glow. */
function paint({ back, ahead, half, parts }, phase) {
  const [left, top] = [Math.floor(-(back + 1) * SCALE), Math.floor(-(half + 1) * SCALE)];
  const [wide, high] = [Math.ceil((ahead + 1) * SCALE) - left, -2 * top];
  const layers = [0, 1, 2].map(() => new Uint8ClampedArray(wide * high * 4));
  for (let at = 0; at < wide * high; at++) {
    const sum = new Float64Array(8);
    let count = 0;
    for (let i = 0; i < FINE * FINE; i++) {
      const x = (left + (at % wide) + ((i % FINE) + 0.5) / FINE) / SCALE;
      const y = (top + Math.floor(at / wide) + (Math.floor(i / FINE) + 0.5) / FINE) / SCALE;
      const surface = parts.findLast((part) => part(x, y, phase))?.(x, y, phase);
      if (!surface) continue;
      const { nx, ny, color, gloss, glow } = surface;
      [...color, nx, ny, gloss, glow].forEach((value, k) => (sum[k] += value));
      count++;
    }
    if (count === 0) continue;
    const [r, g, b, nx, ny, gloss, glow] = sum.map((value) => value / count);
    const cover = (255 * count) / (FINE * FINE);
    layers[0].set([r, g, b, cover], at * 4);
    layers[1].set([127.5 + 127.5 * nx, 127.5 + 127.5 * ny, (255 * gloss) / 1.5, cover], at * 4);
    layers[2].set([255 * glow, 255 * glow, 255 * glow, cover], at * 4);
  }
  return { layers, wide, high, x: -left, y: -top };
}

const vite = await createServer({
  root: join(import.meta.dirname, ".."),
  logLevel: "error",
  server: { middlewareMode: true, hmr: false, ws: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom"
});
try {
  const { CASE, shapeOf } = await vite.ssrLoadModule("/client/projectileShapes.ts");
  const { billows, FUNKY_HUES } = await vite.ssrLoadModule("/client/components/fireFilm.ts");
  const { WEAPONS } = await vite.ssrLoadModule("/shared/weapons.ts");

  const shapes = new Map([["case", CASE]]);
  for (const { id, kind } of WEAPONS) {
    shapes.set(id, shapeOf(id));
    if (kind === "mirv") shapes.set(`${id}|warhead`, shapeOf(id, "warhead"));
  }
  FUNKY_HUES.forEach((_, part) => shapes.set(`part|${part}`, shapeOf("funky-bomb", { part })));

  // Side by side in rows
  const placed = [];
  const told = {};
  let [x, y, row] = [GAP, GAP, 0];
  for (const [name, shape] of shapes) {
    if (!shape) continue;
    const { half, tumbles = false, phases = 1, flame, light } = shape;
    const pictures = Array.from({ length: phases }, (_, i) => paint(shape, i / phases));
    const places = pictures.map((picture) => {
      if (x + picture.wide + GAP > WIDTH) [x, y, row] = [GAP, y + row + GAP, 0];
      placed.push({ picture, x, y });
      const place = [x, y, picture.wide, picture.high];
      x += picture.wide + GAP;
      row = Math.max(row, picture.high);
      return place;
    });
    told[name] = { places, point: [pictures[0].x, pictures[0].y], half, tumbles, flame, light };
  }
  const height = y + row + GAP;
  const all = new Uint8Array(WIDTH * height * 3 * 4);
  for (const { picture, x, y } of placed) {
    picture.layers.forEach((layer, k) => {
      for (let line = 0; line < picture.high; line++) {
        const from = line * picture.wide * 4;
        all.set(layer.subarray(from, from + picture.wide * 4), ((k * height + y + line) * WIDTH + x) * 4);
      }
    });
  }
  writeFileSync(join(import.meta.dirname, "shapes.png"), png(WIDTH, height * 3, 4, all));
  const lines = Object.entries(told).map(([name, shape]) => `  ${JSON.stringify(name)}: ${JSON.stringify(shape)}`);
  writeFileSync(
    join(import.meta.dirname, "shapes.json"),
    `{\n  "scale": ${SCALE},\n  "height": ${height},\n${lines.join(",\n")}\n}\n`
  );

  // The block of noise that the fire of the web game is made of, its layers one after another
  const block = billows();
  const size = Math.round(Math.cbrt(block.length));
  const grey = Uint8Array.from(block, (value) => Math.round(255 * Math.min(1, value)));
  writeFileSync(join(import.meta.dirname, "billows.png"), png(size, size * size, 1, grey));
  console.info(`${Object.keys(told).length} shapes on ${WIDTH}×${height * 3} pixels, billows of ${size}³`);
} finally {
  await vite.close();
}
