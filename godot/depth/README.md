# The field with depth: a trial

One recorded moment of SCORCH, a sunset and a Nuke, as a 3D scene in Godot 4.8 with Forward+. It is here to compare a field with depth with the flat one in [`godot/`](../README.md) ([issue 529](https://github.com/jussikinnula/scorch/issues/529)). It is not part of the game: nothing builds or deploys it, and it may be thrown away.

**The game stays flat.** It is played in a plane, and the server tells what happens in it as always. The depth is only seen.

![The same moments in the web game, in the flat Godot field and with depth](pictures/comparison.jpg)

The same game at 3, 4.7, 5.5 and 8.6 seconds into the round, within some tenths of a second.

![The crater of the Nuke, drawn at 2560×1440](pictures/large.jpg)

The crater of the Nuke, drawn at 2560×1440.

## To run it

With the Godot binary as `godot`, from the root of the repository:

```
godot --headless --path godot --import           # once, after a fresh checkout
node godot/record.mjs play godot/example.jsonl
godot --path godot res://depth/depth.tscn -- --server=ws://localhost:4198 --watch=aaaaaa
```

All the options of the flat screen work, and so does a real game. These are its own:

```
--eye=0,40,1500      # where the eye is, in pixels of the field: to the side of the middle, below the top, in front
--window=2560x1440   # a window without a frame
--without=fog,ssao,smooth,shadows,glow   # leaves these out, to see what they cost
```

## How the plane of play stays true

![The same moment from two places of the eye](pictures/eyes.jpg)

The camera looks straight at the plane of play, and its picture is cut from beside the middle of what it sees. So the eye can be high, and see the ground from above, while the plane itself fills the window exactly as the flat field does. Above, the eye is 720 pixels further to the right in the second picture: the tanks, the shield and the crater have not moved.

- **The land reaches 60 pixels in front of the plane of play**, where it is cut open, and the tanks stand in the middle of the plane. Where the plane has no dirt, what is in front of it is left out of the picture, and an explosion digs through to the cut. So nothing hides what is played on.
- `plane_test.gd` compares every pixel of the plane of play with the dirt of the game, before, during and after the Nuke, from three places of the eye. In 18 pictures no pixel differs.
- **The ground at the plane of play has no edge of its own any more.** The land goes on to both sides of it, so how high the ground is there is seen by the tanks and the craters, not by a line.
- A ball seen from the side is drawn out long, so the fire and the shield are drawn as seen straight ahead. They cover what they reach in the plane of play.

## How it is made

- **`depth_field.gd`** takes the place of the flat field under `main.gd`. It is the flat field (`Field`) with another look: the messages, the dirt, the falling and the times are the same code, and nothing of them was changed.
- **The dirt** (`body.gd`, `dirt.gdshader`) has 4 slices in front of the plane of play and 14 behind it, to 250 pixels, each a `Terrain` of its own. They get the same changes, but an explosion is a ball, and digs a smaller circle the further behind a slice is. A shader looks in from slice to slice until it meets dirt, so there are no models of the land to make again when it is dug.
- **The land goes on behind.** It starts as the ground of the plane of play, and the further away it is the more it is a land of its own: cliffs wear down to slopes, and ridges rise. After the last slice it is a model that cannot be dug (`hills.gdshader`), and becomes the far hills. It sinks as it goes, or the high eye would see it cover the sky.
- **Behind a crater the ground slides down**, and what has been dug there is dark. Without that a hill that was left standing behind a crater looked like ground that can be hit.
- **Light**: the sun casts shadows, and the lights of the flat field are lamps, the strongest with shadows. There is haze in the air, and the edges of a new crater glow for a while.
- **The fire** is that of the flat field, cut by the dirt it is in. Sparks and stones are particles.
- **The tanks and the Nuke** are made by code (`models.gd`), and so is everything else: nothing was downloaded.

The tests, from the root of the repository. The CI does not run them:

```
godot --headless --path godot --script depth/body_test.gd
godot --path godot --script depth/plane_test.gd --resolution 1280x720     # needs a graphics card
```

## What it costs

RTX 4060 Ti, Core Ultra 9 285K, Windows 11, without waiting for the screen. Two runs of each with other programs open: the means of the two, and the longest frame of both. The time is that of the graphics chip. With depth 1280×720 was on a second screen of 60 Hz, and the rest on the main one of 165 Hz.

| Part of the round             | 1280×720, flat | with depth | 2560×1440, flat | with depth | Longest whole frame with depth |
| ----------------------------- | -------------- | ---------- | --------------- | ---------- | ------------------------------ |
| Quiet (1 to 3.9 s)            | 0.6 ms         | 1.6 ms     | 3.4 ms          | 6.7 ms     | 10.8 ms                        |
| The Nuke goes off (to 4.75 s) | 0.7 ms         | 1.8 ms     | 4.3 ms          | 7.0 ms     | 11.7 ms                        |
| The crater is dug (to 5.1 s)  | 0.8 ms         | 1.8 ms     | 4.6 ms          | 7.2 ms     | 7.7 ms                         |
| Fire and smoke (to 6.8 s)     | 0.9 ms         | 1.8 ms     | 4.3 ms          | 7.1 ms     | 8.0 ms                         |
| The dirt falls (to 7.4 s)     | 0.8 ms         | 1.8 ms     | 4.2 ms          | 7.0 ms     | 8.5 ms                         |

- **Digging does not hold up a frame.** The plane of play is dug at once, and the slices beside it by other threads: they are a few frames late, behind the fire.
- **The first start took about 3 seconds longer**, when the programs of the graphics chip were made. After that the first second had one frame of about 45 ms, and once of 0.9 s.
- **The slices are the first thing to save on**, and then shadows and smooth edges: `--without` shows what the last two cost.
- **While the computer had other work** the same scene took up to 10 ms at 2560×1440.
- **Only this computer was measured.** On a weaker graphics chip or a Mac nothing is known.

## What is not good yet

![Other rounds of the same recording](pictures/rounds.jpg)

- **The rest of the recording runs too**, but only the first round was looked after.
- **Ground behind a tank can be taken for ground beside it.** Haze and the wearing down of the land help, but this has not been tried in a real game.
- **The land beside a tall and narrow peak** is a thin wall in front of it, as in the third picture.
- **Only the Nukes have a shape of their own.** Other shots are a plain rocket or a ball. Napalm, beams, parachutes, traces and the weather are the flat ones, drawn over the picture.
- **Caves and tunnels, a ceiling, dirt that is poured and the other skies** have not been looked at.
