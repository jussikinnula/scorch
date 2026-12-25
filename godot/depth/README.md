# The field with depth: a trial

One recorded moment of SCORCH, a sunset and a Nuke, as a 3D scene in Godot 4.8 with Forward+. It is here to compare a field with depth with the flat one in [`godot/`](../README.md) ([issue 529](https://github.com/jussikinnula/scorch/issues/529)). It is not part of the game: nothing builds or deploys it, and it may be thrown away.

**The game stays flat.** It is played in a plane, and the server tells what happens in it as always. The depth is only seen.

![The same moments in the web game, in the flat Godot field and with depth](pictures/comparison.jpg)

The same game at 3, 4.7, 5.5 and 8.6 seconds into the round, within some tenths of a second.

![The Nuke on its way, drawn at 2560×1440](pictures/quiet.jpg)

The Nuke on its way, drawn at 2560×1440.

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
--sway=200           # the eye goes from side to side, and shows the depth
--window=2560x1440   # a window without a frame
--without=fog,ssao,smooth,shadows,glow   # leaves these out, to see what they cost
```

## How the plane of play stays true

![The same moment from two places of the eye](pictures/eyes.jpg)

The camera looks straight at the plane of play, and its picture is cut from beside the middle of what it sees. So the eye can be high, and see the ground from above, while the plane itself fills the window exactly as the flat field does. Above, the eye is 720 pixels further to the right in the second picture: the cut of the ground, the crater and the shield have not moved.

- `plane_test.gd` draws the dirt of the plane of play before, during and after the Nuke from three places of the eye, and compares every pixel with the dirt of the game. In 18 pictures no pixel differs.
- The gun turns at the same pixel as in the flat field. The hull stands on the ground just behind the plane, and is seen up to about 4 pixels from its place in the flat field.
- A ball seen from the side is drawn out long, so the fire and the shield are drawn as seen straight ahead. They cover what they reach in the plane of play.

## How it is made

- **`depth_field.gd`** takes the place of the flat field under `main.gd`. It is the flat field (`Field`) with another look: the messages, the dirt, the falling and the times are the same code, and nothing of them was changed.
- **The dirt** (`body.gd`, `dirt.gdshader`) has 16 slices behind the plane of play, 10 pixels apart, each a `Terrain` of its own. They get the same changes, but an explosion is a ball, and digs a smaller circle in each. A shader looks in through the plane until it meets dirt, so there are no models of the land to make again when it is dug.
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

RTX 4060 Ti, Core Ultra 9 285K, Windows 11, without waiting for the screen. Two runs of each with other programs open: the means of the two, and the larger of their longest frames. The time is that of the graphics chip.

| Part of the round             | 1280×720, flat | with depth | 2560×1440, flat | with depth | Longest whole frame with depth |
| ----------------------------- | -------------- | ---------- | --------------- | ---------- | ------------------------------ |
| Quiet (1 to 3.9 s)            | 0.6 ms         | 1.4 ms     | 3.4 ms          | 5.8 ms     | 7.4 ms                         |
| The Nuke goes off (to 4.75 s) | 0.7 ms         | 1.6 ms     | 4.3 ms          | 6.1 ms     | 16.5 ms                        |
| The crater is dug (to 5.1 s)  | 0.8 ms         | 1.6 ms     | 4.6 ms          | 6.3 ms     | 8.1 ms                         |
| Fire and smoke (to 6.8 s)     | 0.9 ms         | 1.6 ms     | 4.3 ms          | 6.3 ms     | 7.3 ms                         |
| The dirt falls (to 7.4 s)     | 0.8 ms         | 1.5 ms     | 4.2 ms          | 6.1 ms     | 8.1 ms                         |

- **The longest frame is the one in which the Nuke goes off**, 11 to 17 ms. In the flat field it is 8 to 9 ms.
- **Digging does not hold up a frame.** The plane of play is dug at once (0.2 ms here), and the slices behind it by other threads, which took 24 to 34 ms: they are a few frames late, behind the fire.
- **The first start took about 3 seconds longer**, when the programs of the graphics chip were made. After that the first second had one frame of about 45 ms.
- **What takes the most** was tried with `--without`, one run of each at 2560×1440 while the graphics chip had other work, so only roughly: shadows 1.7 ms and smooth edges 1.1 ms of 7.5 ms, haze and soft shade less than half a millisecond each.
- **Only this computer was measured.** On a weaker graphics chip or a Mac nothing is known.

## What is not good yet

![Other rounds of the same recording](pictures/rounds.jpg)

- **The rest of the recording runs too**, but only the first round was looked after. On steep hills there are teeth on the edges behind the plane of play, for the slices are 10 pixels apart.
- **Ground behind a tank can be taken for ground beside it**, as at the left edge of the third picture. Slopes that come with the round are not dark as craters are.
- **Only the Nukes have a shape of their own.** Other shots are a plain rocket or a ball. Napalm, beams, parachutes, traces and the weather are the flat ones, drawn over the picture.
- **Caves and tunnels, a ceiling, dirt that is poured and the other skies** have not been looked at.
