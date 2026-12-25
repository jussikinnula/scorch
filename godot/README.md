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
godot --path godot -- --picture=out.png --after=5,10   # saves out-5.png and out-10.png, and quits
```

The public server accepts only the addresses in its `ALLOWED_ORIGINS`, so this works with a server of your own.

## The dirt

`terrain.gd` makes the same changes to the dirt as `shared/sim/terrain.ts`. The examples in `shared/sim/fixtures/terrain.json` are written by a test of the web game, and this checks that Godot comes to exactly the same dirt:

```
godot --headless --path godot --import           # once, after a fresh checkout
godot --headless --path godot --script terrain_test.gd
```

The CI does not run it. The examples do not depend on Godot: another engine can be tested against them too.

## What is missing

The looks are placeholders: one sky, one colour of dirt, simple tanks, one explosion for every weapon. Dirt and tanks fall at once instead of being seen to fall. There are no sounds, speech bubbles, traces, walls or shop, and no QR code.

`PROTOCOL_VERSION` in `main.gd` is a copy. When the protocol of the game goes on, this screen says that the versions differ until it is brought up to date.
