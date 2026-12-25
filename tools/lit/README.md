# The field with light: a trial of WebGL 2 without an engine

A trial for [issue 529](https://github.com/jussikinnula/scorch/issues/529): can the web game have the looks of the experiment in Godot ([pull request 531](https://github.com/jussikinnula/scorch/pull/531)) by itself? It is off, and nothing in the game leads to it. It is turned on by `?light=1` before the hash of the address, in any view with a field:

```
http://localhost:4100/?light=1#/solo
```

![The same moments of a recorded game: the canvas, the trial and Godot](pictures/comparison.jpg)

## How it is built

`client/lit` draws the sky, the dirt with the light in it, the nukes (also the last ball of a Funky Bomb) with what they throw, and the glow. The canvas of the game, which then has only what is on the field, is laid on that as a texture. So the tanks, the names, the shots, the beams, the other explosions, the rain and the snow are drawn by the code that they always are, and every weapon works. When there is no WebGL 2, or the graphics chip lets it go in the middle of a round, the canvas draws all of the field again.

What burns, for how long, and when a flash may come are the rules of the canvas (`blasts.ts`, `landGlow.ts`, `nukeFlash.ts`), and the fire is made of the same block of noise (`fireFilm.ts`): they are not in two places. The shaders are after those of the Godot experiment, but the light through the dirt is worked out on a picture half as fine as the field, the relief of the rock once a round, and a fire on a picture of at most 720 pixels, so that a large screen costs less.

**Why no library.** A frame is about ten pictures, each drawn from the one before it, and the programs that draw them would be the same with a library. There is no scene of things for one to keep.

| Bundled and minified, with only what this would use | Size   | With gzip |
| --------------------------------------------------- | ------ | --------- |
| This trial, all of it                               | 31 kB  | 11 kB     |
| twgl.js 7.0.6                                       | 41 kB  | 11 kB     |
| regl 2.1.1 (WebGL 1)                                | 121 kB | 39 kB     |
| Three.js 0.188                                      | 535 kB | 131 kB    |
| PixiJS 8.24 (its whole ready-made file)             | 921 kB | 257 kB    |

The sizes of the libraries come on top of the shaders and the code that uses them.

## Measured

### In a browser

The game of `godot/example.jsonl`, in headless Chrome on one PC (Core Ultra 9 285K). "4K, slowed" is 3840×2160 with the processor slowed four times. The display holds the frames to 165 a second. Quiet is from 1 to 3.5 seconds into the round, and the nuke from 4 to 7.4.

On an **RTX 4060 Ti**, the lowest and the highest of three runs:

|                              | The canvas       | The trial                                     | Godot                       |
| ---------------------------- | ---------------- | --------------------------------------------- | --------------------------- |
| 1280×720, quiet              | 158–159 fps      | 142–159 fps                                   | 165 fps                     |
| 1280×720, a nuke             | 159–161 fps      | 165 fps                                       | 164 fps                     |
| – its longest frame          | 57–77 ms         | 6–13 ms                                       | 23–24 ms                    |
| 4K, slowed, quiet            | 149–158 fps      | 120–156 fps                                   | 111–145 fps                 |
| 4K, slowed, a nuke           | 157–159 fps      | 151–162 fps                                   | 86–107 fps                  |
| – its longest frame          | 57–62 ms         | 29–35 ms                                      | 75–78 ms                    |
| To join the game, 1280×720   | 0.1 s            | 0.1–0.2 s, and the light is seen at 1.1–1.3 s | 2.6–3.3 s                   |
| To join the game, 4K, slowed | 0.4–0.5 s        | 0.5–0.6 s, and the light is seen at 1.5–1.9 s | 4.8–5.3 s                   |
| To download                  | the game, 1.1 MB | 31 kB more (11 kB with gzip)                  | 33.6 MB, 7.8 MB with Brotli |

On the **Intel graphics in the processor** of the same PC, which is much weaker, one run at 1280×720 and two at 4K:

|                    | The canvas  | The trial | Godot     |
| ------------------ | ----------- | --------- | --------- |
| 1280×720, quiet    | 142 fps     | 163 fps   | 140 fps   |
| 1280×720, a nuke   | 164 fps     | 165 fps   | 106 fps   |
| 4K, slowed, quiet  | 93–108 fps  | 52–57 fps | 20–21 fps |
| 4K, slowed, a nuke | 104–107 fps | 54–56 fps | 15 fps    |

How long the graphics chip draws a frame of WebGL at 4K, in the middle of one run (that of the canvas is not known, as it is not WebGL):

|                        | The trial | Godot   |
| ---------------------- | --------- | ------- |
| RTX 4060 Ti, quiet     | 1.6 ms    | 7.6 ms  |
| RTX 4060 Ti, a nuke    | 3.2 ms    | 8.7 ms  |
| Intel graphics, quiet  | 8.1 ms    | 42.1 ms |
| Intel graphics, a nuke | 10.4 ms   | 60.1 ms |

What to keep in mind:

- **No TV and no phone has been measured**, nor Safari, Firefox, a Mac or Linux. The Intel graphics are the weakest that was tried, and a TV can be weaker.
- The web game has its bar under the field, so at 4K its canvas is 3840×2013, 7 % less than the 3840×2160 of Godot. At 1280×720 it is 1280×669.
- The trial has less of its own to draw than Godot: the tanks, the shots and the texts are drawn by the canvas, whose time is in the frames a second but not in the times of the graphics chip.
- **The start stutters.** Chrome takes 0.5 to 0.9 seconds to open its first WebGL, during which the page stands still. The canvas is seen until the light comes, and the change from one to the other is seen. The longest frame of the quiet time (73 to 145 ms, once 23 ms) is from this.
- Every run was in a browser that was new, with nothing kept from before.

### In the application for Windows, beside Godot without a browser

The same game at the full speed of the processor, on the RTX 4060 Ti. The web game was in the application of `desktop/` (Electron 45, Chromium 156), and Godot was the desktop program with its best renderer (Forward+), started from its project. The display holds both to 165 frames a second. The canvas: one run. The trial: two runs. Godot: one run at 1280×720 and 2560×1440, two at 3840×2160.

|                     | The canvas | The trial   | Godot     |
| ------------------- | ---------- | ----------- | --------- |
| 1280×720, quiet     | 165 fps    | 162–165 fps | 165 fps   |
| 1280×720, a nuke    | 159 fps    | 165 fps     | 164 fps   |
| – its longest frame | 88 ms      | 9–12 ms     | 12 ms     |
| 2560×1440, quiet    | 158 fps    | 151–163 fps | 164 fps   |
| 2560×1440, a nuke   | 155 fps    | 165 fps     | 164 fps   |
| – its longest frame | 112 ms     | 10 ms       | 9 ms      |
| 3840×2160, quiet    | 161 fps    | 154–163 fps | 80 fps    |
| 3840×2160, a nuke   | 155 fps    | 165 fps     | 69–71 fps |
| – its longest frame | 104 ms     | 7–8 ms      | 15–20 ms  |

The graphics chip, for a frame:

|                   | The trial  | Godot        |
| ----------------- | ---------- | ------------ |
| 1280×720, quiet   | 0.1 ms     | 0.6 ms       |
| 1280×720, a nuke  | 0.3–0.5 ms | 0.8 ms       |
| 2560×1440, quiet  | 0.4–0.5 ms | 3.4 ms       |
| 2560×1440, a nuke | 0.7 ms     | 4.3 ms       |
| 3840×2160, quiet  | 1.0 ms     | 9.6–10.0 ms  |
| 3840×2160, a nuke | 1.3–1.6 ms | 12.2–12.4 ms |

- The times of the trial are medians and only of what WebGL draws, those of Godot are averages and of the whole picture. The trial also works out the light on a smaller picture, which Godot could do too.
- The first runs of Godot at 2560×1440 and 3840×2160 are left out. A nuke took longer at 2560×1440 than at 3840×2160 in them, so something else was using the graphics chip. What that was is not known, and other programs were open in the other runs too.
- The display is 3440×1440. The page was made 3840×2160 and shown smaller in the window. The window of Godot was that large.
- On the Intel graphics, one run: a nuke took the trial 2.7 ms at 1280×720 and 5.3 ms at 2560×1440 (165 and 152 fps), and Godot 5.4 and 22.6 ms (141 and 36 fps). At 3840×2160 the web game went down to 2001×1049 by itself, so that run tells nothing of 4K.
- WebGPU works in the application too, with compute shaders and a canvas that is set to HDR. That was only tried for being there: the trial does not use it, and the display was not in HDR.
- **No Mac has been tried.**

## To measure it again

`compare.mjs` tells how. With `--electron` it uses the application, after `npm ci` in `desktop/`. The recording and the web export of Godot are on the branch of pull request 531.

## What is missing

![The other skies](pictures/skies.jpg)

- Only the nukes are fire in space. The other explosions are pictures of the canvas on the lit field: they light the dirt, but do not glow, and neither do the beams and the shots, which throw no light either.
- The tanks are lit by the fires, but not by the sun, and cast no shadows into the haze.
- The dirt has the colours of the Godot experiment, not those of the game, which knows brick, moss, ice and more. New snow, wet ground, the aurora, the shooting stars, the rainbow and the small surprises in the sky are not there.
- The far hills are from the Godot experiment. Layers behind the land were tried before and not wanted (issue 464, `docs/PLAN.md`), so that is to be decided again, or they are left out.
- The close-up of the field on a phone is drawn by the canvas alone.
- The look has no setting, and the quality of the graphics changes only how many pixels it has.
