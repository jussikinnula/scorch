# The performance bench

Scripts that play seeded stress scenes of the game in a browser and measure how it draws them (issue 413): the frame times and their distribution, the long frames, the start of a round, the memory over a long game, and where the time goes. They are tools of a measurement, not part of the game, and they supplement trying the game on real phones and screens; they do not replace it.

## What it measures

The real Screen (hotseat) or Play (online phone) view of a production build, with the real rules of the game (`server/rooms.ts`) in a worker in place of the server (`stress.worker.ts`). Every run of a scene is the same round: the same field, the same shots at the same moments, the same clock of the sky (`scenes.ts`). The scenes:

| Session   | Scenes                                                 | What it is                                                                       |
| --------- | ------------------------------------------------------ | -------------------------------------------------------------------------------- |
| `day`     | start, quiet, mirv, funky, nuke, napalm, chutes, smoke | A windy day with clouds: the large weapons one after another, parachutes, smoke  |
| `blast`   | start, blow10, wrecks                                  | Ten tanks blow up within 1.4 s, then burn                                        |
| `worst`   | start, all                                             | Everything at once: all ten fire the largest at night, five blow up              |
| `snow`    | start, storm, shots                                    | A snowstorm on the snow mountain in a hard wind, and shots into it               |
| `beams`   | start, beam3, funky, hidden                            | Three plasma beams at once, three Funky Bombs, a tab hidden for 20 s             |
| `storm`   | start, dry, rain                                       | A storm, dry and in heavy rain                                                   |
| `aurora`  | start, quiet                                           | The pink aurora with shooting stars                                              |
| `dirt`    | start, riot10, riot                                    | Ten Heavy Riot Bombs at once, then five Riot Bombs: dust and flying dirt         |
| `mud`     | start, one, pour, drying                               | One Liquid Dirt as in a game, then ten at once, wet while they flow, and drying  |
| `sparks`  | start, sparks4                                         | Four tanks go up in sparks one after another, at night                           |
| `diggers` | start, dig3, hang, disrupt, balls                      | Three diggers at once, an Earth Disrupter over much hanging dirt, six dirt balls |
| `charges` | start, charge10, charge5                               | Ten charges at once, then five one after another: jets of dust and dirt          |
| `falls`   | start, nuke3, mirv2, missile10                         | Nukes, MIRVs and Missiles whose hanging dirt falls: dust where it lands          |
| others    | start, quiet                                           | A quiet round under each sky                                                     |

A screen is written `<screen>-<gpu|soft>[-<slowdown>][:<quality>]`:

- `phone` 844x390 and `upright` 390x844 at 3 pixels to one (an iPhone 14), `hd` 1920x1080, `uhd` 3840x2160, `uhd2` 1920x1080 at 2, `wide` 3440x1440 (an ultrawide monitor) and `uhd8` 7680x4320.
- `gpu` draws with the graphics chip (Metal on a Mac, Direct3D 11 on Windows); `soft` draws all on the processor, as a phone whose browser does not use its GPU for the canvas. That is the hard case: everything a frame draws costs the main thread.
- `alt` draws with another graphics chip of the machine, e.g. the integrated one beside a graphics card: `BENCH_ADAPTER_LUID=high,low` names it by its adapter id, which `chrome://gpu` lists for each chip as `LUID={high,low}` and which changes when the machine restarts.
- The slowdown (`-4`) slows the main thread that many times, as a phone is slower than a desktop. It slows neither the workers nor the GPU process, so a real slow phone is worse than this in what they do.
- `:performance`, `:balanced` or `:ultra` chooses the quality of the graphics as the System menu would; without it the page is at Auto.

The columns of `stats.mjs`: frames a second over the scene and, in brackets, in its worst second; the time that 95 frames of 100 came within and the longest frame, in ms; and how many frames were longer than 33 ms (a stutter that is seen). For the start of a round, `f` is the time from the field being told to the frame that shows it: the end of the last frame of the start that took over 100 ms, as those are the frames that paint the round. A 60 Hz screen cannot show more than 60 frames a second (the browser of the bench follows the refresh rate of the machine's own screen: on a 165 Hz monitor it draws up to 165), so a scene that holds 60 tells only that there is time to spare: `run.mjs ... headroom` lets the frames run free to see how much.

## How to run it

On a Mac, or on Windows in Git Bash, with Node. Playwright is not a dependency of the game: install it apart, once.

```
mkdir -p ~/scorch-bench/pw && cd ~/scorch-bench/pw && npm init -y && npm i playwright@1.66.0 && npx playwright install chromium
export PLAYWRIGHT_DIR=~/scorch-bench/pw
```

Build the versions to compare (the working copy, and e.g. `main` checked out with `git worktree add`), then play them by turns:

```
tools/perf/build.sh ~/scorch-bench/dist-new
tools/perf/build.sh ~/scorch-bench/dist-old /tmp/scorch-main
node tools/perf/run.mjs out.jsonl ~/scorch-bench/dist-old,~/scorch-bench/dist-new phone-soft-4:performance,phone-soft-4:balanced,hd-gpu all 3
node tools/perf/stats.mjs out.jsonl
```

- `prof.mjs <build> <screen> <session>` tells where the time of each scene goes, in a build made with `MINIFY=false tools/perf/build.sh …`.
- `memory.mjs <out> <builds> <screen> <rounds> [all]` plays a long game and tells what is kept after each round. With `all` the tanks fire every weapon of the game by turns, not ten large ones: the most pictures of projectiles a game can make. With `BENCH_SITES=1`, and a build that is not minified, each round also tells how many canvases each place of the code has alive (`sites`: the functions that made them, their number and their pixels in thousands).
- `shots.mjs <build> <screen> <session> <dir>` takes pictures of a session, e.g. to compare the qualities.

Other programs on the machine disturb the numbers. Each run is begun when fewer than five cores are busy, and played again (up to four times) when others took more during it; what is still disturbed is marked so. That check does not see the GPU: close what uses it (a video, another browser) before measuring with `gpu`. Run each cell three times or more and read the medians: one run is an indication, not a result.

## Targets

- A 60 Hz screen shows every frame (60 fps, p95 16.7 ms) in a quiet round at every quality, on every screen.
- In the heavy scenes (ten tanks blow up, Funky Bombs, shots into a snowstorm) a phone slowed four times without its graphics chip stays above 50 fps at Balanced, with a handful of frames over 33 ms at most; "everything at once" is allowed to fall lower.
- In the same heavy scenes a 4K screen whose main thread is slowed four times, with its graphics chip (`uhd-gpu-4`, a TV), stays above 55 fps at Auto and Balanced, above 45 in its worst second, with three frames over 33 ms at most. Met on the Mac of the results of issue 508 below, and not on the Windows PC (the results after them): there 8 to 52 frames are over 33 ms at Balanced.
- The megabytes of the canvases do not grow round after round, and neither does the heap beyond a few MB.
- The number of canvases alive levels off within some ten rounds, and stays under 4500 however long the game and whatever is fired (`memory.mjs … 30 all`). It never falls by a thousand or more from a round to the next: that would be a cache letting go of all its pictures at once, also of those on the screen.

## Results of 0.125.0

On 18 December 2026, a MacBook with Apple silicon, while other programs kept 1.5 to 3 cores busy: an indication, not a precise result. The median of two runs on `phone-soft-4`, one run on the others. fps over the scene (in its worst second) and frames over 33 ms:

| `phone-soft-4`                  | 0.123.0      | Ultra        | Balanced     | Performance  |
| ------------------------------- | ------------ | ------------ | ------------ | ------------ |
| blast blow10                    | 21 (4) · 21  | 39 (22) · 11 | 54 (45) · 5  | 58 (50) · 1  |
| worst all                       | 17 (6) · 86  | 20 (10) · 99 | 36 (17) · 42 | 46 (24) · 12 |
| beams funky                     | 29 (5) · 26  | 45 (30) · 9  | 58 (50) · 1  | 60 (59) · 0  |
| day mirv                        | 43 (7) · 15  | 55 (45) · 3  | 58 (48) · 2  | 58 (50) · 2  |
| snow shots                      | 36 (20) · 29 | 38 (27) · 15 | 51 (41) · 4  | 58 (49) · 1  |
| aurora quiet                    | 40 (34) · 0  | 44 (42) · 0  | 60 (59) · 0  | 60 (59) · 0  |
| start of a round, longest frame | 0.67–1.13 s  | 0.65–1.15 s  | 0.52–0.83 s  | 0.42–0.70 s  |
| canvas                          | 2004×1170    | 2004×1170    | 1336×780     | 1002×585     |

- Ultra against 0.123.0 is what drawing only the changed columns of the background gained, with the same pixels.
- `phone-gpu-4`: 0.123.0 already about 58 fps; Balanced and Performance 58–60 with 0–2 frames over 33 ms where 0.123.0 had 2–8. The start of a round 380–600 ms, now 330–530 ms.
- `uhd-gpu`: 58–60 fps at every quality; Balanced draws all of 4K.
- Memory over 14 rounds (`phone-soft-4`, Auto): the heap grows from about 7.5 to 10 MB in both, with no climb that would be a leak; the canvases take 120–200 MB in 0.123.0 and 60–100 MB now.
- A frame of 150–230 ms at the first explosion of a scene, at every quality and with the graphics chip too, is the `AudioContext` made at the first sound. A real game makes it earlier, for the music of the lobby.

## Results of 0.155.0 on a phone

On 21 December 2026, a MacBook with an Apple M5 Max (18 cores), the median of three runs, while other programs kept about one core busy. A phone is played slowed four times, held sideways without its graphics chip (`phone-soft-4`, all sessions), upright without it (`upright-soft-4`) and sideways with it (`phone-gpu-4`), the last two in twelve sessions. fps over the scene (in its worst second) and frames over 33 ms:

| `phone-soft-4`                  | Ultra        | Balanced     | Performance | Auto         |
| ------------------------------- | ------------ | ------------ | ----------- | ------------ |
| quiet day                       | 60 (59) · 0  | 60 (60) · 0  | 60 (59) · 0 | 60 (59) · 0  |
| aurora quiet                    | 45 (42) · 0  | 60 (59) · 0  | 60 (60) · 0 | 60 (60) · 0  |
| blast blow10                    | 55 (42) · 3  | 58 (49) · 2  | 58 (48) · 2 | 58 (49) · 1  |
| worst all                       | 19 (8) · 115 | 35 (17) · 41 | 52 (39) · 4 | 38 (18) · 33 |
| beams funky                     | 51 (37) · 6  | 59 (56) · 2  | 60 (59) · 0 | 59 (56) · 1  |
| snow shots                      | 40 (28) · 15 | 56 (49) · 5  | 58 (51) · 2 | 57 (50) · 4  |
| dirt riot10                     | 42 (23) · 20 | 55 (46) · 4  | 58 (50) · 1 | 56 (48) · 4  |
| falls nuke3                     | 40 (29) · 19 | 54 (46) · 8  | 58 (52) · 2 | 55 (48) · 6  |
| diggers hang                    | 31 (3) · 18  | 36 (4) · 12  | 42 (5) · 14 | 38 (4) · 12  |
| start of a round, longest frame | 0.45–1.12 s  | 0.33–0.77 s  | 0.23–0.63 s | 0.32–0.77 s  |
| canvas                          | 2004×1170    | 1336×780     | 1002×585    | 1336×780     |

- **Sideways the targets are met**: a quiet round holds 60 fps under every sky at Performance, Balanced and Auto, and the heavy scenes stay above 50 fps at Balanced with 2 to 8 frames over 33 ms. Auto chooses the canvas of Balanced. The aurora at Ultra holds 45 fps, as in 0.125.0.
- **Nothing got slower since 0.125.0** in the cells that were measured then, though the light on the land, the contact shadows, the night glow, the trees, the shields and the sparks have come since. `blast blow10` at Ultra went from 39 to 55 fps and "everything at once" at Performance from 46 to 52; part of that may be the quieter machine.
- The scenes added since 0.125.0 (`dirt`, `mud`, `sparks`, `diggers`, `charges`, `falls`, `laser`) are at 54 fps or more at Balanced, but for `diggers hang`: much hanging dirt stutters at every quality (issue 505).
- **Upright without the graphics chip is two to five times slower** than sideways wherever something happens, though its canvas (748×540) has 0.4 times the pixels: `blast blow10` 27 (8) fps with 38 frames over 33 ms, `snow shots` 17 (4) with 52, `beams funky` 26 (3) with 27, "everything at once" 8 (1), at Balanced. A quiet day holds 60. The target of the heavy scenes is not met upright (issue 504). Upright was not measured for 0.125.0, nor with the graphics chip now.
- `phone-gpu-4`: 57–60 fps with 0 to 2 frames over 33 ms at Ultra, Balanced and Auto, also in "everything at once"; `diggers hang` 43 (6) with 14. The start of a round 270–530 ms at Balanced.
- Memory over 14 rounds (`phone-soft-4`, Auto): the heap grows from 8.9 to 12.5 MB, slowing down, and the canvases level at about 112 MB. The number of canvases alive grows every round, from 822 to 2114, and had not stopped: they are small ones, as the megabytes do not follow, but something keeps them.
- The longest frame of 150–183 ms in the scenes that begin with an explosion is the `AudioContext` of the first sound, as in 0.125.0.

## Results of 0.155.0 on a desktop

On 21 December 2026, a Windows PC with an NVIDIA GeForce RTX 4060 Ti (Direct3D 11) and 24 threads, at Auto, the median of three runs. The browser of the bench followed the refresh rate of the machine's screen, which was 165 Hz in some runs and about 130 Hz in others, so 130 to 165 fps is "every frame shown"; `hd-soft` is held to 60 by its software compositor. fps over the scene (in its worst second) and frames over 33 ms:

| Auto                            | `hd-gpu`      | `wide-gpu`    | `uhd-gpu`     | `uhd2-gpu`    | `hd-soft`    |
| ------------------------------- | ------------- | ------------- | ------------- | ------------- | ------------ |
| quiet rounds, every sky         | 129 (128) · 0 | 129 (128) · 0 | 165 (164) · 0 | 129 (128) · 0 | 60 (59) · 0  |
| blast blow10                    | 128 (122) · 3 | 127 (119) · 3 | 158 (137) · 3 | 126 (116) · 3 | 60 (60) · 0  |
| worst all                       | 126 (113) · 5 | 126 (113) · 5 | 156 (137) · 4 | 125 (114) · 4 | 59 (51) · 2  |
| beams funky                     | 130 (128) · 0 | 164 (157) · 0 | 164 (158) · 0 | 130 (126) · 0 | 60 (59) · 0  |
| snow shots                      | 128 (124) · 2 | 127 (119) · 2 | 160 (154) · 2 | 127 (122) · 2 | 60 (59) · 0  |
| diggers hang                    | 106 (29) · 18 | 130 (30) · 19 | 127 (26) · 19 | 103 (27) · 20 | 47 (10) · 19 |
| start of a round, longest frame | 0.18–0.41 s   | 0.20–0.41 s   | 0.19–0.42 s   | 0.17–0.42 s   | 0.15–0.37 s  |
| canvas                          | 1920×1005     | 3440×1341     | 3840×2013     | 3840×2010     | 1920×1005    |

- Every screen draws at full size at Auto, and every scene but one shows every frame, with 0 to 5 frames over 33 ms. The longest of them, 45–155 ms in the heavy scenes, are likely the `AudioContext` of the first sound, as on the Mac above; that was not checked on this machine.
- `diggers hang` stutters on every screen, with the graphics chip too: about 100 ms frames, 18 to 20 of them in the scene. The profile is that of the phone: `closePath` under `dirtOutline` takes 1154 ms of the scene on `hd-gpu` (issue 505).
- Without the graphics chip a desktop holds 60 fps in all but `diggers hang`, also in "everything at once".

## Results of 0.155.0 on a TV, 8K and integrated graphics

On 21 December 2026, the same Windows PC, the median of three runs of ten sessions. A TV is played as a 4K screen whose main thread is slowed four times, as the processor of a TV is slow: with the graphics chip (`uhd-gpu-4`) and without it (`uhd-soft-4`). `alt` is the Intel Graphics of the processor (Arrow Lake). fps over the scene (in its worst second) and frames over 33 ms:

| Scene                           | `uhd-gpu-4` Auto | `uhd-gpu-4:performance` | `uhd-soft-4:performance` | `uhd8-gpu` Auto | `uhd-alt` Auto | `hd-alt` Auto |
| ------------------------------- | ---------------- | ----------------------- | ------------------------ | --------------- | -------------- | ------------- |
| day quiet                       | 126 (125) · 0    | 126 (122) · 0           | 50 (48) · 0              | 130 (129) · 0   | 110 (107) · 0  | 129 (128) · 0 |
| blast blow10                    | 85 (10) · 30     | 108 (33) · 23           | 34 (21) · 29             | 122 (99) · 4    | 106 (102) · 2  | 128 (125) · 2 |
| worst all                       | 42 (9) · 73      | 88 (49) · 28            | 15 (8) · 133             | 111 (87) · 5    | 92 (78) · 7    | 128 (125) · 1 |
| snow shots                      | 37 (20) · 47     | 76 (43) · 14            | 23 (13) · 83             | 123 (112) · 4   | 99 (92) · 1    | 129 (125) · 1 |
| beams funky                     | 121 (83) · 5     | 126 (120) · 3           | 34 (23) · 32             | 128 (125) · 2   | 103 (96) · 2   | 129 (125) · 1 |
| diggers hang                    | 12 (1) · 47      | 49 (2) · 13             | 17 (1) · 27              | 94 (19) · 22    | 62 (14) · 27   | 82 (15) · 15  |
| start of a round, longest frame | 0.62–1.20 s      | 0.46–0.89 s             | 0.63–1.35 s              | 0.22–0.44 s     | 0.21–0.48 s    | 0.17–0.49 s   |
| canvas                          | 3840×2013        | 2001×1049               | 2001×1049                | 7680×4031       | 3840×2013      | 1920×1005     |

- 8K and the integrated graphics show every frame, or nearly, in all but `diggers hang` (issue 505). The integrated chip draws 4K at about 105 fps where the graphics card draws 130.
- A slowed 4K screen stutters in the heavy scenes at Auto and Balanced, which are the same here: Auto did not step down in any run of `uhd-gpu-4`. Performance halves the stutter but does not end it. The time is in the script of the main thread, not in the pixels: in `blast blow10` the pictures of the wrecks are made while the tanks blow up (`prepareWreck` about 1 s of the scene), in `snow shots` `drawFlakes` takes 2.2 s, and in `worst all` `drawImage` of the fires and the aurora about 1.1 s.
- Without the graphics chip a slowed 4K screen is not playable at Auto or Balanced (0.5 to 16 fps in the scenes where something happens, and a round whose first frame comes after 1.8 to 4.9 s), and Auto steps down late or not at all. At Performance a quiet round holds about 50 fps.

## Results of issue 508: a TV in the heavy scenes

On 22 December 2026, a MacBook with an Apple M5 Max and a 60 Hz screen, the median of three runs, `main` (0.155.6) and the fix played by turns; no run was disturbed. These are not to be compared with the numbers of the Windows PC above, whose screen is 165 Hz. A TV is `uhd-gpu-4`. fps over the scene (in its worst second) and frames over 33 ms:

| `uhd-gpu-4`                     | Auto, before | Auto, after | Performance, before | Performance, after |
| ------------------------------- | ------------ | ----------- | ------------------- | ------------------ |
| blast blow10                    | 55 (39) · 4  | 59 (52) · 1 | 58 (48) · 1         | 59 (52) · 1        |
| worst all                       | 54 (41) · 10 | 58 (47) · 2 | 58 (50) · 2         | 59 (49) · 1        |
| snow shots                      | 56 (50) · 6  | 58 (48) · 1 | 58 (51) · 2         | 59 (51) · 1        |
| dirt riot10                     | 56 (45) · 4  | 58 (50) · 1 | 58 (50) · 1         | 59 (51) · 1        |
| falls nuke3                     | 56 (47) · 5  | 58 (51) · 1 | 58 (52) · 1         | 59 (51) · 1        |
| start of a round, longest frame | 0.42–0.75 s  | 0.35–0.70 s | 0.35–0.55 s         | 0.32–0.57 s        |

- **What was slow was script that made pictures while they were needed.** In `blast blow10` the wrecks, the turrets and the plates of the tanks that blow up were shaped and lit on the page, one in a frame (`prepareWreck`, 625 ms of the scene in the profile, 60 ms now); in "everything at once" also a picture of each projectile for each direction it turned to (`paintShape`, 612 ms, 149 ms now). Both are made in workers now (`client/tankLight.worker.ts`, `client/components/projectile.worker.ts`), and the tanks of a new round with them (`lightTank`, about 340 ms of its first frames).
- The snowflakes are drawn with less script for each (no text key and no object for a flake, and what is the same in every frame is kept): `drawFlakes` went from 4.0 to 3.1 ms a frame slowed four times. A third of it is the `drawImage` of each of some 3000 flakes, which fewer or other flakes alone would lessen.
- The one frame over 33 ms that is left in each scene, 150–230 ms, is the `AudioContext` of the first sound, as in the results above.
- Left as it was, as it cannot be made cheaper without changing the look or when a picture first appears: the aurora (`drawAurora`, about 700 ms of the 10 s of "everything at once": some 600 strips drawn into its small picture in every frame), the balls of fire that are melted from two pictures of their film in every frame (`drawFire`, about 1.3 s there), and the start of a round, where the picture of a snow mountain (`groundPicture`, about 700 ms slowed four times), the flames and the first picture of the ground are made on the page.
- The pictures of the explosions for a 4K screen (308 of them) take the worker about 1.4 s on this Mac; an explosion that comes before they are done has its pictures made on the page (`filmPixels`, about 150 ms in the scenes of the bench, which begin at once). A real round seldom has an explosion that early, but a slow TV needs longer.

## Results of issue 508 on the Windows PC

On 23 December 2026, the Windows PC of the results of 0.155.0 (an NVIDIA GeForce RTX 4060 Ti, Direct3D 11, a 165 Hz screen), the median of three runs, 0.155.6 (before the fix) and 0.155.8 played by turns. The machine was in use: 27 runs were disturbed and played again, and one run of `blast` of 0.155.6 at Balanced was kept though disturbed. fps over the scene (in its worst second) and frames over 33 ms:

| `uhd-gpu-4`                     | Balanced, before | Balanced, after | Performance, before | Performance, after |
| ------------------------------- | ---------------- | --------------- | ------------------- | ------------------ |
| blast blow10                    | 85 (10) · 33     | 127 (49) · 10   | 110 (41) · 20       | 128 (83) · 5       |
| worst all                       | 38 (10) · 78     | 55 (19) · 52    | 65 (37) · 33        | 75 (54) · 10       |
| snow shots                      | 35 (19) · 59     | 48 (29) · 41    | 57 (41) · 19        | 64 (44) · 13       |
| dirt riot10                     | 96 (51) · 18     | 126 (66) · 8    | 117 (63) · 15       | 143 (110) · 7      |
| falls nuke3                     | 116 (45) · 22    | 135 (90) · 14   | 127 (68) · 16       | 130 (98) · 8       |
| start of a round, longest frame | 0.64–1.19 s      | 0.52–1.12 s     | 0.50–0.91 s         | 0.43–0.82 s        |

- **The fix helps here too, and the target is not met.** The frames over 33 ms fell by a third to two thirds: most where the wrecks were made (`blast blow10`, whose worst second went from 10 to 49 fps), least in "everything at once" and in the shots into a snowstorm, which still have 52 and 41 at Balanced and a worst second of 19 and 29 fps. Those are the scenes of what was left as it was: the aurora, the balls of fire and the snowflakes.
- **Auto no longer steps down on this screen.** In 0.155.6 Auto was at Performance by the end of the first heavy scene of every session (a canvas 2001 wide). In 0.155.8 it stayed at Balanced in 14 sessions of 15, and stepped down in one run of "everything at once": with the fix a heavy scene has 3 to 12 frames over 50 ms (21 in that one run) where it had 13 to 33, and the rule wants 20 in a minute (issue 513). So the column of Auto is that of Balanced now, where before it was near that of Performance.
- Not measured: a real TV. The bench slows the main thread only, not the workers that now make the pictures, so a TV whose every core is slow gains less than this.

## Results of issue 511: the canvases alive over a long game

On 22 December 2026, a MacBook with an Apple M5 Max, `main` (0.155.7) and the fix, one run of each game; a count of canvases does not depend on what else the machine does. The canvases alive after a round, once the garbage is collected:

| Round                                  | 1    | 2    | 4    | 6    | 8    | 10   | 12   | 14   | 20   | 30   |
| -------------------------------------- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- | ---- |
| `phone-soft-4`, before                 | 826  | 1150 | 1726 | 1729 | 1888 | 1892 | 1982 | 2010 | 2005 | 2095 |
| `phone-soft-4`, after                  | 829  | 1045 | 1687 | 1925 | 2066 | 2122 | 2154 | 2135 | 2206 | 2239 |
| `upright-soft-4`, before               | 1513 | 2197 | 2626 | 2849 | 2828 | 2901 | 3082 | 2968 |      |      |
| `upright-soft-4`, after                | 1501 | 2234 | 2770 | 2958 | 3013 | 3108 | 3123 | 3157 |      |      |
| `hd-gpu`, before                       | 927  | 1160 | 1444 | 1510 | 1648 | 1578 | 1673 | 1586 |      |      |
| `hd-gpu`, after                        | 928  | 1155 | 1432 | 1566 | 1667 | 1720 | 1752 | 1742 |      |      |
| `upright-soft-4`, every weapon, before | 1366 | 2418 | 1090 | 2522 | 1895 | 2899 | 1585 | 2609 | 1952 | 3489 |
| `upright-soft-4`, every weapon, after  | 1517 | 2665 | 3731 | 3725 | 3772 | 3794 | 3814 | 3808 | 3828 | 3886 |

- **Nothing leaks: every canvas that is kept is in a cache with a bound**, and the count has a ceiling. The growth of some 100 a round that 0.155.0 showed is the pictures of the projectiles (`projectiles.ts`): a small picture for each shape, each of the 48 directions it points in and each step of what moves on it, at each size it is drawn in, 2500 of them at the most. With the ten weapons of the usual run they come to about 1070 on a phone held sideways, and the count levels off; they are 1.8 MB there, and about 16 MB for 2500 of them on a 4K screen. The rest: the pictures of the explosions (264 on a phone, twice that upright as the close-up has its own, 308 on a 4K screen: 30, 85 and 73 MB, the largest share of the megabytes), up to 200 scraps of blown-up tanks, 120 wrecks, 60 turrets, 160 tanks, 120 parachutes, 64 trees and 64 flames, and a handful of large ones (the sky, the land and its light).
- **What was wrong is how a full cache made room: it let go of all its pictures at once**, also of those on the screen, which were made anew in the frames that needed them. In a game with every weapon on a phone held upright (two sizes of every picture) that happened every three or four rounds: the count fell by 900 to 2100 seven times in 30 rounds, to between 1100 and 1900, and the projectiles in flight were painted on the page again, as before issue 508, since their shapes were not asked of the worker a second time. Now the picture that was used the longest ago is let go (`client/kept.ts`: the projectiles, the tanks, the wrecks, the turrets and the scraps), and a shape whose picture was let go is painted beside the page again when it is next fired.
- So the count is flat where it sawed, and a little higher than the average before, as the caches stay full: 2239 against 2095 after 30 rounds sideways, at most 3886 in the game with every weapon. The megabytes are the same (91 against 89 MB sideways after 30 rounds, 232 against 227 MB upright with every weapon, most of it the explosions), and the heap too (13.0 against 13.4 MB).
- From the bounds the ceiling is about 4000 canvases on a phone held sideways and 4300 upright; the slow climb that is left after round ten (some 3 a round) is the smaller caches filling up to theirs.
- Not measured: the frame times of the rounds in which `main` lets all go (another measurement ran on the machine), a real phone, and a 4K screen over a long game. The start of a round does not change: nothing is let go between rounds.

## Results of issue 513: the numbers of Auto's rule for bursts

On 23 December 2026, the Windows PC of the results of 0.155.0, 0.155.8 at Balanced, three runs. Auto steps down after so many frames over 50 ms within a minute (`AUTO.stutters` in `client/quality.ts`): this is how many of them a session of the bench has, the start of its round with it, which is about 3 of them on every screen:

| Session | `hd-gpu`, `uhd-gpu` | `phone-gpu-4` | `uhd-gpu-4` | `uhd-gpu-4:performance` | `phone-gpu-4:performance` |
| ------- | ------------------- | ------------- | ----------- | ----------------------- | ------------------------- |
| day     | 5–7                 | 10–11         | 12–15       | 8–9                     | 9–11                      |
| blast   | 6–7                 | 7–9           | 10–18       | 6–9                     | 9                         |
| worst   | 7–8                 | 11–17         | 15–39       | 7–8                     | 11                        |
| snow    | 5                   | 8–11          | 10–14       | 4–6                     | 6–7                       |
| beams   | 4                   | 7–8           | 10–12       | 5–6                     | 6–8                       |
| diggers | 5–6                 | 13–21         | 22–26       | 8–10                    | 9–10                      |

- **The limit was 20, which a TV no longer reached** once its wrecks and projectiles were made beside the page (issue 508): it stayed at Balanced in 14 sessions of 15. It is 12 now. A fast desktop has 8 at the most, so it never steps down; the slowed 4K screen has 7 to 26, and half of that at Performance.
- **With 12, played at Auto** (a build of the change, three runs): the slowed 4K screen steps down in "everything at once" and in the hanging dirt in every run, and in one run of three of the day of large weapons; not in `blast`, `snow` or `beams`, where it has 8 to 12 by this count (Auto counts one or two fewer, as it does not judge the first frame after a pause). `hd-gpu` and `uhd-gpu` never step down. The fast phone steps down in "everything at once" and in one run of the hanging dirt, where Performance has fewer jerks for it too.
- A slowed TV and a slowed fast phone overlap on this machine, so no number tells them apart; and these numbers are higher than those of the Mac that the limit of 20 was chosen from (a fast phone had 3 to 6 there).
- Not measured: a real TV, and a real game, where a blast is one tank and the shots come more slowly than in a session of the bench. Not changed: the frames of the start of a round count as before, and the minute is that of the clock, so the time in the shop ages the jerks out.

## Results of issue 508: the balls of fire, the aurora and the snowflakes

On 23 December 2026, the Windows PC of the results of 0.155.0, `uhd-gpu-4:balanced`, 0.155.10 against the change. The computer was busy with other work on that day, and the frames a second of the same build differed by a half from one run to the next, so what is certain is the time of the script, from `prof.mjs` (ms in the scene, of builds that are not minified):

| Scene and what is drawn            | 0.155.10 | After |
| ---------------------------------- | -------- | ----- |
| "everything at once", all of it    | 8534     | 8018  |
| – the balls of fire (`fire.ts`)    | 1730     | 1106  |
| – the aurora                       | 1213     | 977   |
| "snow, and shots in it", all of it | 6301     | 6054  |
| – the snowflakes                   | 1771     | 1503  |
| – the balls of fire                | 911      | 506   |

- **The balls of fire: each pair of pictures is melted in a canvas of its own.** The one canvas they shared was drawn from and painted on again many times in a frame, and the browser copied it each time: drawing the melted pictures took 886 ms of the scene and takes 152. The pixels are the same.
- **The aurora is painted 30 times a second**, and the same small picture is drawn over the sky in the frames between. Laying it over a 4K sky in every frame is what is left of its time (319 ms of 977).
- **A half of the far flakes on a 4K canvas** (`largeShare`: all of them up to 1300 px of height, a half from 2000 px). The gain is smaller than the share of the flakes left out, a sixth of the time of the flakes, because the far flakes are the cheapest to draw.
- **The frames a second, in the runs where other work took under two processors:** "everything at once" 65 to 68 before (three runs) and 79 after (one run); "snow, and shots in it" 44 before and 61 after (one run of each). Too few runs for a number to hold: the direction is that of the profile. The slow phone that draws with the processor (`phone-soft-4`) has the same numbers before and after in every scene, within its noise.
- **The targets are still not met in "everything at once" and in the shots in snow** at Balanced. There Auto steps down to Performance (issue 513).

## Results of issue 508: the start of a round

On 23 December 2026, the Windows PC of the results of 0.155.0, 0.155.11 against the change, medians of three runs. How long the start of a round keeps the page from drawing, in ms: its frames over 100 ms together and, in brackets, the longest of them.

| Screen                  | `plain`                 | `aurora`                | `worst`                 | `snow`                    |
| ----------------------- | ----------------------- | ----------------------- | ----------------------- | ------------------------- |
| `uhd-gpu-4:balanced`    | 873 (642) → 758 (642)   | 1370 (921) → 1146 (927) | 1400 (915) → 1121 (903) | 2113 (1210) → 1436 (1170) |
| `uhd-gpu-4:performance` | 679 (533) → 673 (545)   | 818 (630) → 806 (606)   | 843 (636) → 788 (564)   | 1612 (909) → 1061 (806)   |
| `phone-gpu-4:balanced`  | 715 (539) → 564 (436)   | 855 (588) → 818 (527)   | 909 (661) → 788 (570)   | 1521 (879) → 1140 (873)   |
| `phone-soft-4:balanced` | 1550 (783) → 1166 (733) | 1100 (767) → 817 (717)  | 1150 (817) → 850 (733)  | 1983 (1150) → 1133 (1133) |
| `hd-gpu:balanced`       | 497 (218) → 449 (279)   | 624 (443) → 552 (394)   | 612 (448) → 563 (400)   | 636 (309) → 667 (437)     |

- **A field that is a part of the page was drawn twice at the start**: once at the size of the window, before its place on the page was measured, and then at its real size. The sky, the ground and the tanks of the round were painted for both. Now nothing is drawn before the size is known (`useCanvasSize` in `client/components/Field.tsx`). The big screen and a phone have such a field; where the two sizes were the same, or nearly, as on `hd-gpu`, little was painted twice and little changes.
- **The longest frame is as long as it was**, as it is the one painting of the round that is left. On the slowed 4K screen at Balanced it is, in the profile: in `worst` the sky 296 ms (the moon 185, the stars 106), the coarse picture of the ground in its material 257 and the tanks 159; in `snow` the picture of the mountain 581 ms, the shape of the snow clouds 211 and the tanks 149. Each is made once for a round, on the page.
- `f` of `stats.mjs` was measured from two frames after the field had a canvas, which is before anything is drawn now: it is the end of the last long frame of the start from this on, and the numbers of `f` above this section are by the old way.

## Results of issue 508: the pictures of the start of a round made beside the page

On 24 December 2026, the same PC, the change above against this one, medians of three runs, the numbers as in the table above.

| Screen                  | `plain`                | `aurora`               | `worst`                | `snow`                  |
| ----------------------- | ---------------------- | ---------------------- | ---------------------- | ----------------------- |
| `uhd-gpu-4:balanced`    | 667 (551) → 467 (339)  | 1055 (782) → 552 (309) | 1091 (854) → 533 (315) | 1400 (1097) → 618 (327) |
| `uhd-gpu-4:performance` | 630 (461) → 388 (261)  | 758 (582) → 406 (230)  | 788 (606) → 358 (212)  | 1121 (897) → 467 (255)  |
| `phone-gpu-4:balanced`  | 667 (539) → 485 (339)  | 861 (618) → 448 (303)  | 903 (630) → 424 (273)  | 1164 (921) → 515 (309)  |
| `phone-soft-4:balanced` | 1167 (750) → 950 (500) | 867 (750) → 783 (400)  | 767 (767) → 700 (417)  | 1150 (1150) → 600 (467) |
| `hd-gpu:balanced`       | 400 (261) → 230 (230)  | 564 (394) → 424 (424)  | 576 (418) → 382 (382)  | 661 (455) → 460 (460)   |

- **The moon, the stars, the coarse picture of the ground, the face of a mountain and the shape of the snow clouds are made in a worker** (`client/components/pictureJobs.ts`, `picture.worker.ts`, and the workers of `materialPicture.ts`). The round is drawn at once without them: the sky without the moon and the stars, the ground and the mountain in one colour, no snow clouds. Each is painted when it has come, which is within the first quarter of a second in the pictures taken of the start.
- **The longest frame is about a third of what it was on the slowed 4K screen**, and it no longer grows with the scene: what is left in it is what every round paints on the page, the tanks among it (75–100 ms for their light). On `hd-gpu`, which is not slowed, the start is one long frame where it was two, and that one is no shorter.
- A page without workers, and a close-up, make the pictures on the page as before.
- The build measured is from before a last small change to how the mountain is painted the first time (it is not cleared before it), which takes nothing more.

## Results of issue 508: the ball of fire of a tank that blows up

On 24 December 2026, the same PC, 0.155.13 against the change, medians of three runs: frames a second (in the worst second) and the frames over 33 ms.

| Screen                  | `blast blow10`                | `worst all`                   |
| ----------------------- | ----------------------------- | ----------------------------- |
| `uhd-gpu-4:balanced`    | 110 (30) · 19 → 124 (67) · 10 | 66 (22) · 51 → 75 (34) · 32   |
| `uhd-gpu-4:performance` | 142 (112) · 4 → 129 (92) · 6  | 94 (41) · 12 → 89 (46) · 12   |
| `phone-soft-4:balanced` | 40 (26) · 17 → 39 (28) · 18   | 14 (7) · 122 → 14 (7) · 116   |
| `hd-gpu:balanced`       | 160 (146) · 4 → 160 (148) · 4 | 158 (140) · 6 → 158 (140) · 6 |

- **The pictures of the ball of a tank that blows up were made on the page while it blew up**, on a screen as large as a 4K one. The pictures of the fires are made in a worker when the field is shown, for the balls that the weapons can make (`ballsOfFire` in `client/components/blasts.ts`). The ball of a tank is smaller than that of any weapon, and where a pixel of the field is some 2.8 of the screen it is drawn from pictures of a size that no weapon has there: all 44 of them were made in the frames of the explosions, 240 to 290 ms of the scene in the profile. It is among the balls now.
- On the other screens the ball of a tank had the size of that of a weapon already, and nothing changes: what differs there is within what the runs differ by (one run of `uhd-gpu-4:performance` was disturbed by other programs).
- **The targets are still not met at Balanced** in these scenes. What is left of the explosions in the profile of "everything at once": the balls of fire of the shots 700 ms, and the pictures of the projectiles that the page paints before their worker has, 380 ms, as all ten fire in the first frames of the scene.
- The build compared with is that of the section above, which is 0.155.13 but for the small change told there.

## Results of issue 508: the pictures of the projectiles before their worker has them

On 24 December 2026, the same PC, the change above against this one, `uhd-gpu-4:balanced`, "everything at once" (`worst all`), medians of three runs.

|                                 | Before | After |
| ------------------------------- | ------ | ----- |
| Frames a second                 | 64     | 71    |
| In the worst second             | 23     | 30    |
| The longest frame, ms           | 255    | 146   |
| Frames over 33 ms               | 38     | 40    |
| The pictures of projectiles, ms | 381    | 155   |

- **A projectile is drawn in the frame it is fired in, before its worker has painted anything**, and the page painted its picture in full: ten at once in the first frame of the scene, as when all fire together. A field does not know what a tank will fire before it does, so the pictures cannot be asked for earlier. On a large screen the page now paints a coarse picture to stand in, a third across (`roughScale` in `client/components/projectiles.ts`), and the picture of the worker takes its place when it has come.
- The last row is from the profile of one run, the others from `stats.mjs`. The frame of the shots is shorter; the number of frames over 33 ms is as it was, as they are the explosions that follow.
- `phone-soft-4`, `phone-gpu-4` and `hd-gpu`, and the scenes of `falls` on all four, differ by what the runs differ by. Where a pixel of the field is less than two of the picture there is no stand-in.
- The stand-in was not looked at in pictures: it is there for the frames the worker takes, which was not caught.

## On a real device

The bench does not replace a real phone or TV: play a round there at each quality (System menu, "Graphics") and watch the explosions, the start of a round and a snowstorm.
