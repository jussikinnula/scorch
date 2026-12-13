import { describe, expect, it } from "vitest";

import { EXPLOSION_SCALES, SHOTS_INTERVAL } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import {
  BURN_TIME,
  DEATH_KINDS,
  deathShot,
  explosionTime,
  FALL_GRAVITY,
  fallSeconds,
  Shot,
  stepShots,
  STEPS_PER_SECOND
} from "../../shared/sim/shots";

import {
  arcOf,
  extendPartTrace,
  funkyArc,
  ballLook,
  showsExplosion,
  shotDot,
  FUNKY_COLORS,
  atEdge,
  FLAME_GROWTH,
  biteFlash,
  drainTanks,
  energyColour,
  dropPartTraces,
  eraseTraces,
  fallTanks,
  Shown,
  flameHeight,
  layoutField,
  LIGHTNING_COLOR,
  LIGHTNING_SLANT,
  LIGHTNING_SPLIT,
  LIGHTNING_STEP,
  lightningPath,
  lightningShown,
  lightningStrands,
  PLASMA_SIZE,
  plasmaClouds,
  plasmaColor,
  pulseBands,
  placeShots,
  pointOnField,
  burntShade,
  dirtOutline,
  deflectorBars,
  FIELD_FONT,
  labelLift,
  LABEL_GAP,
  RING_INSIDE,
  RING_MIDDLE,
  shieldRing,
  shieldLook,
  SHADED_BANDS,
  SHADED_COLORS,
  SHADED_PACE,
  shieldShade,
  SINK_MOST,
  sinkTanks,
  SLIDE_SPEED,
  smokeWisps,
  smoothedTop,
  SURFACE_SMOOTHING,
  sweepPartTraces,
  traceLines,
  Trace,
  traceLook,
  tracePoints,
  wrapText
} from "./Field";
import { SHIELD_RADIUS, TANK_HEIGHT, TANK_WIDTH, TURRET_LENGTH } from "../../shared/sim/field";

describe("layoutField", () => {
  const field = { width: 1280, height: 720 };

  it("fills a window of the shape of the field", () => {
    expect(layoutField(field, 1920, 1080)).toEqual({ scale: 1.5, left: 0, top: 0 });
  });

  it("is in the middle of a wider window, with the whole height", () => {
    expect(layoutField(field, 2000, 720)).toEqual({ scale: 1, left: 360, top: 0 });
  });

  it("is centered in a taller window, with the whole width", () => {
    expect(layoutField(field, 640, 1000)).toEqual({ scale: 0.5, left: 0, top: 320 });
  });
});

describe("pointOnField", () => {
  const field = { width: 1280, height: 720 };

  it("is the point of the field under a place of the canvas, in whole pixels of the field", () => {
    // A field at half its size in the middle of a taller canvas
    const layout = layoutField(field, 640, 1000);
    expect(pointOnField(field, layout, 0, 320)).toEqual({ x: 0, y: 0 });
    expect(pointOnField(field, layout, 100.2, 420.3)).toEqual({ x: 200, y: 201 });
    expect(pointOnField(field, layout, 640, 680)).toEqual({ x: 1280, y: 720 });
  });

  it("is nothing beside the field", () => {
    const layout = layoutField(field, 640, 1000);
    expect(pointOnField(field, layout, 100, 300)).toBeNull();
    expect(pointOnField(field, layout, 100, 700)).toBeNull();
    expect(pointOnField(field, layoutField(field, 2000, 720), 300, 100)).toBeNull();
  });
});

describe("wrapText", () => {
  /** Lines of at most ten characters. */
  const fits = (line: string) => line.length <= 10;

  it("keeps a short text on one line", () => {
    expect(wrapText("Eat this!", fits)).toEqual(["Eat this!"]);
  });

  it("breaks a long text between words", () => {
    expect(wrapText("one two three four five", fits)).toEqual(["one two", "three four", "five"]);
  });

  it("cuts a word that is too long for a line", () => {
    expect(wrapText("aaaaaaaaaaaaaaaaaaaaaaaaa b", fits)).toEqual(["aaaaaaaaaa", "aaaaaaaaaa", "aaaaa b"]);
  });
});

describe("placeShots", () => {
  const previous = [{ id: 1, owner: 0, weapon: "baby-missile", x: 100, y: 200 }];
  const shots = [
    { id: 1, owner: 0, weapon: "baby-missile", x: 130, y: 180 },
    { id: 2, owner: 1, weapon: "baby-missile", x: 500, y: 500 }
  ];

  it("puts a projectile on the way from where it was to where it is", () => {
    // The places are told every 50 milliseconds
    expect(placeShots({ shots, previous, at: 1000 }, 1000)[0]).toMatchObject({ x: 100, y: 200 });
    expect(placeShots({ shots, previous, at: 1000 }, 1025)[0]).toMatchObject({ x: 115, y: 190 });
    expect(placeShots({ shots, previous, at: 1000 }, 1050)[0]).toMatchObject({ x: 130, y: 180 });
  });

  it("does not put a projectile past where it is known to be", () => {
    expect(placeShots({ shots, previous, at: 1000 }, 5000)[0]).toMatchObject({ x: 130, y: 180 });
  });

  it("puts a new projectile where it is", () => {
    expect(placeShots({ shots, previous, at: 1000 }, 1025)[1]).toEqual(shots[1]);
  });
});

describe("atEdge", () => {
  it("shows a projectile that is outside the field on its edge", () => {
    expect(atEdge({ x: 300, y: 200 })).toBeNull();
    // Above the field: on the top edge, straight below
    expect(atEdge({ x: 300, y: -500 })).toEqual({ x: 300, y: 2 });
    // Past a side: on that side, at its height
    expect(atEdge({ x: -80, y: 400 })).toEqual({ x: 2, y: 400 });
    expect(atEdge({ x: 1400, y: 400 })).toEqual({ x: 1278, y: 400 });
    // Past a corner: in the corner
    expect(atEdge({ x: 1400, y: -30 })).toEqual({ x: 1278, y: 2 });
    // The edge is that of the field in play: a huge one is wider, a small one narrower
    expect(atEdge({ x: 1400, y: 400 }, 2, 1600)).toBeNull();
    expect(atEdge({ x: 700, y: 100 }, 2, 640)).toEqual({ x: 638, y: 100 });
  });
});

describe("fallTanks", () => {
  const tank = { id: 0, x: 100, y: 500, angle: 45, power: 500, energy: 100, shield: 0, shieldMax: 0 };

  it("shows a tank whose ground went on its way down, until it lands", () => {
    const shown = new Map<number, { x: number; y: number; speed: number }>();
    expect(fallTanks([tank], shown, 0.016)[0].y).toBe(500);

    // The server says the tank is 60 pixels lower: it is drawn falling there
    const lower = { ...tank, y: 560 };
    const first = fallTanks([lower], shown, 0.05)[0].y;
    expect(first).toBeGreaterThan(500);
    expect(first).toBeLessThan(510);
    const second = fallTanks([lower], shown, 0.05)[0].y;
    expect(second - first).toBeGreaterThan(first - 500);
    let y = second;
    for (let frame = 0; frame < 40; frame++) y = fallTanks([lower], shown, 0.05)[0].y;
    expect(y).toBe(560);
  });

  it("brings a tank whose parachute opened down at a steady speed, in twice the time, under the parachute", () => {
    const shown = new Map<number, Shown>();
    fallTanks([tank], shown, 0.016);
    const lower = { ...tank, y: 560 };
    // The parachute was told, but the tanks drawn are still those from before: it waits for the fall
    const parachutes = new Map([[0, 560]]);
    expect(fallTanks([tank], shown, 0.016, undefined, parachutes)[0].y).toBe(500);
    expect(parachutes.size).toBe(1);

    const time = fallSeconds(60, true);
    expect(time).toBeCloseTo(2 * Math.sqrt(120 / FALL_GRAVITY));
    const first = fallTanks([lower], shown, time / 10, undefined, parachutes)[0].y;
    expect(parachutes.size).toBe(0);
    expect(first).toBeCloseTo(506);
    expect(shown.get(0)).toMatchObject({ open: true });
    const second = fallTanks([lower], shown, time / 10, undefined, parachutes)[0].y;
    expect(second - first).toBeCloseTo(first - 500);
    let y = second;
    for (let frame = 0; frame < 7; frame++) y = fallTanks([lower], shown, time / 10, undefined, parachutes)[0].y;
    expect(y).toBeCloseTo(554);
    expect(shown.get(0)?.open).toBe(true);
    // Down: the parachute is gone, and the next fall is without one
    expect(fallTanks([lower], shown, time / 5, undefined, parachutes)[0].y).toBe(560);
    expect(shown.get(0)).toEqual({ x: 100, y: 560, speed: 0 });
    const again = fallTanks([{ ...tank, y: 620 }], shown, 0.05, undefined, parachutes)[0].y;
    expect(again - 560).toBeCloseTo(FALL_GRAVITY * 0.05 * 0.05);
    expect(shown.get(0)?.open).toBeUndefined();
  });

  it("puts a tank at once where it is in a new round, and when it is higher than it was shown", () => {
    const shown = new Map<number, { x: number; y: number; speed: number }>();
    fallTanks([tank], shown, 0.016);
    expect(fallTanks([{ ...tank, x: 700, y: 650 }], shown, 0.016)[0]).toMatchObject({ x: 700, y: 650 });
    expect(fallTanks([{ ...tank, x: 700, y: 600 }], shown, 0.016)[0].y).toBe(600);
  });

  it("shows a tank that slipped sliding down along the ground, and not at once where it stops", () => {
    // A slope from x 100 down to the right, to level ground at 660 from x 260 on
    const terrain = Array.from({ length: 400 }, (_, x) => [Math.min(500 + Math.max(0, x - 100), 660), 720]);
    const ground = { terrain, height: 720 };
    const shown = new Map<number, { x: number; y: number; speed: number }>();
    fallTanks([tank], shown, 0.016, ground);

    const slipped = { ...tank, x: 300, y: 660 };
    const path: { x: number; y: number }[] = [];
    for (let frame = 0; frame < 120; frame++) path.push(fallTanks([slipped], shown, 0.016, ground)[0]);
    // It goes a little at a time, never into the ground, and gets there
    for (let i = 1; i < path.length; i++) {
      expect(Math.abs(path[i].x - path[i - 1].x)).toBeLessThanOrEqual(SLIDE_SPEED * 0.016 + 1e-9);
      expect(path[i].y).toBeGreaterThanOrEqual(path[i - 1].y);
      const under = terrain.slice(Math.round(path[i].x - TANK_WIDTH / 2), Math.round(path[i].x + TANK_WIDTH / 2) + 1);
      expect(path[i].y).toBeLessThanOrEqual(Math.min(...under.map((column) => column[0])));
    }
    expect(path[0].x).toBeLessThan(110);
    expect(path.at(-1)).toMatchObject({ x: 300, y: 660 });
  });
});

describe("sinkTanks", () => {
  const tank = { id: 0, x: 100, y: 500, angle: 45, power: 500, energy: 100, shield: 0, shieldMax: 0 };
  const ground = (top: (x: number) => number) => ({
    terrain: Array.from({ length: 200 }, (_, x) => [top(x), 720]),
    height: 720
  });

  it("draws a tank on level ground where it stands", () => {
    expect(
      sinkTanks(
        [tank],
        ground(() => 500)
      )[0]
    ).toBe(tank);
  });

  it("draws a tank down on the lower side of uneven ground, but not into a hole", () => {
    // Higher on the left under the tank, three pixels lower on the right
    expect(
      sinkTanks(
        [tank],
        ground((x) => (x < 100 ? 500 : 503))
      )[0].y
    ).toBe(503);
    // A deep hole under it: down by SINK_MOST at most
    expect(
      sinkTanks(
        [tank],
        ground((x) => (x === 105 ? 700 : 500))
      )[0].y
    ).toBe(500 + SINK_MOST);
  });
});

describe("eraseTraces", () => {
  const line = (points: [number, number][]) => ({ owner: 0, smoke: true, points: points.map(([x, y]) => ({ x, y })) });

  it("takes away the points an explosion covers, and the trace goes on after a gap", () => {
    const traces = new Map([
      [
        1,
        line([
          [0, 100],
          [40, 100],
          [80, 100],
          [120, 100],
          [160, 100]
        ])
      ]
    ]);
    eraseTraces(traces, 80, 100, 20);
    expect(traces.get(1)!.points).toEqual([
      { x: 0, y: 100 },
      { x: 40, y: 100 },
      { x: 120, y: 100, gap: true },
      { x: 160, y: 100 }
    ]);
  });

  it("cuts the line between two points that goes through an explosion, and leaves the traces it does not reach", () => {
    const traces = new Map([
      [
        1,
        line([
          [0, 100],
          [200, 100]
        ])
      ],
      [
        2,
        line([
          [0, 300],
          [200, 300]
        ])
      ]
    ]);
    eraseTraces(traces, 100, 105, 20);
    expect(traces.get(1)!.points).toEqual([
      { x: 0, y: 100 },
      { x: 200, y: 100, gap: true }
    ]);
    expect(traces.get(2)!.points).toEqual([
      { x: 0, y: 300 },
      { x: 200, y: 300 }
    ]);
  });

  it("forgets a trace that is all gone", () => {
    const traces = new Map([
      [
        1,
        line([
          [95, 100],
          [105, 100]
        ])
      ]
    ]);
    eraseTraces(traces, 100, 100, 20);
    expect(traces.has(1)).toBe(false);
  });

  it("takes away the traces of all thrown bombs at once, and leaves the others", () => {
    const traces = new Map<number, Trace>([
      [1, { owner: 0, part: 0, points: [{ x: 0, y: 0 }] }],
      [2, { owner: 0, points: [{ x: 0, y: 0 }] }],
      [3, { owner: 1, part: 4, points: [{ x: 9, y: 9 }] }]
    ]);
    dropPartTraces(traces);
    expect([...traces.keys()]).toEqual([2]);
  });

  it("leaves the traces of thrown bombs whole under the explosion of a thrown bomb, and not under others", () => {
    const arc = () => ({
      owner: 0,
      part: 1,
      points: [
        { x: 60, y: 60 },
        { x: 80, y: 90 },
        { x: 100, y: 100 }
      ]
    });
    const shot = () => ({
      owner: 0,
      points: [
        { x: 60, y: 100 },
        { x: 100, y: 100 }
      ]
    });
    const traces = new Map<number, Trace>([
      [1, arc()],
      [2, shot()]
    ]);
    // The ball of a bomb where it came down: its own trace is seen to there, that of a shot is blown away
    eraseTraces(traces, 100, 100, 20, true);
    expect(traces.get(1)).toEqual(arc());
    expect(traces.get(2)!.points).toEqual([{ x: 60, y: 100 }]);
    // Any other explosion blows away what it covers of a trace of a bomb too
    eraseTraces(traces, 100, 100, 20);
    expect(traces.get(1)!.points).toEqual([
      { x: 60, y: 60 },
      { x: 80, y: 90 }
    ]);
  });
});

describe("traceLines", () => {
  it("joins the points of a trace into one line, and starts a new one after a gap", () => {
    const points = [
      { x: 0, y: 0 },
      { x: 10, y: 5 },
      { x: 20, y: 8 },
      { x: 60, y: 8, gap: true },
      { x: 70, y: 12 }
    ];
    expect(traceLines(points)).toEqual([points.slice(0, 3), points.slice(3)]);
    expect(traceLines([])).toEqual([]);
  });
});

describe("traceLook", () => {
  it("draws the trace of a shot as a thin solid line, and only smoke as a thick one that shows through", () => {
    expect(traceLook({ owner: 1 }, 1)).toMatchObject({ width: 2, alpha: 1 });
    // On a big screen a pixel of the original is more than two of the field
    expect(traceLook({ owner: 1 }, 3)).toMatchObject({ width: 3, alpha: 1 });
    expect(traceLook({ owner: 1, smoke: true }, 1)).toMatchObject({ width: 5, alpha: 0.55 });
    expect(traceLook({ owner: 1, part: 2 }, 1)).toMatchObject({ width: 2, alpha: 1 });
    expect(traceLook({ owner: 1 }, 1).color).toBe(traceLook({ owner: 1, smoke: true }, 1).color);
  });
});

describe("sweepPartTraces", () => {
  const point = [{ x: 100, y: 100 }];
  const setup = () => ({
    explosions: [] as { x: number; y: number; radius: number; weapon: string; part?: number; at: number }[],
    traces: new Map<number, Trace>([
      [1, { owner: 1, part: 0, points: point }],
      [2, { owner: 1, part: 1, points: point }],
      [9, { owner: 1, points: point }]
    ])
  });

  it("keeps the traces of all the thrown bombs in the air while any of them flies or explodes", () => {
    const action = setup();
    sweepPartTraces(action, [{ id: 1 }, { id: 2 }], 0);
    // The first bomb went off long ago, the second still flies: the trace of the first stays too
    action.explosions.push({ x: 100, y: 100, radius: 20, weapon: "funky-bomb", part: 0, at: 1000 });
    sweepPartTraces(action, [{ id: 2 }], 1000);
    sweepPartTraces(action, [{ id: 2 }], 9000);
    expect([...action.traces.keys()]).toEqual([1, 2, 9]);
    // The second has gone off, and its explosion is still shown
    action.explosions.push({ x: 200, y: 100, radius: 20, weapon: "funky-bomb", part: 1, at: 9100 });
    sweepPartTraces(action, [], 9100);
    sweepPartTraces(action, [], 9100 + explosionTime(20, "funky-bomb") - 1);
    expect([...action.traces.keys()]).toEqual([1, 2, 9]);
  });

  it("takes them away together when the last explosion is over, and leaves the other traces", () => {
    const action = setup();
    sweepPartTraces(action, [{ id: 1 }, { id: 2 }], 0);
    action.explosions.push({ x: 200, y: 100, radius: 20, weapon: "funky-bomb", part: 1, at: 1000 });
    sweepPartTraces(action, [], 1000);
    sweepPartTraces(action, [], 1000 + explosionTime(20, "funky-bomb") + 1);
    expect([...action.traces.keys()]).toEqual([9]);
  });

  it("waits a moment for the explosion of a bomb that is just gone", () => {
    const action = setup();
    sweepPartTraces(action, [{ id: 1 }, { id: 2 }], 0);
    sweepPartTraces(action, [], 1000);
    sweepPartTraces(action, [], 1100);
    expect(action.traces.has(1)).toBe(true);
  });
});

describe("shotDot", () => {
  it("draws a projectile as a dot by the Bomb Icon: big, half of it for small, and not at all for invisible", () => {
    expect(shotDot("big", false, 1)).toBe(3);
    expect(shotDot("small", false, 1)).toBe(1.5);
    expect(shotDot("invisible", false, 1)).toBeNull();
    // A tracer is only a light, smaller than what does harm
    expect(shotDot("big", true, 1)).toBe(1.5);
    // On a big screen a dot is never smaller than a pixel of the original is there
    expect(shotDot("big", false, 4)).toBe(4);
    expect(shotDot("small", false, 4)).toBe(2);
  });
});

describe("tracePoints", () => {
  const points = [
    { x: 100, y: 200 },
    { x: 130, y: 180 },
    { x: 160, y: 170 }
  ];

  it("ends the trace of a projectile that flies where the projectile is drawn, not ahead of it", () => {
    expect(tracePoints({ points }, { x: 140, y: 176 })).toEqual([points[0], points[1], { x: 140, y: 176 }]);
  });

  it("is all the places that were told once the projectile is gone", () => {
    expect(tracePoints({ points }, undefined)).toEqual(points);
  });
});

describe("the trace of a bomb that a weapon threw", () => {
  /** A place on the parabola of a bomb thrown from (100, 300). */
  const at = (x: number) => ({ x, y: 300 - 4 * (x - 100) + 0.05 * (x - 100) ** 2 });

  it("is the arc through the few places the bomb was told at", () => {
    const arc = arcOf([at(100), at(112), at(131), at(160)])!;
    // From the first place to the last, in pieces of a few pixels, each of them on the parabola
    expect(arc[0]).toEqual({ x: 100, y: 300 });
    expect(arc[arc.length - 1].x).toBeCloseTo(160);
    expect(arc.length).toBeGreaterThanOrEqual(16);
    for (const point of arc) expect(point.y).toBeCloseTo(at(point.x).y, 6);
    // Also for a bomb that is thrown to the left
    const left = arcOf([at(100), at(88), at(69), at(40)].map((point) => ({ x: 200 - point.x, y: point.y })))!;
    expect(left[left.length - 1].x).toBeCloseTo(160);
  });

  it("is not an arc when the places are too few, above one another or not on one", () => {
    expect(arcOf([at(100), at(160)])).toBeNull();
    expect(arcOf([at(100), { x: 100, y: 250 }, { x: 100, y: 300 }])).toBeNull();
    // It went off a wall and came back
    expect(arcOf([at(100), at(130), at(120), at(160)])).toBeNull();
    // It flew through dirt, which slowed it down
    expect(arcOf([at(100), at(120), { x: 140, y: at(140).y + 30 }, at(160)])).toBeNull();
  });

  it("grows by each place the bomb is told at, and ends where the bomb went off", () => {
    const trace: Trace = { owner: 0, part: 0, points: [at(100)] };
    extendPartTrace(trace, at(125));
    // Two places are a line
    expect(trace.points).toEqual([at(100), at(125)]);
    extendPartTrace(trace, at(150));
    extendPartTrace(trace, at(163));
    expect(trace.told).toEqual([at(100), at(125), at(150), at(163)]);
    expect(trace.points.length).toBeGreaterThan(10);
    expect(trace.points[trace.points.length - 1].x).toBeCloseTo(163);
    // While the bomb flies its trace is the arc up to where the bomb is drawn
    const shown = tracePoints(trace, at(140));
    expect(shown[shown.length - 1]).toEqual(at(140));
    expect(shown.slice(0, -1).every((point) => point.x <= 140)).toBe(true);
    expect(shown.length).toBeGreaterThan(8);
  });
});

describe("shieldShade", () => {
  it("is white for a whole shield, and a darker grey the less of it is left", () => {
    expect(shieldShade(100, 100)).toBe(255);
    expect(shieldShade(200, 200)).toBe(255);
    expect(shieldShade(50, 100)).toBeLessThan(shieldShade(75, 100));
    expect(shieldShade(1, 100)).toBeLessThan(60);
    expect(shieldShade(1, 100)).toBeGreaterThan(0);
  });
});

describe("the look of a shield", () => {
  it("is a thin ring for a Shield and a Force Shield, a thick one for a Heavy Shield and a Super Mag, and bars for a Mag Deflector", () => {
    expect(shieldLook({ shieldMax: 100 })).toEqual({ shape: "ring", thick: 1, color: [255, 255, 255] });
    expect(shieldLook({ shieldMax: 150, deflects: true })).toEqual({ shape: "ring", thick: 1, color: [255, 93, 255] });
    expect(shieldLook({ shieldMax: 200 })).toEqual({ shape: "ring", thick: 2, color: [255, 255, 255] });
    expect(shieldLook({ shieldMax: 200, repels: 2.6, laserproof: true })).toMatchObject({ shape: "ring", thick: 2 });
    expect(shieldLook({ shieldMax: 50, repels: 1.6 })).toEqual({ shape: "bars", thick: 1, color: [255, 255, 93] });
  });

  it("is a smooth ring around a point a little over the middle of the body of the tank, and only in the sky", () => {
    const look = shieldLook({ shieldMax: 100 });
    // Flat ground at 600, and a cliff from 715 to the right that reaches up to 580
    const terrain = Array.from({ length: 1280 }, (_, x) => [x >= 715 ? 580 : 600, 720]);
    const ring = shieldRing({ x: 700, y: 600 }, look, terrain);
    // A line a pixel of the original thick, with the tank low in it, smaller than the shield of the simulation
    expect(ring.middle).toEqual({ x: 700, y: 600 - RING_MIDDLE });
    expect(RING_MIDDLE).toBeGreaterThan(TANK_HEIGHT / 2);
    expect(ring.width).toBe(2);
    expect(ring.radius - ring.width / 2).toBe(RING_INSIDE);
    expect(ring.radius).toBeLessThan(SHIELD_RADIUS);
    // The corners of the body are well inside it
    expect(Math.hypot(TANK_WIDTH / 2, RING_MIDDLE)).toBeLessThan(RING_INSIDE - 5);
    const points = ring.arcs.flatMap(({ from, to }) =>
      Array.from({ length: 20 }, (_, i) => from + ((to - from) * i) / 19).map((angle) => [
        ring.middle.x + Math.cos(angle) * ring.radius,
        ring.middle.y + Math.sin(angle) * ring.radius
      ])
    );
    // The top of the ring is there, and nothing of it is in the ground or in the cliff
    const top = (3 * Math.PI) / 2;
    expect(
      ring.arcs.some(({ from, to }) => [top, top - 2 * Math.PI].some((angle) => from <= angle && angle <= to))
    ).toBe(true);
    expect(points.every(([, y]) => y <= 601)).toBe(true);
    expect(points.some(([x, y]) => x >= 716 && y >= 582)).toBe(false);
    expect(points.some(([x]) => x >= 716)).toBe(true);
    // With no dirt around it is one whole circle
    const sky = Array.from({ length: 1280 }, () => [719, 720]);
    const whole = shieldRing({ x: 700, y: 600 }, look, sky).arcs;
    expect(whole).toHaveLength(1);
    expect(whole[0].to - whole[0].from).toBeCloseTo(2 * Math.PI);
  });

  it("over the ground is one arc, also where it runs over the right of the ring", () => {
    const terrain = Array.from({ length: 1280 }, () => [600, 720]);
    const arcs = shieldRing({ x: 700, y: 600 }, shieldLook({ shieldMax: 100 }), terrain).arcs;
    expect(arcs).toHaveLength(1);
    // From the ground on the right, over the top, to the ground on the left: more than half of the circle, as its
    // middle is over the ground, up to a piece of it
    const radius = RING_INSIDE + 1;
    const half = Math.PI + 2 * Math.asin(RING_MIDDLE / radius);
    expect(arcs[0].to - arcs[0].from).toBeGreaterThan(half - 0.1);
    expect(arcs[0].to - arcs[0].from).toBeLessThan(half + 0.1);
    expect(Math.sin((arcs[0].from + arcs[0].to) / 2)).toBeCloseTo(-1);
  });

  it("is drawn two pixels clear of the tip of the turret, standing straight up", () => {
    // The turret turns around the top of the body, over the middle of the ring; it is 3 thick, with a round end
    expect(RING_INSIDE - (TANK_HEIGHT - RING_MIDDLE + TURRET_LENGTH + 1.5)).toBe(2);
  });

  it("lifts the name and the energy bar over the ring, as clear of it as of the turret", () => {
    const none = labelLift({ shield: 0, shieldMax: 0 }, false);
    // The bar stands clear of the tip of the turret, not almost on it
    expect(none).toBe(TANK_HEIGHT + TURRET_LENGTH + LABEL_GAP);
    // The bar is 3 high: its bottom is as far over the top of the ring as it is over the tip of the turret
    const clear = none + 3 - (TANK_HEIGHT + TURRET_LENGTH + 1.5);
    const thin = labelLift({ shield: 100, shieldMax: 100 }, false);
    expect(thin + 3 - (RING_MIDDLE + RING_INSIDE + 2)).toBe(clear);
    expect(labelLift({ shield: 200, shieldMax: 200 }, false)).toBe(thin + 2);
    // The bars of a Mag Deflector are under the turret, and lift nothing
    expect(labelLift({ shield: 50, shieldMax: 50, repels: 1.6 }, false)).toBe(none);
    expect(labelLift({ shield: 100, shieldMax: 100 }, true)).toBeGreaterThanOrEqual(
      labelLift({ shield: 0, shieldMax: 0 }, true)
    );
  });

  it("is thicker for a Heavy Shield, and grows outwards", () => {
    const sky = Array.from({ length: 1280 }, () => [719, 720]);
    const thin = shieldRing({ x: 700, y: 600 }, shieldLook({ shieldMax: 100 }), sky);
    const thick = shieldRing({ x: 700, y: 600 }, shieldLook({ shieldMax: 200 }), sky);
    expect(thick.width).toBe(4);
    expect(thick.radius - thick.width / 2).toBe(thin.radius - thin.width / 2);
  });

  it("is two bars over the tank for a Mag Deflector, each with its ends a pixel of the original lower", () => {
    const bars = deflectorBars({ x: 700, y: 600, width: 28 });
    expect(bars).toHaveLength(2);
    for (const bar of bars) {
      const [left, , , right] = bar;
      // As wide as the tank, a pixel short at each end, and the same on each side
      expect(right[0] - 700).toBe(700 - left[0]);
      expect(right[0] - left[0]).toBe(26);
      expect(left[1] - bar[1][1]).toBe(2);
      expect(right[1]).toBe(left[1]);
    }
    // The lower bar stands clear of the top of the tank: its ends are 5 pixels over it
    expect(Math.max(...bars.flat().map(([, y]) => y))).toBe(600 - TANK_HEIGHT - 5);
  });
});

describe("the burnt dirt", () => {
  it("is speckled in five darker shades, the same on every drawing, with some of it left as it was", () => {
    const shades = Array.from({ length: 4000 }, (_, i) => burntShade(2 * (i % 40), 2 * Math.floor(i / 40)));
    const count = (shade: number) => shades.filter((value) => value === shade).length;
    // About three of four are darkened, in shades from 1, the darkest, to 5
    expect(count(0) / shades.length).toBeGreaterThan(0.2);
    expect(count(0) / shades.length).toBeLessThan(0.3);
    for (let shade = 1; shade <= 5; shade++) expect(count(shade)).toBeGreaterThan(400);
    expect(shades.every((shade) => Number.isInteger(shade) && shade >= 0 && shade <= 5)).toBe(true);
    expect(burntShade(611, 333)).toBe(burntShade(611, 333));
    // A speckle is a pixel of the original, two of the field each way
    expect(burntShade(610, 332)).toBe(burntShade(611, 333));
  });
});

describe("flameHeight", () => {
  it("stands higher where what burns lies deeper, and is none where nothing lies", () => {
    expect(flameHeight(0, 10, 1000, 0.5)).toBe(0);
    const heights = (depth: number) =>
      Array.from({ length: 50 }, (_, tick) => flameHeight(depth, 10, tick * 16, 0.5)).reduce((a, b) => a + b) / 50;
    expect(heights(10)).toBeGreaterThan(heights(2) * 2);
    expect(heights(1)).toBeGreaterThan(3);
  });

  it("rises at the start and goes out at the end of its time, as in the original", () => {
    // It burns for about 0.9 s in the original, its flames at their full height after about 0.2 s
    expect(BURN_TIME).toBeGreaterThanOrEqual(800);
    expect(BURN_TIME).toBeLessThanOrEqual(1000);
    expect(flameHeight(10, 10, 1000, 0)).toBe(0);
    expect(flameHeight(10, 10, 1000, 50 / BURN_TIME)).toBeLessThan(flameHeight(10, 10, 1000, 0.5) / 2);
    expect(flameHeight(10, 10, 1000, FLAME_GROWTH / BURN_TIME)).toBeCloseTo(flameHeight(10, 10, 1000, 0.5), 5);
    expect(flameHeight(10, 10, 1000, 0.97)).toBeLessThan(flameHeight(10, 10, 1000, 0.5) / 2);
    expect(flameHeight(10, 10, 1000, 1)).toBe(0);
  });
});

describe("flameHeight over a fire", () => {
  it("changes smoothly from a column to the next", () => {
    for (let x = 100; x < 400; x++) {
      expect(Math.abs(flameHeight(10, x + 1, 5000, 0.5) - flameHeight(10, x, 5000, 0.5))).toBeLessThan(9);
    }
  });

  it("lets each tongue move in its own time: the fire does not rise and fall as one", () => {
    // When each of a row of columns is at its highest, over a few seconds
    const highest = (x: number) => {
      let [best, at] = [0, 0];
      for (let now = 0; now < 4000; now += 20) {
        const flame = flameHeight(10, x, now, 0.5);
        if (flame > best) [best, at] = [flame, now];
      }
      return at;
    };
    const moments = [106, 119, 132, 145, 158, 171, 184].map(highest);
    expect(new Set(moments).size).toBeGreaterThan(4);
  });
});

describe("smokeWisps", () => {
  it("rise from places along the fire, grow and thin out, and start again", () => {
    const wisps = smokeWisps(300, 260, 5000);
    expect(wisps.length).toBeGreaterThan(6);
    expect(wisps.length).toBeLessThan(14);
    for (const wisp of wisps) {
      expect(wisp.rise).toBeGreaterThanOrEqual(0);
      expect(wisp.rise).toBeLessThan(70);
      expect(wisp.thickness).toBeGreaterThan(0);
      expect(wisp.thickness).toBeLessThanOrEqual(0.3);
    }
    // Not all at the same height: each has a pace of its own
    expect(new Set(wisps.map((wisp) => Math.round(wisp.rise / 10))).size).toBeGreaterThan(2);
    // The same wisp a little later is higher, larger and thinner, until it starts again
    const later = smokeWisps(300, 260, 5100);
    const risen = wisps.filter((wisp, index) => later[index].rise > wisp.rise);
    expect(risen.length).toBeGreaterThan(wisps.length / 2);
    for (const wisp of risen) expect(later[wisps.indexOf(wisp)].radius).toBeGreaterThan(wisp.radius);
  });

  it("has none where there is no fire", () => {
    expect(smokeWisps(300, 0, 5000)).toEqual([]);
  });
});

describe("the plasma", () => {
  it("has clouds that are the same every time, of all values, and smooth from a pixel to the next", () => {
    const clouds = plasmaClouds();
    expect(clouds).toHaveLength(PLASMA_SIZE * PLASMA_SIZE);
    expect(plasmaClouds()).toEqual(clouds);
    expect(Math.max(...clouds) - Math.min(...clouds)).toBeGreaterThan(150);
    for (let i = 1; i < PLASMA_SIZE; i++) expect(Math.abs(clouds[i] - clouds[i - 1])).toBeLessThan(40);
  });

  it("is red and black, and its colours run with the time", () => {
    const colors = Array.from({ length: 256 }, (_, value) => plasmaColor(value, 0));
    // Black veins and bright red patches, and never green or blue
    expect(Math.min(...colors.map(([red]) => red))).toBeLessThan(20);
    expect(Math.max(...colors.map(([red]) => red))).toBe(255);
    for (const [red, green, blue] of colors) {
      expect(green).toBeLessThanOrEqual(Math.max(red, 70));
      expect(blue).toBeLessThanOrEqual(30);
    }
    // A moment later each value has the colour that another one had
    expect(plasmaColor(100, 500)).toEqual(plasmaColor(150, 0));
    expect(plasmaColor(100, 500)).not.toEqual(plasmaColor(100, 0));
  });
});

describe("lightningPath", () => {
  const strike = { x1: 400, y1: 0, x2: 400, y2: 500 };

  it("goes from the top of the field to where it strikes, in one piece and always downwards", () => {
    const path = lightningPath(strike);
    expect(path[0]).toEqual({ x: 400, y: 0 });
    expect(path.at(-1)).toEqual({ x: 400, y: 500 });
    for (let i = 1; i < path.length; i++) {
      const down = path[i].y - path[i - 1].y;
      expect(down).toBeGreaterThanOrEqual(LIGHTNING_STEP[0]);
      // The last step also takes what would have been left of the way
      expect(down).toBeLessThanOrEqual(LIGHTNING_STEP[0] + LIGHTNING_STEP[1]);
    }
  });

  it("zigzags in steps to either side, and stays near the line straight down", () => {
    const path = lightningPath(strike);
    const steps = path
      .slice(1)
      .map((point, index) => ({ aside: point.x - path[index].x, down: point.y - path[index].y }));
    expect(steps.length).toBeGreaterThan(5);
    expect(steps.some((step) => step.aside < 0)).toBe(true);
    expect(steps.some((step) => step.aside > 0)).toBe(true);
    // Steeper than it is slanted, even with what is taken from each step to end where it strikes
    for (const step of steps.slice(0, -1)) expect(Math.abs(step.aside)).toBeLessThan(2 * LIGHTNING_SLANT * step.down);
    for (const point of path) expect(Math.abs(point.x - 400)).toBeLessThan(80);
  });

  it("is the same every time for one strike, and another for another strike", () => {
    expect(lightningPath(strike)).toEqual(lightningPath({ ...strike }));
    const other = lightningPath({ x1: 700, y1: 0, x2: 700, y2: 500 });
    expect(other.map((point) => point.x - 700)).not.toEqual(lightningPath(strike).map((point) => point.x - 400));
  });

  it("is a line of two points when the strike is very short", () => {
    expect(lightningPath({ x1: 10, y1: 0, x2: 10, y2: 2 })).toEqual([
      { x: 10, y: 0 },
      { x: 10, y: 2 }
    ]);
    expect(lightningPath({ x1: 10, y1: 0, x2: 10, y2: 0 })).toEqual([
      { x: 10, y: 0 },
      { x: 10, y: 0 }
    ]);
  });
});

describe("lightningStrands", () => {
  const strike = { x1: 400, y1: 0, x2: 400, y2: 500 };

  it("is the bolt itself and strands that leave it lower down and meet it where it strikes", () => {
    const [bolt, ...others] = lightningStrands(strike);
    expect(bolt).toEqual(lightningPath(strike));
    expect(others.length).toBeGreaterThan(0);
    for (const strand of others) {
      // It leaves the bolt at one of its corners, not above where the bolt frays, and ends where the bolt does
      expect(bolt).toContainEqual(strand[0]);
      expect(strand[0].y).toBeGreaterThanOrEqual(500 * LIGHTNING_SPLIT);
      expect(strand.at(-1)).toEqual({ x: 400, y: 500 });
      expect(strand.length).toBeGreaterThan(2);
      // In between it goes its own way, beside the bolt
      expect(strand.slice(1, -1).some((point) => !bolt.some((corner) => corner.x === point.x))).toBe(true);
      for (let i = 1; i < strand.length; i++) expect(strand[i].y).toBeGreaterThan(strand[i - 1].y);
    }
    expect(lightningStrands(strike)).toEqual(lightningStrands({ ...strike }));
  });

  it("is only the bolt when the strike is short", () => {
    expect(lightningStrands({ x1: 10, y1: 0, x2: 10, y2: 30 })).toEqual([
      lightningPath({ x1: 10, y1: 0, x2: 10, y2: 30 })
    ]);
  });
});

describe("LIGHTNING_COLOR", () => {
  it("is the yellow measured in the original", () => {
    expect(LIGHTNING_COLOR).toBe("#ffff28");
  });
});

describe("lightningShown", () => {
  it("grows from the top down, is whole for a while, and goes from the top down", () => {
    expect(lightningShown(0)).toEqual([0, 0]);
    const growing = lightningShown(0.05);
    expect(growing[0]).toBe(0);
    expect(growing[1]).toBeGreaterThan(0);
    expect(growing[1]).toBeLessThan(1);
    expect(lightningShown(0.4)).toEqual([0, 1]);
    const going = lightningShown(0.9);
    expect(going[0]).toBeGreaterThan(0);
    expect(going[0]).toBeLessThan(1);
    expect(going[1]).toBe(1);
    expect(lightningShown(1)).toEqual([1, 1]);
  });
});

describe("pulseBands", () => {
  const colors = ["red", "yellow", "green", "blue"];

  it("fills a ball with bands of colour from the outside in, the outermost as large as the ball", () => {
    const bands = pulseBands(40, 1000, colors);
    expect(bands[0].radius).toBe(40);
    for (let i = 1; i < bands.length; i++) {
      expect(bands[i].radius).toBeLessThan(bands[i - 1].radius);
      expect(bands[i].color).not.toBe(bands[i - 1].color);
    }
    expect(new Set(bands.map((band) => band.color)).size).toBe(colors.length);
  });

  it("runs the colours outwards as the time passes, and starts each ball from a colour of its own", () => {
    const before = pulseBands(40, 1200, colors);
    const after = pulseBands(40, 1260, colors);
    for (let i = 1; i < before.length; i++) expect(after[i - 1].color).toBe(before[i].color);
    expect(pulseBands(40, 1210, colors)).toEqual(before);
    expect(pulseBands(40, 1200, colors, 1)).not.toEqual(before);
  });

  it("has bands of the width and the pace it is given", () => {
    // A ball that is half grown shows the inner half of the bands of the full ball
    const bands = pulseBands(100, 0, SHADED_COLORS, 0, 200 / SHADED_BANDS, SHADED_PACE);
    expect(bands).toHaveLength(SHADED_BANDS / 2);
    expect(bands.map((band) => band.radius)).toEqual([100, 90, 80, 70, 60, 50, 40, 30, 20, 10]);
    const later = pulseBands(100, SHADED_PACE, SHADED_COLORS, 0, 200 / SHADED_BANDS, SHADED_PACE);
    for (let i = 1; i < bands.length; i++) expect(later[i - 1].color).toBe(bands[i].color);
  });
});

describe("ballLook", () => {
  it("draws a Baby Nuke and a Nuke as plasma only at Normal, as in the original", () => {
    for (const weapon of ["baby-nuke", "nuke"]) {
      expect(ballLook(weapon, "normal")).toBe("plasma");
      // A field that does not tell its scale is at Normal
      expect(ballLook(weapon, undefined)).toBe("plasma");
      expect(ballLook(weapon, "medium")).toBe("shaded");
      expect(ballLook(weapon, "large")).toBe("shaded");
    }
  });

  it("draws the last, large ball of a Funky Bomb as plasma, and as the nukes at the other Scales", () => {
    expect(ballLook("funky-bomb", "normal", true)).toBe("plasma");
    expect(ballLook("funky-bomb", "medium", true)).toBe("shaded");
    expect(ballLook("funky-bomb", "large", true)).toBe("shaded");
    expect(ballLook("funky-bomb", "normal", false)).toBe("funky");
  });

  it("keeps the look of the other weapons at every Scale", () => {
    for (const scale of EXPLOSION_SCALES) {
      expect(ballLook("plasma-blast", scale)).toBe("plasma");
      expect(ballLook("funky-bomb", scale)).toBe("funky");
      expect(ballLook("missile", scale)).toBe("fire");
      expect(ballLook("mirv", scale)).toBe("fire");
    }
  });
});

describe("SHADED_COLORS", () => {
  it("is the reds measured in the original, from black to pure red and back", () => {
    expect(SHADED_COLORS).toHaveLength(2 * SHADED_BANDS);
    expect(SHADED_COLORS[0]).toBe("rgb(0, 0, 0)");
    expect(SHADED_COLORS[1]).toBe("rgb(12, 0, 0)");
    // The full red and the black are two bands wide
    expect(SHADED_COLORS.slice(SHADED_BANDS - 1, SHADED_BANDS + 1)).toEqual(["rgb(255, 0, 0)", "rgb(255, 0, 0)"]);
    expect(SHADED_COLORS.at(-1)).toBe("rgb(0, 0, 0)");
    for (const color of SHADED_COLORS) expect(color).toMatch(/^rgb\(\d+, 0, 0\)$/);
  });
});

describe("FUNKY_COLORS", () => {
  it("is waves of the hues of the original, each from black to the full colour and back", () => {
    expect(FUNKY_COLORS).toHaveLength(48);
    // The last wave of the list is the first that is seen: the orange, with the shades that were measured
    expect(FUNKY_COLORS.slice(36)).toEqual([
      "rgb(0, 0, 0)",
      "rgb(51, 26, 8)",
      "rgb(102, 52, 16)",
      "rgb(153, 78, 24)",
      "rgb(204, 104, 32)",
      "rgb(255, 130, 40)",
      "rgb(255, 130, 40)",
      "rgb(204, 104, 32)",
      "rgb(153, 78, 24)",
      "rgb(102, 52, 16)",
      "rgb(51, 26, 8)",
      "rgb(0, 0, 0)"
    ]);
    expect(FUNKY_COLORS[5]).toBe("rgb(255, 0, 121)");
  });
});

describe("the energy bars", () => {
  it("are green, yellow under a half and red under a quarter, for the tanks and the power of the teams", () => {
    expect(energyColour(1)).toBe("#3ddc84");
    expect(energyColour(0.51)).toBe("#3ddc84");
    expect(energyColour(0.5)).toBe("#ffd23f");
    expect(energyColour(0.26)).toBe("#ffd23f");
    expect(energyColour(0.25)).toBe("#ff5a5a");
    expect(energyColour(0)).toBe("#ff5a5a");
  });

  it("flash what a hit bites off: bright at once, and dark an eighth of a second later, four times a second", () => {
    expect(biteFlash(0)).toBe(1);
    expect(biteFlash(1 / 8)).toBeCloseTo(0);
    expect(biteFlash(1 / 4)).toBeCloseTo(1);
    const flashes = Array.from({ length: 100 }, (_, step) => biteFlash(step / 100));
    expect(Math.min(...flashes)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...flashes)).toBeLessThanOrEqual(1);
  });
});

describe("drainTanks", () => {
  const tank = { id: 1, x: 500, y: 500, angle: 60, power: 500, energy: 100, shield: 0, shieldMax: 0 };

  it("runs the energy that is shown down to what the tank has left, and does not jump there", () => {
    const shown = new Map<number, number>();
    expect(drainTanks([tank], shown, 0.016)[0].energy).toBe(100);
    const hurt = { ...tank, energy: 40 };
    const first = drainTanks([hurt], shown, 0.1)[0].energy;
    expect(first).toBeLessThan(100);
    expect(first).toBeGreaterThan(40);
    expect(drainTanks([hurt], shown, 0.1)[0].energy).toBeLessThan(first);
    let energy = first;
    for (let frame = 0; frame < 40; frame++) energy = drainTanks([hurt], shown, 0.1)[0].energy;
    expect(energy).toBe(40);
  });

  it("keeps a destroyed tank whole until its bar is empty", () => {
    const shown = new Map<number, number>([[1, 30]]);
    const wreck = { ...tank, energy: 0 };
    expect(drainTanks([wreck], shown, 0.1)[0].energy).toBeGreaterThan(0);
    let energy = 1;
    for (let frame = 0; frame < 20; frame++) energy = drainTanks([wreck], shown, 0.1)[0].energy;
    expect(energy).toBe(0);
  });

  it("holds what a hit bites off for a moment before running down over it, when it keeps the bites", () => {
    const shown = new Map<number, number>([[1, 100]]);
    const bites = new Map<number, number>();
    const hurt = { ...tank, energy: 40 };
    expect(drainTanks([hurt], shown, 0.1, bites)[0].energy).toBe(100);
    expect(bites.get(1)).toBe(0);
    // Held for half a second: the frames at 0.1 to 0.4 seconds still show the bar where it was
    for (let frame = 0; frame < 4; frame++) expect(drainTanks([hurt], shown, 0.1, bites)[0].energy).toBe(100);
    expect(drainTanks([hurt], shown, 0.1, bites)[0].energy).toBeLessThan(100);
    let energy = 100;
    for (let frame = 0; frame < 20; frame++) energy = drainTanks([hurt], shown, 0.1, bites)[0].energy;
    expect(energy).toBe(40);
    expect(drainTanks([hurt], shown, 0.1, bites)[0].energy).toBe(40);
    expect(bites.has(1)).toBe(false);
  });

  it("shows energy that a tank gains at once", () => {
    const shown = new Map<number, number>([[1, 20]]);
    expect(drainTanks([tank], shown, 0.016)[0].energy).toBe(100);
  });
});

describe("showsExplosion", () => {
  it("draws no explosion for a dirt weapon, as in the original, and one for the others", () => {
    expect(showsExplosion("ton-of-dirt")).toBe(false);
    expect(showsExplosion("dirt-ball")).toBe(false);
    expect(showsExplosion("missile")).toBe(true);
  });
});

describe("the arc of a bomb that a Funky Bomb threw", () => {
  /**
   * Plays the explosion of destroyed tanks that go off as a Funky Bomb, as the server does, and makes the trace of
   * each bomb from what it tells: where the Funky Bomb went off, where each bomb is at each telling, and where it
   * went off. Gives each trace with the highest the bomb really flew.
   */
  function thrown() {
    const kind = DEATH_KINDS.find((candidate) => candidate.death === "funky-bomb")!;
    const results: { trace: Trace; top: number }[] = [];
    for (let game = 1; game <= 12; game++) {
      let seed = game;
      const field = createField([1, 2], () => (seed = (seed * 16807) % 2147483647) / 2147483647);
      let next = 100;
      let shots: Shot[] = [deathShot(field.tanks[game % 2], 2, next++, kind)];
      let from: { x: number; y: number } | undefined;
      const traces = new Map<number, Trace>();
      const tops = new Map<number, number>();
      const byPart = new Map<number, number>();
      const steps = (STEPS_PER_SECOND * SHOTS_INTERVAL) / 1000;
      for (let tick = 0; tick < 600 && shots.length > 0; tick++) {
        for (let step = 0; step < steps; step++) {
          const { shots: after, events } = stepShots(field, shots, () => next++);
          shots = after;
          for (const shot of shots) {
            if (shot.part === undefined || shot.wait) continue;
            byPart.set(shot.part, shot.id);
            tops.set(shot.id, Math.min(tops.get(shot.id) ?? Infinity, shot.y));
          }
          for (const event of events) {
            if (event.event !== "explode") continue;
            if (event.part === undefined) from ??= { x: event.x, y: event.y };
            else {
              const trace = traces.get(byPart.get(event.part)!);
              if (trace) extendPartTrace(trace, event, field);
            }
          }
        }
        for (const shot of shots) {
          if (shot.part === undefined || shot.wait || shot.last || shot.landing || shot.settlement) continue;
          const trace = traces.get(shot.id) ?? { owner: 2, part: shot.part, points: [from!] };
          extendPartTrace(trace, { x: Math.round(shot.x), y: Math.round(shot.y) });
          traces.set(shot.id, trace);
        }
      }
      for (const [id, trace] of traces) results.push({ trace, top: tops.get(id)! });
    }
    return results;
  }

  it("reaches as high as the bomb flew, also when the server told few places of it", () => {
    const results = thrown();
    expect(results.length).toBeGreaterThan(50);
    for (const { trace, top } of results) {
      // Within the rounding of the places, and of a bomb that came out of dirt only after its top, which is not told
      expect(Math.min(...trace.points.map((point) => point.y))).toBeLessThan(top + 4);
    }
  });

  /**
   * How far the places the simulation had a bomb at are from its trace at the most. The cases below are bombs of
   * Funky Bombs whose traces were missing or not their arcs (#212), most of them from single player games: where
   * the Funky Bomb went off, the places the server told of the bomb and where it went off, and places it was at in
   * between, as the simulation had it.
   */
  const offTrace = (trace: { x: number; y: number }[] | null, flown: [number, number][]) =>
    Math.max(
      ...flown.map(([x, y]) =>
        Math.min(
          ...trace!.slice(1).map((b, i) => {
            const a = trace![i];
            const [dx, dy] = [b.x - a.x, b.y - a.y];
            const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
            return Math.hypot(a.x + t * dx - x, a.y + t * dy - y);
          })
        )
      )
    );
  const at = (places: [number, number][]) => places.map(([x, y]) => ({ x, y }));
  const level = { height: 720, gravity: 0.2, viscosity: 0 };

  it("is followed as the simulation moves the bomb, through the places it was told at", () => {
    // With Tunneling it dug into the dirt before it went off, 20 pixels under level ground at 600: off the arc that
    // would come down there
    const dug = funkyArc(
      at([
        [640, 620],
        [591, 390],
        [515, 377],
        [461, 620]
      ]),
      level
    );
    expect(
      offTrace(dug, [
        [616, 486],
        [566, 340],
        [541, 336],
        [490, 464],
        [465, 596]
      ])
    ).toBeLessThan(2);
    expect(dug![dug!.length - 1]).toEqual({ x: 461, y: 620 });
  });

  it("goes up only as far as where a bomb hit dirt on its way up", () => {
    // Never told: it went off at once, over where it was thrown
    const unseen = funkyArc(
      at([
        [744, 593],
        [754, 534]
      ]),
      level
    )!;
    expect(Math.min(...unseen.map((point) => point.y))).toBeGreaterThanOrEqual(534);
    expect(unseen.length).toBeGreaterThan(3);
    // Told once on its way up
    const once = funkyArc(
      at([
        [690, 307],
        [657, 232],
        [639, 208]
      ]),
      level
    )!;
    expect(Math.min(...once.map((point) => point.y))).toBeGreaterThanOrEqual(207);
  });

  it("comes down on what is over where the bomb was thrown when it could not have gone up there so fast", () => {
    // In strong gravity a bomb is in the air for a moment: this one came down before it was told. Going up there
    // straight it would have flown aside faster than a Funky Bomb throws
    const fast = funkyArc(
      at([
        [1139, 453],
        [943, 447]
      ]),
      { ...level, gravity: 1 }
    );
    expect(
      offTrace(fast, [
        [1063, 283],
        [984, 329]
      ])
    ).toBeLessThan(3);
  });

  it("is followed from where a bomb came out of the dirt it dug its way out of", () => {
    const dugOut = funkyArc(
      at([
        [447, 569],
        [344, 332],
        [236, 486],
        [212, 578]
      ]),
      level
    );
    expect(dugOut![0]).toEqual({ x: 447, y: 569 });
    expect(
      offTrace(dugOut, [
        [416, 458],
        [380, 372],
        [308, 338],
        [272, 389]
      ])
    ).toBeLessThan(3);
  });

  it("is followed in viscous air too", () => {
    // Thrown up from the bottom of the field, it rose to 685 in thick air, and came down beside where it was thrown
    const slowed = funkyArc(
      at([
        [702, 720],
        [699, 710],
        [699, 720]
      ]),
      { ...level, viscosity: 15 }
    )!;
    expect(Math.min(...slowed.map((point) => point.y))).toBeCloseTo(685, -0.5);
  });

  it("is not known for places that are not on the way of such a bomb", () => {
    const field = { height: 720 };
    expect(
      funkyArc(
        [
          { x: 100, y: 400 },
          { x: 120, y: 100 },
          { x: 140, y: 400 }
        ],
        field
      )
    ).toBeNull();
    // Higher than it could have risen
    expect(
      funkyArc(
        [
          { x: 100, y: 400 },
          { x: 140, y: -2000 }
        ],
        field
      )
    ).toBeNull();
  });
});

describe("the surface of the dirt", () => {
  it("slopes from a column to the next, meeting the next column at the same height", () => {
    const terrain = [
      [100, 720],
      [101, 720],
      [110, 720]
    ];
    const tops = terrain.map((column, x) => smoothedTop(terrain, x, column[0], column[1]));
    // Where they are not moved at the edges of the field
    expect(tops[0][0]).toBe(100);
    expect(tops[2][1]).toBe(110);
    // A step of a pixel becomes a slope that both columns meet in the middle of
    expect(tops[0][1]).toBe(100.5);
    expect(tops[1][0]).toBe(100.5);
    // A higher step is smoothed by as much on each side, and the rest of it is left a step
    expect(tops[1][1]).toBe(101 + SURFACE_SMOOTHING);
    expect(tops[2][0]).toBe(110 - SURFACE_SMOOTHING);
  });

  it("is not moved towards dirt that is not beside it", () => {
    // A piece hanging in the air next to the ground far below it, and the piece under an overhang
    const terrain = [
      [200, 205],
      [400, 720],
      [150, 160, 401, 720]
    ];
    expect(smoothedTop(terrain, 0, 200, 205)).toEqual([200, 200]);
    expect(smoothedTop(terrain, 1, 400, 720)).toEqual([400, 400.5]);
    expect(smoothedTop(terrain, 2, 401, 720)).toEqual([400.5, 401]);
    expect(smoothedTop(terrain, 2, 150, 160)).toEqual([150, 150]);
  });

  it("is outlined with the sides and the bottom of each column at whole pixels", () => {
    const xs: number[] = [];
    const ys: number[] = [];
    const point = (x: number, y: number) => {
      xs.push(x);
      ys.push(y);
    };
    const context = { moveTo: point, lineTo: point, closePath() {} } as unknown as CanvasRenderingContext2D;
    const terrain = [
      [100, 720],
      [101, 720],
      [110, 720]
    ];
    dirtOutline(context, terrain, { scale: 2.5, left: 0.3, top: 0.7 });
    expect(xs.every(Number.isInteger)).toBe(true);
    // Four corners for each column: the bottom two at whole pixels, and the top of the edge of the field too
    expect(ys.filter((_, i) => i % 4 >= 2).every(Number.isInteger)).toBe(true);
    expect(Number.isInteger(ys[0])).toBe(true);
    // The two columns of a slope meet at the same height
    expect(ys[1]).toBe(ys[4]);
  });
});

describe("the font of the field", () => {
  it("is Oxanium, as on the pages, with the font of the original behind it for the arrows it lacks", () => {
    expect(FIELD_FONT).toBe('"Oxanium", "IBM VGA", ui-monospace, monospace');
  });
});
