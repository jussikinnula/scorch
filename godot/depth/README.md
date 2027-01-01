# The field with depth

The field of the small native game in [`godot/`](../README.md) as a 3D scene, in Godot 4.8 with Forward+ ([issue 529](https://github.com/jussikinnula/scorch/issues/529)). Nothing builds or deploys it. F2 shows the same round flat.

![A round by day, by night, at sunset and in a cavern, and the tanks](pictures/game.jpg)

**The game stays flat.** It is played in a plane, and the server tells what happens in it as always. The depth is only seen.

## The first trial

It began as one recorded moment, a sunset and a Nuke. These pictures are from then: the land behind, the light and the tanks have been made anew since.

![The same moments in the web game, in the flat Godot field and with depth](pictures/comparison.jpg)

The same game at 3, 4.7, 5.5 and 8.6 seconds into the round, within some tenths of a second.

![The crater of the Nuke, drawn at 2560×1440](pictures/large.jpg)

The crater of the Nuke, drawn at 2560×1440.

## To run it

The small game has it by itself. A screen of a server is asked for it, here with the recorded game:

```
godot --headless --path godot --import           # once, after a fresh checkout
node godot/record.mjs play godot/example.jsonl
godot --path godot -- --field=depth --server=ws://localhost:4198 --watch=aaaaaa
```

All the options of the flat screen work. These are its own:

```
--eye=0,40,1500      # where the eye is, in pixels of the field: to the side of the middle, below the top, in front
--window=2560x1440   # a window without a frame
--without=fog,ssao,smooth,shadows,glow   # leaves these out, to see what they cost
```

## How the plane of play stays true

![The same moment from two places of the eye](pictures/eyes.jpg)

The camera looks straight at the plane of play, and its picture is cut from beside the middle of what it sees. So the eye can be high, and see the ground from above, while the plane itself fills the window exactly as the flat field does. Above, the eye is 720 pixels further to the right in the second picture: the tanks, the shield and the crater have not moved.

- **In front of the plane of play the land comes down to the viewer** in slopes, which go out at the bottom of the picture 320 pixels in front, so the land is not seen cut. The tanks stand in the middle of the plane. Where the plane has no dirt, what is in front of it is left out of the picture, and the slopes are never higher than the ground that is played on. So nothing hides it. A lighter edge shows where the plane is, as it is that which a shot hits.
- The picture above is from when the land was cut open 60 pixels in front of the plane ([issue 616](https://github.com/jussikinnula/scorch/issues/616)).
- `plane_test.gd` compares every pixel of the plane of play with the dirt of the game, before, during and after the Nuke, from three places of the eye. In 18 pictures no pixel differs. Between the middles of the pixels the edge goes straight, so that it has no steps in a larger window. The flat field is checked by the same test.
- **What is behind the plane of play curves down and goes into haze**, as on the back of a hill. In the first trial it went on level in the same colours, and in a real game a pit that a shot flies through then looked like solid ground.
- A ball seen from the side is drawn out long, so the fire and the shield are drawn as seen straight ahead. They cover what they reach in the plane of play.

## How it is made

- **`depth_field.gd`** takes the place of the flat field under `main.gd`. It is the flat field (`Field`) with another look: the messages, the dirt, the falling and the times are the same code, and nothing of them was changed.
- **The dirt** (`body.gd`, `dirt.gdshader`) has 8 slices in front of the plane of play and 14 behind it, to 250 pixels, each a `Terrain` of its own. Those behind get the same changes, but an explosion is a ball, and digs a smaller circle the further behind a slice is. A shader looks in from slice to slice until it meets dirt, so there are no models of the land to make again when it is dug.
- **The slopes in front** are laid anew from the plane of play at each change, and not dug: a crater runs down the slope as a hollow, a ball of dirt is a mound, and what has slid leaves no wall of splinters. What is open under the ground, as a tunnel, is open to the viewer. While dirt falls in the plane, the slope sinks with it. Where a digger or a sandhog has left slits narrower than 24 pixels, the slope goes on over them and is only cut open there: laid from their bottoms, it left the teeth between them standing as walls. Rock shows here and there on them, most of all where they are steep.
- **Trees and stones grow on the slopes in front** (`growth.gd`), of the kinds of the land and in the same places in each round of the same seed. They are only seen: no shot stops at them, and they are not the trees of the game. An explosion throws those that are in it, or go with its crater, nukes and Napalm light the trees near them, and those stand charred when the fire has gone out. None stands where it would be seen before the sky, a tank or a crater. They sink with the ground, and go when it is dug away. The switch for the trees hides the trees, and the stones stay. On an Apple M5 Max they take about 0.2 ms of the graphics chip at 1920×1080.
- **Napalm runs down the slopes in front** (`streams.gd`), in streams of their own length, up to 146 pixels from the plane of play, with small flames and black ground after them. It is only seen: what burns in the game is the pool in the plane. It lights the trees that it comes to. No flame comes up over the ground that is played on. On an Apple M5 Max the time it takes of the graphics chip could not be told from the measuring, with 123 flames at 2560×1440, and the script takes about 0.2 ms of a frame.
- **What burns on the slopes lights the ground around it, and smokes** (`slope_fires.gd`). The fires are too many for a lamp each, so how bright it is around them is told to `dirt.gdshader` as a coarse map of the slopes from above, with cells of 32 pixels, and the shader works out the light from it. Only the ground is lit so, not the trees and the stones. The smoke is made as that of the trees of the game, but paler, as black smoke cannot be seen before the ground. `smoke.gdshader` thins it out towards the edges of the ground of the plane of play, so that it is nowhere before the sky, a tank or an open tunnel.
- **Burnt slopes stay black** when a second pool comes to them: how far the Napalm has run down is kept for each column, until its ground is dug or covered.
- **A tree or a stone that an explosion throws can be before the sky** for a moment, as those of the game. It flies for 1.4 seconds at most, among the sparks and the stones of the explosion, and was left so.
- **Liquid Dirt** is not poured into each slice behind, whose hollows are of other sizes: the slices rise as much as the plane of play does, and no higher than it.
- **The land goes on behind.** It starts as the ground of the plane of play, and the further away it is the more it is a land of its own: cliffs wear down to slopes, and ridges rise. After the last slice it is a model that cannot be dug (`hills.gdshader`), and becomes the far hills. It sinks as it goes, or the high eye would see it cover the sky.
- **Behind a crater the ground slides down**, rounded off so that ragged ground makes no ribs there, and what has been dug there is dark. Without that a hill that was left standing behind a crater looked like ground that can be hit. Behind a narrow tunnel or shaft it stands, or the sky would be seen through the hill.
- **Light**: the sun casts shadows, and the lights of the flat field are lamps, the strongest with shadows. There is haze in the air, and the edges of a new crater glow for a while.
- **The fire** is that of the flat field, cut by the dirt it is in. Sparks and stones are particles.
- **Shadows**: the sun casts those of the land and the tanks. Those of the shots and of the smoke are worked out in `dirt.gdshader`, for the smoke is a pane whose shader makes the ball: they lie on the ground under what casts them, wider and fainter the higher it is, and they darken the tanks too.
- **The tanks** (`tanks.gd`) are made by code after real ones: a T-34/85, a Tiger I (heavy), a Puma (car), an Sd.Kfz. 251 (half-track), the turret of a Panther on concrete (bunker) and an anti-aircraft tank on the hull of a Panzer IV (triple). The hovercraft is of our own. They are in dull paint with darker patches, and a band on the turret and the name have the colour of the player. They are as wide as in the game, and the gun turns around the same point and is as long.
- **A tank under the ground** is drawn over the dirt in the original (`docs/ORIGINAL.md`, "Dirt weapons"), in the web game and in the flat field. With depth it is seen faintly through the dirt, in the colour of its player and with a dark edge (`buried.gdshader`), so that it is found and the way its gun points is seen, but it is plain that it is buried. Only what the dirt hides is drawn so: of a tank that is half buried the rest is as always, and so is a gun that points into a cliff. How strong it is is our own choice.
- **The shots** (`shots.gd`, `shot.gdshader`) are made by code too: nothing was downloaded. Each is the shape that it has in the web game (`client/projectileShapes.ts`), with the same measures and colours, made round: the frog of the Leap Frog, the skull of the Death's Head, the drills, the spiral of the rollers. So have the warheads, the bombs of a Funky Bomb and the two halves of the case of a MIRV. Where they are and how large is asked of the flat field (`place_of` in `projectiles.gd`). In one thing they differ from it: what has an upper side, as the frog, rolls over at the top of its way and does not fly on its back to the left. The first shot of a kind takes up to about 10 ms to make (on an Apple M5 Max that had other work), and it is kept.

![Each shot in the flat field, and under it with depth, from a window of 3840×2160](pictures/shots.jpg)

- **The parachutes** (`parachutes.gd`) are canopies of twelve gores, every other in the colour of the player, as large as the flat ones and lit as the tanks are. They unfold as the tank begins to fall, and sink behind it when it has landed.
- **Rain and snow** (`drops.gd`) fall in the room, from 420 pixels in front of the plane of play to 800 behind it. The land hides those behind it, those further away are smaller and fainter, and fires light them. They come in the same rounds and at the same times as the flat ones, whose clock they go by (`weather.gd`). The small rain cloud of a day sky is a part of the sky, far behind.
- **Beams and traces are the flat ones**, drawn over the picture, and are meant to stay so. They lie in the plane of play, where a shape in 3D would be seen at the same pixels, and nothing may hide where a beam hits or where a shot went. The beams are lamps too, so they light the land and what falls.

![Before and after: a parachute and rain, and snow at night](pictures/air.jpg)

Above, the flat parachutes, rain and snow over the picture, and below those in the room.

The tests, from the root of the repository. The CI runs those with `--headless`, and has no graphics card for the others:

```
godot --headless --path godot --script depth/body_test.gd
godot --headless --path godot --script depth/growth_test.gd
godot --headless --path godot --script depth/streams_test.gd
godot --headless --path godot --script depth/tanks_test.gd                # when a tank is shown through the dirt
godot --headless --path godot --script depth/shots_test.gd                # each weapon has its model
godot --headless --path godot --script depth/air_test.gd                  # the parachutes, the rain and the snow
godot --path godot --script depth/plane_test.gd --resolution 1280x720     # needs a graphics card
godot --path godot --script depth/clouds_test.gd                          # and so does this
godot --path godot --script depth/burnt_test.gd                           # and this: what Napalm has burnt, on slopes and walls, and the smoke
godot --path godot --script depth/buried_test.gd                          # and this: a tank under the ground, and its gun
```

`skies.gd` plays a few shots under each sky and saves pictures of the same moments with depth and flat.

## What it costs

A round of the small game with shots, played by `slice_test.gd` with `--measure=1` on an RTX 4060 Ti, one run of each. The look is changed twice in the middle of it:

| On the graphics chip | 1280×720, flat | with depth | 2560×1440, flat | with depth |
| -------------------- | -------------- | ---------- | --------------- | ---------- |
| Median               | 1.2 ms         | 2.1 ms     | 2.0 ms          | 6.2 ms     |
| 99 of 100 frames     | 2.8 ms         | 2.6 ms     | 3.6 ms          | 7.3 ms     |

**The longest whole frame was 69 ms**, when the look was changed for the first time; the beginning of the round took 45 ms. It was about 0.3 s before the shapes of the tanks were made while the menu is open, both fields were kept, and the land was made by 4 threads and not by 24, which held each other up.

**The quality in the settings** (`QUALITIES` in `depth_field.gd`), on the graphics chip in the same scene with two wrecks and a sun. The medians of two turns of each, on the RTX 4060 Ti without waiting for the screen, drawn to a picture of that size:

| Quality | What is in 3D                                                                                                         | 1280×720, flat | with depth    | 2560×1440, flat | with depth |
| ------- | --------------------------------------------------------------------------------------------------------------------- | -------------- | ------------- | --------------- | ---------- |
| High    | Every pixel, with shadows, dark corners, haze and smooth edges                                                        | 0.7 ms         | 2.1 to 2.6 ms | 3.6 to 4.2 ms   | 8.2 ms     |
| Medium  | 3 of 4 pixels each way, coarser shadows, less smooth edges, no dark corners and no haze                               | 0.7 ms         | 1.3 to 1.8 ms | 4.5 ms          | 5.4 ms     |
| Low     | Every other pixel each way, no shadows but the soft ones under things, and no rays of the sun, also in the flat field | 0.4 ms         | 0.6 ms        | 1.9 ms          | 1.6 ms     |

In the flat field medium is the same as high, and the difference between them is that of the measuring.

The first trial, measured in parts:

RTX 4060 Ti, Core Ultra 9 285K, Windows 11, without waiting for the screen. Two runs of each with other programs open: the means of the two, and the longest frame of both. The time is that of the graphics chip. With depth 1280×720 was on a second screen of 60 Hz, and the rest on the main one of 165 Hz.

| Part of the round             | 1280×720, flat | with depth | 2560×1440, flat | with depth | Longest whole frame with depth |
| ----------------------------- | -------------- | ---------- | --------------- | ---------- | ------------------------------ |
| Quiet (1 to 3.9 s)            | 0.6 ms         | 1.6 ms     | 3.4 ms          | 6.7 ms     | 10.8 ms                        |
| The Nuke goes off (to 4.75 s) | 0.7 ms         | 1.8 ms     | 4.3 ms          | 7.0 ms     | 11.7 ms                        |
| The crater is dug (to 5.1 s)  | 0.8 ms         | 1.8 ms     | 4.6 ms          | 7.2 ms     | 7.7 ms                         |
| Fire and smoke (to 6.8 s)     | 0.9 ms         | 1.8 ms     | 4.3 ms          | 7.1 ms     | 8.0 ms                         |
| The dirt falls (to 7.4 s)     | 0.8 ms         | 1.8 ms     | 4.2 ms          | 7.0 ms     | 8.5 ms                         |

- **The slopes in front**, drawn at 1920×1080 by turns with the land that was cut, on an Apple M5 Max on 2026-12-31 while it had other work, the medians of three turns of each: 4.9 ms by day where the cut took 4.4 ms, and 5.4 ms in a cavern where it took 3.5 ms. A change of the land takes the threads about 22 ms, twice what it did, and the frame about as long as before. The tables above are from before the slopes.
- **The light and the smoke of the fires on the slopes**, by turns with and without them at 2560×1440 on an Apple M5 Max on 2026-12-31, while it had other work: with 359 flames, 32 burning trees and 374 puffs at once, which is many, the difference on the graphics chip was smaller than that between two measurements, and the script took about 0.9 ms more of a frame.
- **Rain and snow** cost no more than the flat ones: at 1280×720 on an Apple M5 Max, by turns in one run while the computer had other work, the difference was smaller than that of the measuring. Medium draws 70 % of the drops and low 30 %.
- **Digging does not hold up a frame.** The plane of play is dug at once, and the slices beside it by other threads: they are a few frames late, behind the fire.
- **The first start took about 3 seconds longer**, when the programs of the graphics chip were made. After that the first second had one frame of about 45 ms, and once of 0.9 s.
- **The slices are the first thing to save on**, and then shadows and smooth edges: `--without` shows what the last two cost.
- **While the computer had other work** the same scene took up to 10 ms at 2560×1440.
- **Only this computer was measured.** On a weaker graphics chip or a Mac nothing is known.

## What is not good yet

![Other rounds of the same recording](pictures/rounds.jpg)

The pictures are from before the slopes in front.

- **How it is to aim in it** has been looked at in pictures of played rounds, but only people who play it can tell.
- **After a digger or a sandhog** the plane of play itself is ragged, with teeth and slits a few pixels wide: that is the dirt of the game, the same as in the flat field, and stays. A thin tooth that stands alone in a wide hollow still looks like a post.
- **A wreck under the ground** is not seen. Only the tanks that are still played are shown through the dirt.
- **What is still flat**: Napalm on the ground, the flames and the smoke of the shots, the dust, beams and traces, drawn over the picture: rain and snow in front of them are seen behind them.
- **Dirt that is poured, balls of dirt and tunnels** have been looked at in pictures of a field that was dug on purpose, and look right there. A tunnel is as deep as the land is, and dark.
- **Under the Cavern sky** a fire deep in the cavern lights the ceiling and the slopes from behind, with no shadows, and the mushrooms shine a little.
- **When a tank blows up** a frame took 14 to 20 ms, also when five did at once (one run of each at 1280×720, on the computer above). Five burning wrecks and their smoke took 0.2 to 0.3 ms more of the graphics chip than the same round without them, which took 2.0 ms.
