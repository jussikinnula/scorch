# The performance bench

Scripts that play seeded stress scenes of the game in a browser and measure how it draws them (issue 413): the frame times and their distribution, the long frames, the start of a round, the memory over a long game, and where the time goes. They are tools of a measurement, not part of the game, and they supplement trying the game on real phones and screens; they do not replace it.

## What it measures

The real Screen (hotseat) or Play (online phone) view of a production build, with the real rules of the game (`server/rooms.ts`) in a worker in place of the server (`stress.worker.ts`). Every run of a scene is the same round: the same field, the same shots at the same moments, the same clock of the sky (`scenes.ts`). The scenes:

| Session  | Scenes                                                 | What it is                                                                      |
| -------- | ------------------------------------------------------ | ------------------------------------------------------------------------------- |
| `day`    | start, quiet, mirv, funky, nuke, napalm, chutes, smoke | A windy day with clouds: the large weapons one after another, parachutes, smoke |
| `blast`  | start, blow10, wrecks                                  | Ten tanks blow up within 1.4 s, then burn                                       |
| `worst`  | start, all                                             | Everything at once: all ten fire the largest at night, five blow up             |
| `snow`   | start, storm, shots                                    | A snowstorm on the snow mountain in a hard wind, and shots into it              |
| `beams`  | start, beam3, funky, hidden                            | Three plasma beams at once, three Funky Bombs, a tab hidden for 20 s            |
| `storm`  | start, dry, rain                                       | A storm, dry and in heavy rain                                                  |
| `aurora` | start, quiet                                           | The pink aurora with shooting stars                                             |
| others   | start, quiet                                           | A quiet round under each sky                                                    |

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

## On a real device

The bench does not replace a real phone or TV: play a round there at each quality (System menu, "Graphics") and watch the explosions, the start of a round and a snowstorm.
