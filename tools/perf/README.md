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

- `phone` 844x390 and `upright` 390x844 at 3 pixels to one (an iPhone 14), `hd` 1920x1080, `uhd` 3840x2160, `uhd2` 1920x1080 at 2.
- `gpu` draws with the graphics chip (Metal on a Mac); `soft` draws all on the processor, as a phone whose browser does not use its GPU for the canvas. That is the hard case: everything a frame draws costs the main thread.
- The slowdown (`-4`) slows the main thread that many times, as a phone is slower than a desktop. It slows neither the workers nor the GPU process, so a real slow phone is worse than this in what they do.
- `:performance`, `:balanced` or `:ultra` chooses the quality of the graphics as the System menu would; without it the page is at Auto.

The columns of `stats.mjs`: frames a second over the scene and, in brackets, in its worst second; the time that 95 frames of 100 came within and the longest frame, in ms; and how many frames were longer than 33 ms (a stutter that is seen). For the start of a round, `f` is the time from the field being told to the first frame that shows it. A 60 Hz screen cannot show more than 60 frames a second, so a scene that holds 60 tells only that there is time to spare: `run.mjs ... headroom` lets the frames run free to see how much.

## How to run it

On a Mac with Node. Playwright is not a dependency of the game: install it apart, once.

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
- `memory.mjs <out> <builds> <screen> <rounds>` plays a long game and tells what is kept after each round.
- `shots.mjs <build> <screen> <session> <dir>` takes pictures of a session, e.g. to compare the qualities.

Other programs on the machine disturb the numbers. Each run is begun when fewer than five cores are busy, and played again (up to four times) when others took more during it; what is still disturbed is marked so. That check does not see the GPU: close what uses it (a video, another browser) before measuring with `gpu`. Run each cell three times or more and read the medians: one run is an indication, not a result.

## Targets

- A 60 Hz screen shows every frame (60 fps, p95 16.7 ms) in a quiet round at every quality, on every screen.
- In the heavy scenes (ten tanks blow up, Funky Bombs, shots into a snowstorm) a phone slowed four times without its graphics chip stays above 50 fps at Balanced, with a handful of frames over 33 ms at most; "everything at once" is allowed to fall lower.
- The canvases do not grow round after round, and neither does the heap beyond a few MB.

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

## On a real device

The bench does not replace a real phone or TV: play a round there at each quality (System menu, "Graphics") and watch the explosions, the start of a round and a snowstorm.
