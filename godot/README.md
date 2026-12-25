# SCORCH in Godot: an experiment

A screen of SCORCH made with Godot 4.8, to find out what a game engine would bring ([issue 529](https://github.com/jussikinnula/scorch/issues/529)). It is not part of the game: nothing builds or deploys it, and it may be thrown away.

It is a client of the usual server, and only shows what the server tells ([the protocol](../docs/PROTOCOL.md)). The players join with their phones or browsers as always.

## To run it

Start the game with `npm run dev`, in a terminal of its own that is left open, and then, with the Godot binary as `godot`:

```
godot --path godot                               # a hotseat screen: join with the code it shows, Enter starts
godot --path godot -- --watch=abc123             # watches the game with this code, beside the web game
godot --path godot -- --server=ws://host:4101    # another server
godot --path godot -- --players=2                # the game starts by itself when two have joined
godot --path godot -- --picture=out.png --after=5,10   # saves out-5.png and out-10.png, seconds into the round, and quits
godot --path godot -- --page=http://host:4100    # where the phones join, when the QR code tells a wrong address
godot --path godot -- --sound=0                  # without sound; M turns it off and on
```

The QR code leads to the web game: at port 4100 of this computer when the server is on it.

The public server accepts only the addresses in its `ALLOWED_ORIGINS`, so this works with a server of your own.

## The dirt

`terrain.gd` makes the same changes to the dirt as `shared/sim/terrain.ts`. The examples in `shared/sim/fixtures/terrain.json` are written by a test of the web game, and this checks that Godot comes to exactly the same dirt:

```
godot --headless --path godot --import           # once, after a fresh checkout
godot --headless --path godot --script terrain_test.gd
```

The CI does not run it. The examples do not depend on Godot: another engine can be tested against them too.

The QR code has a test of the same kind, against the codes of the web game: `qr_test.gd`. So have the arcs of the bombs of a Funky Bomb: `funky_test.gd`.

## The sounds

They are the sounds of the web game: `sounds.mjs` runs its `client/sound/effects.ts` in Chrome and writes what comes out as files in `sounds/`. It needs Chrome and ffmpeg, and is run again when the sounds of the game change:

```
node godot/sounds.mjs
```

`weapons.json` tells what each weapon sounds and flies like, and is written by a test of the web game (`client/sound/godotWeapons.test.ts`). The music is not copied, for it is 44 MB: on the desktop it is played from `client/assets/music`, and in a browser from `music/` beside the page. `record.mjs` serves it there, and a page of another kind has to do the same.

## The looks

![The same moments of a game in the web game and in Godot](pictures/comparison.jpg)

The same moments of two games, about a tenth of a second apart at most. What the engine is used for:

- **Light that comes through the field** (`shaders/dirt.gdshader`, `shaders/air.gdshader`): the sun and the fires light the edges that face them, and hills cast shadows on the dirt and into the haze.
- **Fire as a solid in space** (`shaders/fireball.gdshader`): billows from the same block of noise as in the web game, which burn and soot over by its rules, and which the light falls on. Sparks and stones are particles.
- **Light on the shots** (`shaders/projectile.gdshader`), see below.
- **A picture with more than white in it** (HDR): what is hot glows, and the sun shines past the edges of the hills. A wave of pressure bends the picture (`shaders/lens.gdshader`).

### The shots

![The shots in the web game, above, and in Godot](pictures/shots.jpg)

The shapes are those of the web game: `shapes.mjs` runs its `client/projectileShapes.ts` and writes their colours, and which way their surfaces face, to `shapes.png`. It also writes the noise of the fire, `billows.png`. It is run again when they change:

```
node godot/shapes.mjs
```

The bombs that a Funky Bomb throws are told at one or two places each, so `funky.gd` works out their arcs from how they fly, as the web game does.

### The rest of the game

![Lightning in the rain, a death beam in the snow, the shop and the lobby](pictures/parts.jpg)

The shots, the beams, the shields, the traces, the parachutes, the speech bubbles and the edges of the field follow the rules and the colours of the web game, and it rains and snows in the same rounds. The snow, the shields and the death beam are from a recording made by hand, to have them all in one picture. The lobby, the results and the shop are shown as on the big screen of the web game, but simpler.

### In the renderer of the browser

![Forward+ beside Compatibility](pictures/renderers.jpg)

A web export can use only the Compatibility renderer. It was tried on the desktop with `--rendering-method gl_compatibility`: nothing is missing from it, but the colours are lighter and the glow is weaker.

The time of a frame on the graphics chip (RTX 4060 Ti, on the desktop, before the particles were moved to the processor and with the first look of the fire), the game of `example.jsonl` with a Nuke, one run of each:

| Renderer      | Window    | Quiet, on average | Nuke, on average | At most |
| ------------- | --------- | ----------------- | ---------------- | ------- |
| Forward+      | 1280×720  | 0.6 ms            | 1.9 ms           | 2.8 ms  |
| Compatibility | 1280×720  | 0.6 ms            | 1.7 ms           | 2.9 ms  |
| Forward+      | 2526×1421 | 3.4 ms            | 4.6 ms           | 5.5 ms  |
| Compatibility | 2526×1421 | 2.6 ms            | 3.7 ms           | 4.6 ms  |

The most is without the first second, when the programs of the graphics chip are made. The longest whole frame after it was 13 to 17 ms. Nothing slower has been measured.

### In a browser

It needs the export templates of Godot 4.8 (only `web_nothreads_*` of them):

```
mkdir -p dist/godot
godot --headless --path godot --export-release Web
node godot/record.mjs play godot/example.jsonl
```

Then `http://<the computer>:4198/?watch=aaaaaa&frames=1` shows the recorded game on any device in the same network, and tells how many frames it drew in each second. The options are the same as on the command line, and the server is the one the page came from unless `server=` tells another.

Measured in headless Chrome on a PC with an RTX 4060 Ti, one run of each (the start: eight), beside a production build of the web game in the same recorded game:

|                                                    | Godot                                          | The web game               |
| -------------------------------------------------- | ---------------------------------------------- | -------------------------- |
| To download                                        | 33.6 MB, 10.7 MB with gzip, 7.8 MB with Brotli | 1.1 MB without compression |
| From opening the page to joining the game          | 2.7 to 4.3 s                                   | 0.1 to 0.4 s               |
| 1280×720, a Nuke                                   | 164 fps, the longest frame 24 ms               | 158 fps, 86 ms             |
| 3840×2160, the processor slowed four times, quiet  | 123 fps, 31 ms                                 | 151 fps, 184 ms            |
| 3840×2160, the processor slowed four times, a Nuke | 95 fps, 76 ms                                  | 148 fps, 70 ms             |

The web game chooses by itself how many pixels it draws, and this screen always draws them all. The graphics chip was not slowed, and that is what this look needs: **no TV and no phone has been measured.**

Most of it is shaders, which WebGL 2 could run in the web game too: the engine gives the glow, the particles and the tools, not the only way to look like this.

### To compare it again

`record.mjs` records what a spectator is told, and plays it to any screen that watches: the web game too, with `API_URL` set to its address. `example.jsonl` is the game of the picture:

```
node godot/record.mjs play godot/example.jsonl
godot --path godot -- --server=ws://localhost:4198 --watch=aaaaaa
```

## What is missing

The explosions differ by kind (fire, nukes, plasma, the colours of a Funky Bomb, dust), not by each weapon. The rain clouds and the rainbow of the day skies are not there, nor is the sound of a shot in flight, which is off by default in the web game. The settings of a game can not be changed on this screen: a hotseat game has the usual ones.

`PROTOCOL_VERSION` in `main.gd` is a copy. When the protocol of the game goes on, this screen says that the versions differ until it is brought up to date.
