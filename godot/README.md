# SCORCH in Godot: an experiment

A screen of SCORCH made with Godot 4.8, to find out what a game engine would bring ([issue 529](https://github.com/jussikinnula/scorch/issues/529)). It is not part of the game: nothing builds or deploys it, and it may be thrown away.

It is a client of the usual server, and only shows what the server tells ([the protocol](../docs/PROTOCOL.md)). The players join with their phones or browsers as always.

## To run it

Start the game with `npm run dev`, and then, with the Godot binary as `godot`:

```
godot --path godot                               # a hotseat screen: join with the code it shows, Enter starts
godot --path godot -- --watch=abc123             # watches the game with this code, beside the web game
godot --path godot -- --server=ws://host:4101    # another server
godot --path godot -- --players=2                # the game starts by itself when two have joined
godot --path godot -- --picture=out.png --after=5,10   # saves out-5.png and out-10.png, seconds into the round, and quits
```

The public server accepts only the addresses in its `ALLOWED_ORIGINS`, so this works with a server of your own.

## The dirt

`terrain.gd` makes the same changes to the dirt as `shared/sim/terrain.ts`. The examples in `shared/sim/fixtures/terrain.json` are written by a test of the web game, and this checks that Godot comes to exactly the same dirt:

```
godot --headless --path godot --import           # once, after a fresh checkout
godot --headless --path godot --script terrain_test.gd
```

The CI does not run it. The examples do not depend on Godot: another engine can be tested against them too.

## The looks

![The same moments of a game in the web game and in Godot](comparison.jpg)

The same three moments of one game, about a tenth of a second apart at most. What the engine is used for:

- **Light that comes through the field** (`shaders/dirt.gdshader`, `shaders/air.gdshader`): the sun and the fires light the edges that face them, and hills cast shadows on the dirt and into the haze.
- **Fire and smoke as a volume** (`shaders/fireball.gdshader`), with sparks and stones as particles of the graphics chip.
- **A picture with more than white in it** (HDR): what is hot glows, and the sun shines past the edges of the hills. A wave of pressure bends the picture (`shaders/lens.gdshader`).

On an RTX 4060 Ti a frame of this game took the graphics chip 0.6 ms when quiet and about 3 ms at most while a Nuke went off, in a window of 1280×720, and at most 5.4 ms in 2526×1421. It has not been measured on anything slower.

Most of it is shaders, which WebGL 2 could run in the web game too: the engine gives the glow, the particles and the tools, not the only way to look like this.

### To compare it again

`record.mjs` records what a spectator is told, and plays it to any screen that watches: the web game too, with `API_URL` set to its address. `example.jsonl` is the game of the picture:

```
node godot/record.mjs play godot/example.jsonl
godot --path godot -- --server=ws://localhost:4198 --watch=aaaaaa
```

## What is missing

Every weapon has the same explosion, and every type of tank looks the same. The tanks are harder to tell from the land than in the web game. Dirt falls at once instead of being seen to fall. There are no sounds, speech bubbles, traces, walls, weather or shop, and no QR code.

`PROTOCOL_VERSION` in `main.gd` is a copy. When the protocol of the game goes on, this screen says that the versions differ until it is brought up to date.
