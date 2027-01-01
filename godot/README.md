# SCORCH in Godot: the native game, a trial

The trial of a native game for Windows and Mac in Godot 4.8. Godot was chosen for it over Unreal ([issue 529](https://github.com/jussikinnula/scorch/issues/529)), but the game is not ready: nothing releases it, and it is run from the repository or from a package that is made to be tried. The game that is released is the web game and its application (`desktop`). This one has a version of its own, `config/version` in `project.godot`, and what changed in each is in [CHANGELOG.md](CHANGELOG.md). It has two sides:

- **A game of its own**, against computers without a server, online, or as the big screen of a hotseat game: the menu, a single player game against computers, the shop, the results, and the settings of the sound and the screen.
- **A screen of the usual server**, which only shows what the server tells ([the protocol](../docs/PROTOCOL.md)). The players join with their phones or browsers as always.

## The small game

![The menu, a new game, the settings, the shop, a round, a shot, the weapons, the System menu and the results](pictures/slice.jpg)

```
npm ci                                # once
npm run godot                         # packs the rules, imports what has changed, and starts the game
npm run godot -- --screen 1           # with options of the engine
npm run godot -- -- --field=flat      # and with those of the game, after a second --
```

It uses the Godot that `GODOT` tells (`GODOT=<the program> npm run godot`), or else the one in `godot-dist/engine`, `/Applications` or the path. What is made of this game is in `godot-dist`, which is not in the repository and which `npm run clean` leaves alone. The same by hand, with the Godot binary as `godot`:

```
node godot/rules.mjs         # packs the rules, again when they change
godot --headless --path godot --import   # after a fresh checkout, and when there are new files
godot --path godot
```

- **Keyboard**: the keys of the web game. The arrows aim (with Shift the power goes in the smallest steps), the space bar or Enter fires, Tab changes the weapon, F1 opens the System menu.
- **Mouse**: the buttons of the bar, and the turret turns to where the field is clicked. The wheel sets the power. These two are of our own, as is Escape for the System menu.
- **Keys and controller** in the settings lists all of them, also in the System menu of a round, which waits meanwhile. The buttons have the names of the controller that is connected, Xbox or PlayStation. The list is in `help.gd`, and `controls_test.gd` fails when it differs from what the keys do.
- **On another screen**: `--screen 1`, with `--fullscreen` or `--resolution 1280x720`, before the `--` of the other options. The exported program takes the same.
- **A window of any shape** is filled: the land and the sky go on beside the field on a wide screen, and over it on a higher one, such as that of a Mac, where the bar is then over the sky. Nothing is stretched, and the field is the same: a thin line tells where it ends. What is beside it is only seen. The web game has a setting for wide screens, which stretches the field; this way is our own. It is drawn as far as a window of 32:9 or 4:3 needs, and `window_test.gd` checks it.

  ![A field at sunset in a window of 21:9](pictures/wide.jpg)

- **Controller**: the buttons of the web game (`client/fixtures/controls.json`). It has been tried only with events made by a test, **not with a real controller**.

- **The field with depth or flat**: F2 changes between them in the middle of a round, as does the switch in the settings. It is the same game, and the same shot hits the same place. How the depth is made is in [`depth/`](depth/README.md). `--field=flat` or `--field=depth`, after the `--`, starts with one of them; a screen of a server is flat when it is not told.

- **The settings of a game** are all those of the web game, on the same six pages: Tab, or LB and RB, turn them. They are a table, [`game_settings.json`](game_settings.json), and a test of the web game (`client/solo/nativeRules.test.ts`) fails when a setting is missing from it or has a value that the rules do not take. The last game is remembered.
- **Teams, live and synchronous turns, and Fast Computers** are played as in the web game.
- **The game is paused while its System menu is open**, in a round, in the shop and between the rounds: the shots, the clocks and the computers stand still, by the same clock as the pause of the web game (`shared/clock.ts`), and the music goes on. The Pause key opens and closes the menu too. The lists of the weapons and the accessories do not pause the game.
- **The icons of the weapons and the accessories** are those of the web game, in the shop, in the lists of a round and on its bar. In the shop the name of an item tells what it does: the text and the numbers of the reference, and how large the explosion is beside a tank. Tab, or LB and RB, go on to the next one.

- **Watching**: the code of a game with the button Watch shows it as on a big screen, in any phase and also in the middle of a round, and follows its room into the next game. The lobby has the QR code for the players. The menu has only the settings of this computer and Stop watching.
- **Reassign players** in the System menu, against computers: the tank of the player goes to a computer and comes back, and a computer becomes another kind, in the middle of a round or in the shop (`docs/ORIGINAL.md`). Unlike in the web game the changes are taken all at once, with the button Reassign.
- **The online games** are those of the web game, on the same server and with its players: the public ones in a list, others with their code, and new ones with all the settings. The lobby has the code, the teams, and Mute and Remove. In a round there is Say, and the menu does not pause the game. A lost connection is opened again and the game goes on; after another start of the program "Return to your game" does the same. The connection is in `online.gd`. The exported program plays on `wss://api.scorch.mobile`, and from the repository on `ws://localhost:4101`, that of `npm run dev`; `--api=ws://host:4101`, after the `--`, tells another. The server lets the game in by its name `scorch://game`, in `ALLOWED_ORIGINS` of `render.yaml`: the server in production lets it in since 2026-12-25. The owner of the project has played it against the web game in a browser.

- **The hotseat games** are those of the web game too: this computer is the big screen, and the players join with their phones by the QR code or the code. The settings are chosen before the game is opened. The lobby has Start the game and Remove, and the menu has Mass kill and End the game. After a lost connection it is the screen again, and after another start of the program "Return to your game" does the same, until the server closes the room: 5 minutes after its screen is gone. A game that was ended from the menu is not returned to. It is on the same server as the online games.
- **Presets**: a setup is saved by a name, and can be chosen in single player, online and hotseat games alike, as in the web game. They are kept on this computer, and are not those of a browser.
- **The battle behind the menu and the shop** (`backdrop.gd`) is the film of the web game (`menu.ogv`), which goes on only while it is seen. In the shop it is our own: the web game has none there. With low graphics it is a still picture. The engine plays only Theora, and on the processor, so it is in 720p: in 1080p some frames of the menu took over 30 ms on a fast Mac. `node tools/godot/film.mjs <the Godot binary>` writes it again when the film of the web game changes.
- **Graphics** in the settings is auto, high, medium or low, and can be changed in the middle of a round. It changes only how the picture is drawn, mostly that of the field with depth, and the words are always sharp: what it leaves out and saves is in [`depth/`](depth/README.md). Auto, which it is at first, begins with high and steps down when the computer draws slowly, by the rule of the web game (`auto_quality.gd`): in about six seconds when every frame is slow, and once more if that was not enough. It never steps up by itself, and begins again at each start and when it is chosen again. `--quality=low`, after the `--`, starts with one of them, and `--picture` and `--frames` are always high without it.
- **Weapons** in the menu is the reference of the web game: every weapon and accessory in its groups, and for each a **scene where a tank uses it**. The scene is a real game by the same rules (`client/arsenal/demo.ts`), drawn by a field of its own, flat or with depth as in the settings. In the shop it plays when it is asked for, and stops while the game is paused.
- **Learn to play** is the tutorial of the web game: the same missions on the same fields, by the same code (`client/tutorial`), which runs in the program of the rules. What is to be done, what is left to do it with and what the last miss tells are in a corner of the field, and the mission ends in a list with what comes next. The page of each mission tells the keys of this game for it. The pause stops the time to the shot of the target too. What is done is kept on this computer. The pages are in `lessons.gd`.

  ![The missions, a miss, the mark to drive to and a mission that is done](pictures/tutorial.jpg)

- **What's new** shows the releases of this game, [CHANGELOG.md](CHANGELOG.md), which are packed with the rules: `node godot/rules.mjs` after a change.
- **Flight sounds** in the settings is the tone of the original that follows how high or how fast a shot is. It is off at first.
- **The clouds are in three layers** (`shaders/clouds.gdshaderinc`), seen in perspective over the land in both fields: thin streaks very high, small tufts under them, and heaps with a flat base nearest. They get smaller and paler towards the horizon, and are lit by how much cloud the light has to come through. The clouds are our own, and other ones come over the land in other rounds. On the graphics chip of an M5 Max a sky takes one and a half to two times what it took before they were made: 0.7 ms and 0.5 ms in 2560×1440 when the chip runs fast. 16 steps are taken through the heaps with high graphics, 12 with medium and 10 with low; fewer save little, and a pattern is seen. `depth/clouds_test.gd`, which needs a graphics card, checks that they go with the wind.

  ![The skies Plain, Sunset, Stars and Stormy](pictures/skies.jpg)

- **A small rain cloud** comes in some rounds on a day sky, and some of them bring a **rainbow**: in the same rounds and at the same times as in the web game (`rain.gd`). In those rounds the sun is behind the viewer and is not seen.

- **Each weapon goes off in its own way** (`explosion.gd`, `dust.gd` and `plasma.gd`), by what the server tells and nothing more. As in the web game, a charge blows its wedge, a ball of dirt splashes, a digger raises dust when the dirt over its tunnels falls in, an Earth Disrupter sends a pulse through the ground, a Plasma Blast is a cloud of violet gas, and a tank can go up in sparks. The weapons of fire burn alike in the web game but for the nukes and the Funky Bomb: here each has a fire of its own, which is our own look, such as the white-hot warheads of a MIRV and the red and black ones of a Death's Head. How large they are and what they do is not changed.

- **The land** is that of the web game in each round (`land.gd`): grass, moss, meadow, earth, limestone, sand, a mountain or a cavern, by the seed of the round. Until now the native game coloured the ground in a way of its own. Where nobody has dug there is grass on the lands that have it.
- **The trees** stand where those of the web game do, and are models made by code (`trees.gd`, `depth/plants.gd`), of which the flat field shows pictures. An explosion snaps them or blows them away, nukes, Napalm and lightning light them, dirt buries them and tanks run them over. They change nothing of the game, and a switch in the settings hides them.
- **The wrecks** (`wrecks.gd`, `fires.gd`): a tank that is destroyed burns until it blows up. Then its plates or its turret fly off and lie where they fall, and it is burnt out, blown open or fallen in, the same as on every other screen, and burns and smokes for a while.
- **The names and the flames** are drawn over the tones of the land in both fields (`toned` in `field.gd`): the tones make bright colours pale, and the players are told apart by the colours of their names. `colours_test.gd`, which needs a graphics card, checks both in a finished picture.
- **Panels** are made with `Look.box`, whose `cover` turns how much a dark colour hides in the web game into what hides as much here: the engine blends in linear light, where a panel of 98 % would let the texts under it be read. The same test checks it.
- **Napalm** (`napalm.gd`) burns with the flames of the wrecks, on every column that the server tells and down the cliffs between them. The game waits for it as long as before (0.9 s after it has spread); then it dies down and smokes, which is only seen.
- **The weather on the land** (`soil.gd`): it snows at the same times as in the web game and new snow comes to lie where the ground was dug and on the cold wrecks, the rain makes the ground wet, and Liquid Dirt is mud until it is dry. Some rounds under the stars have an **aurora**, in the same rounds and of the same bands as in the web game.
- **The winner of a game** is shown over the results: their tank, or the emblem of the team, in a halo.

  ![Trees and wrecks at sunset, an aurora, new snow in a crater and the winner of a game](pictures/land.jpg)

What is the same as in the web game is checked against `land.json`, which a test of the web game writes (`client/components/godotLand.test.ts`): `npx vitest --run client/components/godotLand.test.ts -u` after a change there, and then `land_test.gd`.

What is left out of it: casting to a TV, on purpose. A computer can be connected to the TV, and the web game can cast.

### The rules

Godot has no rules of its own here. `rules.mjs` packs `client/solo/match.ts`, and so `server/rooms.ts`, the simulation and the computers, unchanged into one file of 289 kB. A small program beside the game runs it (`rules/host.ts`), and the two send each other JSON, a message on a line, over pipes: no port is opened and nothing asks for the network. When the game ends, also by a crash, its end of the pipe closes and the program ends.

| Way                                                    | For                                                                               | Against                                                                                                                 |
| ------------------------------------------------------ | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **The TypeScript in QuickJS beside the game** (chosen) | One set of rules, a runtime of 2 MB, an interpreter without a JIT                 | A second program to sign on a Mac. The computers think four times slower than in Node                                   |
| The same in Node (works too)                           | The fastest, and there already when the game is developed                         | 100 MB more, and on a Mac the entitlements for a JIT                                                                    |
| A JavaScript engine in Godot, as an extension          | One set of rules, one program, fit also for where a second program is not allowed | An extension to build and keep for each platform                                                                        |
| A port to GDScript or C#                               | Nothing beside the game, and the easiest to pack                                  | About 8500 lines to port (`server/rooms.ts`, `shared/`, `client/solo`), and two sets of rules to keep the same for good |

For a real release the same would do. The messages would stay as they are, and QuickJS could be moved into the game later. While a computer thinks the rules stand still, which does not matter when the tanks fire in turns; with all firing at once the thinking would have to go to a thread of its own.

Measured in the same game, at the same time: how long the computers that try their shots out thought (nine turns), and how even the picture of a shot is told.

|                                           | QuickJS-ng 0.19.0 | Node 26 |
| ----------------------------------------- | ----------------- | ------- |
| From the start to the first message       | 68 ms             | 42 ms   |
| A computer thinks, median                 | 406 ms            | 100 ms  |
| A computer thinks, at most                | 1172 ms           | 148 ms  |
| Between two messages of a shot, 99 of 100 | 64 ms             | 64 ms   |

In the repository the game uses QuickJS if it is in `godot-dist/quickjs`, and otherwise the Node of the computer.

### Packages

```
node tools/godot/package.mjs <the Godot binary>            # godot-dist/windows and godot-dist/macos/SCORCH.zip
node tools/godot/package.mjs <the Godot binary> macOS      # one of them
node tools/godot/package.mjs <the Godot binary> macOS --shaders    # with its shaders compiled, on a Mac with Xcode
node tools/godot/try.mjs <the program in the package>      # a game begins in it, without a window
```

They need the export templates of Godot 4.8 (`windows_release_x86_64.exe` and `macos.zip`). The programs of [QuickJS-ng 0.19.0](https://github.com/quickjs-ng/quickjs/releases/tag/v0.19.0) are fetched to `godot-dist/quickjs` when they are not there, and their checksums are looked at each time. `addons/beside` puts them, the rules, the music, the fonts and the picture of the menu into the package.

The workflow [Godot packages](../.github/workflows/godot-packages.yml) makes both by the same tools, from any branch by hand (`gh workflow run godot-packages.yml --ref <branch>`), and by itself for a pull request that changes how they are made. They are in the artifacts of the run for a week. It starts them on Windows and on both kinds of Macs, where a game has to begin by the rules of the package.

A new version in `main`, or another way to make the packages there, makes them too, and then they are also signed, in the artifacts whose names end with `signed`. Nothing is released. The secrets are those of the application of the web game ("The application for Windows and Mac" in the [README](../README.md) of the repository), and packages of a branch are never given them:

- **Mac**: `tools/godot/sign-mac.sh` signs the two programs of QuickJS and then the application, with the hardened runtime, and Apple notarises it. No entitlements are needed. `tools/godot/sign-mac.sh <the application> -` does the same without a certificate, to see that the game works so: it did on 2026-12-31, also in a window.
- **Windows**: `tools/godot/sign-windows.mjs` signs the program of QuickJS and the game.

The name of the game is SCORCH, as that of the application of the web game, so the two cannot be in the same folder of a Mac. The system tells them apart by the identifier: `mobile.scorch.godot` here, `mobile.scorch.desktop` there. The settings are in the folder of the user that the engine names by the game, and those of the old name, SCORCH (Godot experiment), are copied there at the first start (`settings.gd`).

- **Windows**: the exported program was copied to another folder and started with no Node on its path. It played with the rules and the QuickJS of the package.
- **macOS**: exported as a ZIP with an app for both kinds of processors, on Windows and on a Mac. It was run on a Mac on 2026-12-30 (Apple M5 Max, macOS 27.3): a single player game was begun by the rules and the QuickJS of the package. On an Intel processor only the CI has run it, without a window. It has an ad hoc signature, which Godot makes itself (`codesign/codesign=1` in the preset): without it that of the engine is left in the app and does not fit it. That one is not notarised, so macOS rejects a copy that was downloaded until the player allows it.
- **The first start on a Mac is slow**: Metal compiles the shaders for the graphics chip of the computer, more than 300 of them, and macOS keeps them after that. The field with depth takes most of it, so the menu is drawn first and tells of the wait. On 2026-12-31 (Apple M5 Max, all caches empty) the menu and the rules were ready in 6.2 to 8.1 s, and in 0.7 s at the next start. What the engine itself keeps (`shader_cache` in the folder of the user) saves only half a second, so it is not worth putting into the package.
- **Shaders are compiled when they are needed**, and not all when they are loaded: then the menu is ready in 4.3 to 5.8 s, and the whole start is about a second shorter. The engine is told so by `GODOT_MTL_SHADER_LOAD_STRATEGY` in the `Info.plist` (`application/additional_plist_content` in the preset), which macOS reads when the game is opened, but not when its program is started from a terminal. It is a setting of the engine that its documentation does not tell of: look at it again with a new version of Godot.
- **The shaders are compiled when the package is made**, by the shader baker of Godot, with `--shaders` of `package.mjs`: so does the CI. It needs a Mac with a screen and Xcode, and takes some five minutes. The menu is then ready in 1.1 to 1.2 s, with all caches empty. The baker sees only the materials that are in files, and the game makes its own in code, so `tools/godot/materials.gd` writes one of each kind to files for that moment. With them the package is some 60 MB larger. Without `--shaders` the package works the same, only its first start is slower.
- **The field with depth is made ready in two parts** (`_warm_up` in `main.gd`): first all of it is there and nothing of it is drawn, while the engine makes on threads of its own what is done for the graphics chip of each computer, and then it is drawn. The engine goes by the smoothing of the edges in the settings of the project and not by that of the window, so the field tells it both: otherwise all of it was made in vain, and again in one long frame. On 2026-12-31 (Apple M5 Max, all caches empty, the shaders of the package) the longest time in which nothing moves was 0.6 s, where it had been 5.6 s, and the field was ready 2.6 s after the start.
- **macOS 14 is the oldest one for Apple silicon** because of the shaders: with an older one the baker of Godot 4.8 leaves out some of them in a way that the game cannot read, and it ends at its start ([Godot issue 123266](https://github.com/godotengine/godot/issues/123266)). An Intel Mac uses other shaders, which are not compiled beforehand, and needs macOS 10.15.

|                                               | Windows    | macOS                         |
| --------------------------------------------- | ---------- | ----------------------------- |
| The engine                                    | 104.4 MB   | 148.6 MB, for both processors |
| The music                                     | 45.3 MB    | 45.3 MB                       |
| QuickJS                                       | 2.0 MB     | 2.7 MB                        |
| The game: scenes, shaders, sounds             | 1.3 MB     | 1.3 MB                        |
| The rules, the fonts, the picture of the menu | 0.6 MB     | 0.6 MB                        |
| **Together**                                  | **154 MB** | **199 MB**                    |
| **As a ZIP**                                  | **86 MB**  | **106 MB**                    |

### How fast it is

These were measured with the flat field; those with depth are in [`depth/`](depth/README.md).

A game of two rounds with shots and all tanks blown up at once, played by `slice_test.gd` with `--measure=1` on an RTX 4060 Ti and a screen of 165 Hz, which a frame waits for (6.06 ms). One run of each:

|                                        | 1280×720 | 2560×1421 |
| -------------------------------------- | -------- | --------- |
| On the graphics chip, median           | 0.5 ms   | 2.1 ms    |
| On the graphics chip, 99 of 100 frames | 1.8 ms   | 4.9 ms    |
| On the graphics chip, longest          | 3.0 ms   | 5.4 ms    |
| A whole frame, median                  | 6.05 ms  | 6.06 ms   |
| A whole frame, 99 of 100 frames        | 8.0 ms   | 6.6 ms    |
| A whole frame, longest                 | 20.3 ms  | 21.0 ms   |

The exported program has its menu and its rules ready 1.0 to 1.3 s after the engine starts (five starts). No slower computer has been measured.

### Its tests

All that need no window, at the same time, in about a minute. The CI runs them too, on Linux and with the rules in Node, when a change concerns this game or the backend. A new `*_test.gd` is found by itself. `npm run godot:test` does both of these, with the Godot that `npm run godot` finds:

```
node godot/rules.mjs
node godot/all_test.mjs <the Godot binary>
```

One at a time:

```
godot --headless --path godot --import                                             # once, after a fresh checkout
godot --headless --path godot --script slice_test.gd -- --part=round
godot --headless --path godot --script slice_test.gd -- --part=game
godot --headless --path godot --script slice_test.gd -- --part=turns
godot --headless --path godot --script slice_test.gd -- --part=lessons                 # the tutorial and What's new
godot --headless --path godot --script dust_test.gd                                # how each weapon goes off
godot --headless --path godot --script land_test.gd                                # against land.json, the trees and the wrecks
node godot/online_test.mjs <the Godot binary>                                      # starts a server of its own, hotseat too
godot --headless --path godot --script rain_test.gd                                # against rainbow.json
godot --headless --path godot --script controls_test.gd
godot --headless --path godot --script pages_test.gd                               # every page at its fullest, in three shapes of window
godot --headless --path godot --script settings_test.gd                            # what was kept under the old name
```

With a window, run one part at a time. The real mouse goes through the window of the test, or moving it would take the clicks of the test elsewhere. Without a window the parts can all run at once. All of them, and those of [`depth/`](depth/README.md), pass on a Mac too.

`slice_test.gd` plays with the keyboard, the mouse and a controller as the engine gets them, from the menu to the results and back. `pages_test.gd` checks that everything of the pages, the shop, the lists of a round and the results is on the screen with ten players, long names and everything bought, and that the arrows reach all of it and nothing behind it. `controls_test.gd` checks the keys and the buttons against those of the web game, and `client/solo/nativeRules.test.ts` the program of the rules.

### Signing and the stores

From the official pages, read on 2026-12-25. Nothing has been bought or registered for a store. How the packages are signed is in "Packages" above.

- **Mac, outside the stores too**: [Godot exports a universal app from Windows](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_macos.html) as a ZIP, and signs and notarises it there with `rcodesign`. It needs the Apple Developer Program ([99 USD a year](https://developer.apple.com/programs/whats-included/)), a Developer ID certificate, the hardened runtime and [notarisation](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution). The program of the rules [is signed first, with entitlements of its own](https://developer.apple.com/documentation/xcode/creating-distribution-signed-code-for-the-mac), and Node would need [the one for a JIT](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.security.cs.allow-jit). Without notarisation the player has to [allow the game in the settings of the system](https://support.apple.com/en-us/102445).
- **Windows**: a program that is not signed works, but [SmartScreen warns of it](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation), and of a new signed one too until it is known.
- **Steam**: [100 USD for a game](https://partner.steamgames.com/doc/gettingstarted/appfee), returned after 1000 USD of revenue, and [at least 21 days from paying it and two weeks of a public page](https://partner.steamgames.com/steamdirect) before the release. The game does not have to use [the SDK](https://partner.steamgames.com/doc/sdk). [The overlay](https://partner.steamgames.com/doc/features/overlay) works with Vulkan, Metal and Direct3D 12 when the game is started from Steam, and [the saves](https://partner.steamgames.com/doc/features/cloud) can go to the cloud without code. [Achievements](https://partner.steamgames.com/doc/features/achievements) need the SDK: [GodotSteam](https://codeberg.org/godotsteam/godotsteam) is an extension with the MIT licence for Godot 4.4 and newer. [A Mac game has to be notarised](https://partner.steamgames.com/doc/store/application/platforms), and the overlay needs two entitlements. The picture of the menu, made with ChatGPT, probably has to be [told in the content survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey).
- **Epic Games Store**: [100 USD for a game](https://dev.epicgames.com/docs/epic-games-store/get-started/get-started-steps/onboarding). An online game [has to be playable between all the PC stores](https://dev.epicgames.com/docs/epic-games-store/requirements-guidelines/distribution-requirements/multiplayer-reqs), which a server of our own would do. [Achievements are needed](https://dev.epicgames.com/docs/epic-games-store/services/epic-achievements/overview) if the game has five or more in another PC store, and they go through Epic Online Services, for which there are only [unofficial extensions](https://github.com/3ddelano/epic-online-services-godot/releases).

## The screen of a server

Start the game with `npm run dev`, in a terminal of its own that is left open, and then, with the Godot binary as `godot`:

```
godot --path godot -- --hotseat=1                # a hotseat screen: join with the code it shows, Enter starts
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

`terrain.gd` makes the same changes to the dirt as `shared/sim/terrain.ts`. The examples in `client/fixtures/terrain.json` are written by a test of the web game, and this checks that Godot comes to exactly the same dirt:

```
godot --headless --path godot --import           # once, after a fresh checkout
godot --headless --path godot --script terrain_test.gd
```

The CI runs it. The examples do not depend on Godot: another engine can be tested against them too.

The QR code has a test of the same kind, against the codes of the web game: `qr_test.gd`. So have the arcs of the bombs of a Funky Bomb: `funky_test.gd`.

## The sounds

They are the sounds of the web game: `sounds.mjs` runs its `client/sound/effects.ts` in Chrome and writes what comes out as files in `sounds/`. It needs Chrome and ffmpeg, and is run again when the sounds of the game change:

```
node godot/sounds.mjs
```

`weapons.json` tells what each weapon sounds and flies like, and is written by a test of the web game (`client/sound/godotWeapons.test.ts`). `arsenal.json` has the icons and the texts of the reference, and is written by another one (`client/arsenal/godotArsenal.test.ts`). `rainbow.json` has the light of the rainbow (`client/components/godotRainbow.test.ts`). The music is not copied, for it is 44 MB: on the desktop it is played from `client/assets/music`, and in a browser from `music/` beside the page. `record.mjs` serves it there, and a page of another kind has to do the same.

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

What happens to a shield is worked out from the shots, the explosions and the tanks in `shields.gd`, as the rules do not tell it, and `shaders/shield.gdshaderinc` draws it in both fields. The bubble is larger than in the web game: as large as the shield is in the rules.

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
mkdir -p godot-dist/web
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

The settings of a game can not be changed on the screen of a server: a hotseat game has the usual ones there, and the chosen ones when it is started from the menu.

`PROTOCOL_VERSION` in `main.gd` is a copy. When the protocol of the game goes on, this screen says that the versions differ until it is brought up to date.
