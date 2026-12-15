/**
 * The looks of each kind of ground to choose from on the trial page #/materials (issue 305). The first of each is
 * the ground as it is now.
 */
import { caveWall, crackedClay, gravel, sand, soil, strata } from "./materialDirt";
import { blockRock, carvedSnow, glacierIce, layerRock, powderSnow, shatteredIce } from "./materialMountain";
import { grass, leaves, lichen, moss } from "./materialPlants";
import type { Look } from "./materials";

const NOW: Look = { name: "Now", about: "The ground as it is in the game now." };

export const LOOKS: Record<string, Look[]> = {
  "#d7d7be": [
    NOW,
    {
      name: "Dry sand",
      about:
        "Fine dry sand: ripples of the wind that run across and fade in and out over low dunes, grains that glint, and a pebble here and there.",
      paint: sand({ ripple: 9, pebbles: 0.25 })
    },
    {
      name: "Limestone",
      about:
        "Pale limestone in beds of uneven thickness, cut into blocks by cracks that are not all there, pitted, each block of its own shade.",
      paint: strata({ bed: 20, joints: 1.6, cross: 0, rough: 1.1 })
    },
    {
      name: "Shingle",
      about:
        "Round pebbles packed against each other, large ones on a bed of small ones, each greyer, browner or paler, dark in the gaps.",
      paint: gravel({ size: 11 })
    }
  ],
  "#9a6545": [
    NOW,
    {
      name: "Soil",
      about:
        "Crumbly soil in clods, drier and damper in patches and damper deeper down, with stones in it and thin pale roots.",
      paint: soil({ stones: 0.16, stoneSize: 22, roots: true })
    },
    {
      name: "Layered clay",
      about:
        "Sediment in bent beds, some harder and standing out as ledges, with thin layers inside each: a crater cuts through the layers.",
      paint: strata({ bed: 30, joints: 0, cross: 0.1, rough: 1.3 })
    },
    {
      name: "Stony earth",
      about: "The same soil full of stones, as in a road cut. No roots.",
      paint: soil({ stones: 0.7, stoneSize: 15, roots: false })
    }
  ],
  "#db9271": [
    NOW,
    {
      name: "Sandstone",
      about:
        "Desert sandstone in beds whose thin layers slant their own way, as sand laid down by the wind does, warmer and greyer bed by bed.",
      paint: strata({ bed: 24, joints: 0, cross: 0.5, rough: 0.8 })
    },
    {
      name: "Cracked clay",
      about:
        "Dried clay cracked into plates that curl up at their edges, with deep dark cracks between them and hairline cracks across.",
      paint: crackedClay({ plate: 17 })
    },
    {
      name: "Red sand",
      about: "The dry sand of the pale ground in this colour, with wider ripples and fewer pebbles.",
      paint: sand({ ripple: 12, pebbles: 0.1 })
    }
  ],
  "#51fb51": [
    NOW,
    {
      name: "Deep moss",
      about:
        "Soft cushions of moss, each made of small tufts, lumpy over what it grows on, a little yellower or bluer cushion by cushion.",
      paint: moss({ cushion: 15, tuft: 2.4, lumps: 3.5 })
    },
    {
      name: "Meadow",
      about:
        "Lush short grass: thin bent blades close together, dark at the root and bright at the tip, combed by the wind in patches.",
      paint: grass({ room: 2, short: 4, long: 6, combed: 0.9, tip: [226, 255, 150], tipped: 0.45, dry: 0 })
    },
    {
      name: "Clover leaves",
      about: "Small round leaves that overlap every way, each folded along its rib with one half in the light.",
      paint: leaves({ room: 2.6, size: 3.6, slim: 0.5, gloss: 0 })
    }
  ],
  "#248e24": [
    NOW,
    {
      name: "Turf",
      about: "A short dense lawn of thin blades, longer and shorter in patches, with a dry blade here and there.",
      paint: grass({ room: 2, short: 3.5, long: 5, combed: 0.7, tip: [150, 210, 80], tipped: 0.4, dry: 0.03 })
    },
    {
      name: "Tall grass",
      about: "Long blades that the wind has combed into swirls, bending over each other.",
      paint: grass({ room: 2.4, short: 9, long: 12, combed: 1.5, tip: [170, 214, 90], tipped: 0.45, dry: 0.06 })
    },
    {
      name: "Ivy",
      about: "Pointed glossy leaves that overlap every way, as a creeper over a bank, the deeper ones darker.",
      paint: leaves({ room: 3.6, size: 6.5, slim: 0.3, gloss: 0.5 })
    }
  ],
  "#92db71": [
    NOW,
    {
      name: "Dry meadow",
      about: "Longer grass that is drying: pale tips and blades of straw among the green.",
      paint: grass({ room: 2.2, short: 5, long: 9, combed: 1.2, tip: [236, 226, 140], tipped: 0.6, dry: 0.3 })
    },
    {
      name: "Pale moss",
      about: "Smaller, drier cushions of moss, some of them faded to straw.",
      paint: moss({ cushion: 10, tuft: 2, lumps: 2.5, dry: 0.25 })
    },
    {
      name: "Lichen",
      about: "Crusts of lichen with raised rims, cracked into small scales, over stone that shows between them.",
      paint: lichen()
    }
  ],
  rock: [
    NOW,
    {
      name: "Broken rock",
      about:
        "The mountain of the game, with a face of broken rock: blocks that each lean their own way and catch the light differently, cracks here and there, pits.",
      paint: blockRock,
      mountain: "rock"
    },
    {
      name: "Layered rock",
      about: "The same, in larger blocks with thin layers through them, the harder layers standing out.",
      paint: layerRock,
      mountain: "rock"
    }
  ],
  ice: [
    NOW,
    {
      name: "Glacier ice",
      about:
        "The mountain of the game in smooth glossy ice: glints where it faces the light, dark cracks that run down it, pale veins of air.",
      paint: glacierIce,
      mountain: "ice"
    },
    {
      name: "Shattered ice",
      about: "The same, broken into large flat shards that lean their own way, with a dark line where two meet.",
      paint: shatteredIce,
      mountain: "ice"
    }
  ],
  snow: [
    NOW,
    {
      name: "Powder snow",
      about:
        "The mountain of the game with soft drifts of snow that sparkle, a ragged edge where the snow ends, and broken rock where it is bare.",
      paint: powderSnow,
      mountain: "snow"
    },
    {
      name: "Wind-carved snow",
      about: "The same, with the low ridges that the wind carves in the snow.",
      paint: carvedSnow,
      mountain: "snow"
    }
  ],
  cavern: [
    NOW,
    {
      name: "Cave rock",
      about:
        "The ground and the ceiling of the cave in beds of rock cut into blocks, in the colour of the round, with dark streaks where water runs down.",
      paint: strata({ bed: 26, joints: 2.2, cross: 0, rough: 1.5, streaks: 0.22 })
    },
    {
      name: "Wet cave wall",
      about:
        "Massive rugged rock with sharp crests and hollows, darker where water seeps over it, with a wet gloss on the crests.",
      paint: caveWall()
    }
  ]
};
