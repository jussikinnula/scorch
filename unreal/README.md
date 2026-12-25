# A field with depth in Unreal

A trial for [issue 529](https://github.com/jussikinnula/scorch/issues/529), beside the one in Godot (`godot/depth` of pull request 537): the same recorded moment, a sunset and a Nuke, in Unreal Engine 5.9. It is not a game that can be played, and nothing in the web game depends on it.

![The web game, Godot flat, Godot with depth and Unreal with depth](pictures/comparison.jpg)

It watches a game as any spectator does. The server tells what happens, and the rules are those of the game.

![The shields, the weapons, the beams, the kinds of explosions and Napalm](pictures/weapons.jpg)

## To run it

It needs Windows, Unreal Engine 5.9 and the C++ tools of Visual Studio (the Build Tools are enough: "Desktop development with C++" and a Windows SDK). `<UE>` is the folder of the engine and `<here>` the full path of this folder.

```
<UE>\Engine\Build\BatchFiles\Build.bat ScorchEditor Win64 Development -Project=<here>\Scorch.uproject
<UE>\Engine\Binaries\Win64\UnrealEditor-Cmd.exe <here>\Scorch.uproject -run=pythonscript -script=<here>\tools\make_assets.py -AllowCommandletRendering
node godot/record.mjs play godot/example.jsonl
<UE>\Engine\Binaries\Win64\UnrealEditor.exe <here>\Scorch.uproject -game -windowed -ResX=1280 -ResY=720 -Server=ws://localhost:4198
```

The second makes the materials from `shaders/`: they are files of the engine that cannot be read in a review, so they are not in the repository. A game to give to others is made with `RunUAT.bat BuildCookRun -project=<here>\Scorch.uproject -platform=Win64 -clientconfig=Shipping -build -cook -stage -pak -archive -archivedirectory=<a folder>`.

`tools/show.mjs` writes another recording, which shows every shield, every weapon in flight, the beams, the kinds of explosions and Napalm in 20 seconds. It is played in the same way.

```
-Server=ws://...            # the server, or the recording
-Watch=abc123               # the code of the game
-Wait=12                    # seconds before it connects, while it makes its programs for the graphics chip
-Gas=none  -Ball=0          # without the simulated smoke, or without the ball of fire
-GasSize=192                # how fine the simulation is
-Pictures=C:\p -After=3,5   # takes pictures so many seconds after the start of the field, and ends
-Parts=4,8                  # writes how long the frames took until each of these times to the log
-Profile=2.5                # writes what the graphics chip spent its time on
"-Set=r.ScreenPercentage 50;r.VSync 0"   # settings of the engine
```

## How it is made

- **`Land`** is the dirt: the plane of play and slices in front of it and behind it, dug by the messages of the server. It has the shapes of the Godot trial, with ridges that go on into the distance. A surface is laid over the slices, in ten pieces, and only the pieces that change are made again.
- **`ScorchField`** is everything else: the messages, the tanks, the shields, the shots, the explosions, the beams, the light and the camera. The camera is that of the Godot trial, so the plane of play fills the window as the flat field does.
- **The light** is Lumen with ray tracing, virtual shadow maps and volumetric fog, all from the engine. The sky is painted as in Godot: the one of the engine did not suit an eye that looks down on the land.
- **The fire** is that of the web game and the Godot screen, line for line, with their ways to burn. Behind that of a large explosion rises **smoke that is simulated** while the game runs (NiagaraFluids, a plugin of the engine). It is never twice the same, so nothing in the game may depend on where it is.
- **The shields** are those of `client/components/shieldBubble.ts`, with what happens to them. The ring is drawn around the tank as in the web game, 9 pixels above the point that the rules measure from, and is seen faintly where it is under the ground.
- **The weapons** are the shapes of `client/projectileShapes.ts`, from the pictures that `godot/shapes.mjs` writes, lit by the lights of the scene.

## What it costs

RTX 4060 Ti and Core Ultra 9 285K, the packed game (Development), two runs of each, without waiting for the screen, on a main screen of 165 Hz with other programs open. The time of the graphics chip for a frame:

|                   | 1280×720 | 2560×1440 | 2560×1440 without the simulated smoke | Godot with depth, 1280×720 | Godot with depth, 2560×1440 |
| ----------------- | -------- | --------- | ------------------------------------- | -------------------------- | --------------------------- |
| Quiet             | 4.7 ms   | 12.2 ms   | 12.2 ms                               | 1.6 ms                     | 6.7 ms                      |
| The Nuke goes off | 9.3 ms   | 18.4 ms   | 14.2 ms                               | 1.8 ms                     | 7.0 ms                      |
| The crater is dug | 10.9 ms  | 19.8 ms   | 14.5 ms                               | 1.8 ms                     | 7.2 ms                      |
| The fire burns    | 10.7 ms  | 19.5 ms   | 13.8 ms                               | –                          | –                           |
| The dirt falls    | 11.0 ms  | 19.7 ms   | 14.0 ms                               | 1.8 ms                     | 7.0 ms                      |

The numbers of Godot are those of pull request 537, measured at another time, with part of them on another screen, and the two scenes do not do the same work: this one has light that bounces from the land, fog with volume and simulated smoke. The table without the smoke is from one run.

- **The longest whole frame** was 21 ms at 1280×720 and 26 ms at 2560×1440. In the editor there were halts of up to 2 seconds when something was seen for the first time, and the very first run of a packed game had one of 0.14 s.
- **At 2560×1440 it does not keep 60 frames a second while the smoke is there.** Drawn at half the size and enlarged by the engine it takes 5.9 ms when quiet and about 12 ms while the smoke is there.
- Turning ray tracing off changed almost nothing, and turning Lumen off saved less than a millisecond, as it runs beside the rest. The dearest parts of a quiet frame are the smoothing of edges (2.8 ms), the fog (2.1 ms) and the land (1.9 ms).
- **Making the land again** takes 5 to 7 ms of the processor for the crater of a Nuke (44 000 triangles), and 3 to 6 ms a frame while its dirt falls.
- **The game to give to others (Shipping) is 489 MB**, without the 242 MB of debugging information: 245 MB of it is content and 187 MB the program. Nothing has been done to make it smaller. To pack it took 5 to 15 minutes. It was run twice with pictures of the same moments, but its frames were not measured, as it writes no log.
- **It starts in 2 to 3 seconds from an SSD.** From the busy hard disk it had shown no window after 100 seconds.
- A small change of the code takes from 12 seconds to 4 minutes to build. With the engine on a hard disk that other programs were reading as well, one build took 22 minutes.

No other computer, and no Mac, has been measured.

## What is missing

- Sound, music, the weather, traces, parachutes, bubbles of talk, the shop, the lists and the results.
- Dirt that is added (the dirt weapons, Liquid Dirt), caves and ceilings: only what digs and what falls is shown. Napalm does not scorch the ground, and a beam leaves no glow in the dirt.
- Tanks of other types, and the other skies.
- No test compares the plane of play with the dirt of the game pixel by pixel, as the one in Godot does. The places of the tanks and the shield were looked at in pictures.
- What moves was looked at in pictures only, and not in a real game.
