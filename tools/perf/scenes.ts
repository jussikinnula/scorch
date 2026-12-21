/**
 * The stress scenes of the performance test (issue 413), seeded so that every run is the same round: the same field,
 * the same shots at the same moments and the same clock of the sky. They are played by the real rules of the game in
 * a worker (stress.worker.ts) by the bench (tools/perf/README.md).
 */
import type { Mountain, Sky } from "../../shared/protocol";

/** What the scripted rules are told to do (stress.worker.ts). */
export type Command =
  /** Every tank is given its full energy again, so that it can take the next shots. */
  | { t: "heal" }
  /** Tanks fire weapons, each at a moment (ms) from now. */
  | { t: "fire"; shots: { id: number; weapon: string; angle: number; power: number; at: number }[] }
  /** Tanks are destroyed one after another over `spread` ms, from `at`; with `kind`, all in that death. */
  | { t: "blow"; ids: number[]; spread: number; at?: number; kind?: string }
  /** The tanks are lifted so far and come down under their parachutes. */
  | { t: "drop"; by: number };

export interface Scene {
  name: string;
  /** How long it is measured, in ms. */
  ms: number;
  cmds?: Command[];
  /** The clock of the sky (Date.now()) from the start of the scene. */
  clock?: number;
  /** The tab was hidden for so many ms before it: measured from when it is shown again. */
  hidden?: number;
}

export interface Session {
  name: string;
  /** What it is, in a few words, for whoever reads the results. */
  about: string;
  clock: number;
  open: {
    seed: number;
    settings: { sky: Sky; hostile?: boolean; suspendDirt?: number };
    scenery: { seed: number; mountain?: Mountain };
    wind: number;
  };
  scenes: Scene[];
}

// Times of the sky that were looked for (tools/perf/seeds.ts): a heavy rain of the storm of seed 2, a dry hour of it,
// a night with meteors over the pink aurora of seed 6, a day, and a snowstorm on the snow mountain of seed 2
const SNOWSTORM = 1798113775000;
const HEAVY = 1798142598000;
const DRY = 1798142453000;
const NIGHT = 1798143659000;
const DAY = 1798142400000;

const fire = (...shots: [number, string, number, number, number?][]): Command[] => [
  { t: "heal" },
  { t: "fire", shots: shots.map(([id, weapon, angle, power, at = 0]) => ({ id, weapon, angle, power, at })) }
];
const quiet: Scene = { name: "quiet", ms: 6000 };
const all = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Each session is a round of its own with ten tanks in the Live mode; its scenes are played one after another in it. */
export const SESSIONS: Session[] = [
  {
    name: "day",
    about: "A windy day with clouds: MIRVs, a Funky Bomb, a Nuke, Napalm, parachutes and smoke",
    clock: DAY,
    open: { seed: 7, settings: { sky: "shaded" }, scenery: { seed: 2 }, wind: 90 },
    scenes: [
      quiet,
      { name: "mirv", ms: 7000, cmds: fire([2, "mirv", 105, 400], [8, "mirv", 110, 400]) },
      { name: "funky", ms: 8000, cmds: fire([8, "funky-bomb", 110, 300]) },
      { name: "nuke", ms: 7000, cmds: fire([4, "nuke", 125, 300]) },
      { name: "napalm", ms: 8000, cmds: fire([4, "hot-napalm", 120, 300], [5, "napalm", 70, 300]) },
      { name: "chutes", ms: 6000, cmds: [{ t: "heal" }, { t: "drop", by: 260 }] },
      {
        name: "smoke",
        ms: 8000,
        cmds: fire(
          [0, "missile", 85, 250],
          [5, "nuke", 75, 250, 300],
          [2, "baby-nuke", 130, 250, 600],
          [4, "missile", 95, 350, 900],
          [8, "nuke", 110, 450, 1200]
        )
      }
    ]
  },
  {
    name: "blast",
    about: "Ten tanks blow up within 1.4 seconds, and burn",
    clock: DAY,
    open: { seed: 7, settings: { sky: "sunset" }, scenery: { seed: 2 }, wind: 60 },
    scenes: [
      { name: "blow10", ms: 6000, cmds: [{ t: "blow", ids: all, spread: 1400 }] },
      { name: "wrecks", ms: 6000 }
    ]
  },
  {
    name: "plain",
    about: "A quiet round under a plain sky",
    clock: DAY,
    open: { seed: 7, settings: { sky: "plain" }, scenery: { seed: 4 }, wind: 40 },
    scenes: [quiet]
  },
  {
    name: "sunset",
    about: "A quiet round at sunset",
    clock: DAY,
    open: { seed: 7, settings: { sky: "sunset" }, scenery: { seed: 1 }, wind: 40 },
    scenes: [quiet]
  },
  {
    name: "cavern",
    about: "A quiet round in the Cavern",
    clock: DAY,
    open: { seed: 7, settings: { sky: "cavern" }, scenery: { seed: 2 }, wind: 0 },
    scenes: [quiet]
  },
  {
    name: "black",
    about: "A quiet round under the black sky",
    clock: DAY,
    open: { seed: 7, settings: { sky: "black" }, scenery: { seed: 5 }, wind: 0 },
    scenes: [quiet]
  },
  {
    name: "stars",
    about: "A quiet night",
    clock: NIGHT,
    open: { seed: 7, settings: { sky: "stars" }, scenery: { seed: 1 }, wind: 0 },
    scenes: [quiet]
  },
  {
    name: "aurora",
    about: "A quiet night with the pink aurora and shooting stars",
    clock: NIGHT,
    open: { seed: 7, settings: { sky: "stars" }, scenery: { seed: 6 }, wind: 30 },
    scenes: [{ name: "quiet", ms: 8000, clock: NIGHT }]
  },
  {
    name: "storm",
    about: "A storm, dry and then in heavy rain",
    clock: DRY,
    open: { seed: 7, settings: { sky: "storm", hostile: false }, scenery: { seed: 2 }, wind: 90 },
    scenes: [
      { name: "dry", ms: 6000, clock: DRY },
      { name: "rain", ms: 8000, clock: HEAVY }
    ]
  },
  {
    name: "worst",
    about: "Everything at once: all ten fire the largest at night, and five blow up",
    clock: NIGHT,
    open: { seed: 7, settings: { sky: "stars" }, scenery: { seed: 6 }, wind: 60 },
    scenes: [
      {
        name: "all",
        ms: 10000,
        clock: NIGHT,
        cmds: [
          ...fire(
            [0, "nuke", 85, 250],
            [1, "mirv", 90, 400],
            [2, "funky-bomb", 120, 300],
            [3, "hot-napalm", 125, 300],
            [4, "nuke", 110, 350],
            [5, "mirv", 65, 400],
            [6, "funky-bomb", 85, 250],
            [7, "hot-napalm", 125, 300],
            [8, "nuke", 135, 250],
            [9, "mirv", 80, 400]
          ),
          { t: "blow", ids: [0, 2, 4, 6, 8], spread: 1200, at: 3000 }
        ]
      }
    ]
  },
  {
    name: "snow",
    about: "A snowstorm on the snow mountain in a hard wind, and shots into it",
    clock: SNOWSTORM,
    open: { seed: 7, settings: { sky: "shaded" }, scenery: { seed: 2, mountain: "snow" }, wind: 90 },
    scenes: [
      { name: "storm", ms: 6000, clock: SNOWSTORM },
      {
        name: "shots",
        ms: 8000,
        cmds: fire([2, "mirv", 105, 400], [4, "nuke", 125, 300], [8, "funky-bomb", 110, 300])
      }
    ]
  },
  {
    name: "mud",
    about: "Liquid Dirt poured once, as in a game, then by all ten at once, wet while it flows, and drying",
    clock: DAY,
    open: { seed: 7, settings: { sky: "plain" }, scenery: { seed: 4 }, wind: 0 },
    scenes: [
      { name: "one", ms: 7000, cmds: fire([4, "liquid-dirt", 75, 300]) },
      {
        name: "pour",
        ms: 6000,
        cmds: fire(
          [0, "liquid-dirt", 70, 300],
          [1, "liquid-dirt", 80, 350],
          [2, "liquid-dirt", 100, 300],
          [3, "liquid-dirt", 110, 350],
          [4, "liquid-dirt", 75, 300],
          [5, "liquid-dirt", 105, 300],
          [6, "liquid-dirt", 85, 350],
          [7, "liquid-dirt", 95, 350],
          [8, "liquid-dirt", 120, 300],
          [9, "liquid-dirt", 60, 300]
        )
      },
      { name: "drying", ms: 6000 }
    ]
  },
  {
    name: "dirt",
    about: "Ten Heavy Riot Bombs at once, then ten Riot Bombs, throwing up dust and dirt in a wind",
    clock: DAY,
    open: { seed: 7, settings: { sky: "sunset" }, scenery: { seed: 3 }, wind: 70 },
    scenes: [
      {
        name: "riot10",
        ms: 7000,
        cmds: fire(
          [0, "heavy-riot-bomb", 70, 300],
          [1, "heavy-riot-bomb", 80, 350],
          [2, "heavy-riot-bomb", 100, 300],
          [3, "heavy-riot-bomb", 110, 350],
          [4, "heavy-riot-bomb", 75, 300],
          [5, "heavy-riot-bomb", 105, 300],
          [6, "heavy-riot-bomb", 85, 350],
          [7, "heavy-riot-bomb", 95, 350],
          [8, "heavy-riot-bomb", 120, 300],
          [9, "heavy-riot-bomb", 60, 300]
        )
      },
      {
        name: "riot",
        ms: 7000,
        cmds: fire(
          [0, "riot-bomb", 80, 250],
          [2, "riot-bomb", 100, 250, 300],
          [4, "riot-bomb", 70, 300, 600],
          [6, "riot-bomb", 110, 300, 900],
          [8, "riot-bomb", 90, 200, 1200]
        )
      }
    ]
  },
  {
    name: "diggers",
    about: "The dirt weapons: three diggers at once, an Earth Disrupter over much hanging dirt, a row of dirt balls",
    clock: DAY,
    open: { seed: 7, settings: { sky: "sunset", suspendDirt: 100 }, scenery: { seed: 3 }, wind: 30 },
    scenes: [
      {
        name: "dig3",
        ms: 5000,
        cmds: fire([1, "heavy-digger", 80, 300], [4, "digger", 100, 300], [7, "baby-digger", 85, 300])
      },
      {
        // Heavy Riot Bombs, sandhogs and diggers leave the dirt over their holes and tunnels hanging, as Suspend Dirt keeps it
        name: "hang",
        ms: 6000,
        cmds: fire(
          [0, "heavy-riot-bomb", 70, 300],
          [2, "heavy-sandhog", 100, 300],
          [3, "heavy-riot-bomb", 110, 350],
          [5, "heavy-digger", 105, 300],
          [6, "heavy-sandhog", 85, 350],
          [8, "heavy-digger", 120, 300],
          [9, "heavy-riot-bomb", 60, 300]
        )
      },
      { name: "disrupt", ms: 6000, cmds: fire([4, "earth-disrupter", 90, 300]) },
      {
        name: "balls",
        ms: 7000,
        cmds: fire(
          [0, "dirt-ball", 80, 250],
          [2, "dirt-ball", 100, 250, 300],
          [4, "dirt-clod", 70, 300, 600],
          [6, "ton-of-dirt", 110, 300, 900],
          [8, "dirt-ball", 90, 200, 1200],
          [9, "dirt-ball", 60, 300, 1500]
        )
      }
    ]
  },
  {
    name: "falls",
    about:
      "Dirt left hanging over the holes that fall a moment later: three Nukes, two MIRVs, ten Missiles (issue 455)",
    clock: DAY,
    open: { seed: 7, settings: { sky: "sunset" }, scenery: { seed: 3 }, wind: 30 },
    scenes: [
      { name: "nuke3", ms: 7000, cmds: fire([1, "nuke", 80, 300], [4, "nuke", 100, 280], [7, "nuke", 85, 320]) },
      { name: "mirv2", ms: 7000, cmds: fire([2, "mirv", 75, 400], [8, "mirv", 110, 400]) },
      {
        name: "missile10",
        ms: 6000,
        cmds: fire(
          [0, "missile", 70, 300],
          [1, "missile", 80, 350],
          [2, "missile", 100, 300],
          [3, "missile", 110, 350],
          [4, "missile", 75, 300],
          [5, "missile", 105, 300],
          [6, "missile", 85, 350],
          [7, "missile", 95, 350],
          [8, "missile", 120, 300],
          [9, "missile", 60, 300]
        )
      }
    ]
  },
  {
    name: "charges",
    about: "Ten charges at once (riot blasts, riot charges, dirt charges), then five one after another (issue 454)",
    clock: DAY,
    open: { seed: 7, settings: { sky: "sunset" }, scenery: { seed: 3 }, wind: 70 },
    scenes: [
      {
        name: "charge10",
        ms: 5000,
        cmds: fire(
          [0, "riot-blast", 20, 0],
          [1, "riot-charge", 160, 0],
          [2, "dirt-charge", 30, 0],
          [3, "riot-blast", 150, 0],
          [4, "riot-charge", 45, 0],
          [5, "dirt-charge", 135, 0],
          [6, "riot-blast", 10, 0],
          [7, "riot-charge", 170, 0],
          [8, "dirt-charge", 60, 0],
          [9, "riot-blast", 120, 0]
        )
      },
      {
        name: "charge5",
        ms: 5000,
        cmds: fire(
          [0, "riot-charge", 30, 0],
          [2, "riot-blast", 150, 0, 300],
          [4, "dirt-charge", 40, 0, 600],
          [6, "riot-blast", 20, 0, 900],
          [8, "riot-charge", 160, 0, 1200]
        )
      }
    ]
  },
  {
    name: "beams",
    about: "Three tanks go up in plasma beams at once, three Funky Bombs, and a tab hidden for 20 s",
    clock: DAY,
    open: { seed: 7, settings: { sky: "sunset" }, scenery: { seed: 1 }, wind: 40 },
    scenes: [
      { name: "beam3", ms: 6000, cmds: [{ t: "blow", ids: [1, 4, 7], spread: 0, kind: "beam" }] },
      {
        name: "funky",
        ms: 8000,
        cmds: fire([0, "funky-bomb", 80, 300], [5, "funky-bomb", 90, 300], [9, "funky-bomb", 100, 300])
      },
      { name: "hidden", ms: 4000, hidden: 20000 }
    ]
  },
  {
    name: "laser",
    about: "Lasers at night: ten fired one after another across the field and through the hills, then five at once",
    clock: NIGHT,
    open: { seed: 7, settings: { sky: "stars" }, scenery: { seed: 3 }, wind: 0 },
    scenes: [
      {
        name: "laser10",
        ms: 5000,
        cmds: fire(
          ...all.map((id): [number, string, number, number, number] => [id, "laser", id % 2 ? 165 : 15, 600, id * 250])
        )
      },
      {
        name: "laser5",
        ms: 4000,
        cmds: fire(
          [0, "laser", 10, 600],
          [2, "laser", 30, 600],
          [4, "laser", 150, 600],
          [6, "laser", 170, 600],
          [8, "laser", 60, 600]
        )
      }
    ]
  },
  {
    name: "sparks",
    about: "Four tanks go up in sparks one after another, at night (issue 461)",
    clock: NIGHT,
    open: { seed: 7, settings: { sky: "stars" }, scenery: { seed: 1 }, wind: 0 },
    scenes: [{ name: "sparks4", ms: 6000, cmds: [{ t: "blow", ids: [1, 3, 6, 8], spread: 1800, kind: "sparks" }] }]
  }
];
