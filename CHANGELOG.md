# Changelog

What changed in each version of the web game of SCORCH, which is also the application for Windows and Mac, the newest first. The game shows this list on the page "What's new" (`#/changelog`), so it is written for players: what they can see or do, not how it was made.

The version is in `package.json`. How it is chosen:

- **Major** (x.0.0): something that changes the game fundamentally, or a protocol that an older client or server cannot be used with at all.
- **Minor** (1.x.0): the protocol grows, so that the game needs an updated client, or small new features and changes.
- **Patch** (1.0.x): small fixes, with no change to the protocol.

Every change of the game that is merged has a version of its own, so the version in the corner of the game always tells which build is running. The native game in Godot has versions of its own since 26 December 2026, in `godot/CHANGELOG.md`; what was made of it before that is here as work under the hood.

Version 1.0.0 is the game with the core of the original Scorched Earth done. Until then the first number stays 0, and what would be a major change is a minor one.

## 0.163.0 – 2026-12-29

### Changed

- Tanks trade shots across a burning valley behind the main menu. With reduced motion or data saving on, the valley appears as a still picture.
- On Windows and Mac, music starts on by default and Esc opens Settings from the menu or during play. Sound controls are available in Settings.

### Fixed

- The Liquid Dirt, Riot Charge and Riot Blast demos show their effects on the terrain. The Weapons reference lists Tracers at $0.50 each.

## 0.162.0 – 2026-12-28

### Added

- Scorch is also an application for Windows and Mac, which updates itself: the front page has a link to where it is downloaded.

## 0.161.0 – 2026-12-28

### Added

- The Windows application is signed, so Windows shows who has made it.

## 0.160.0 – 2026-12-28

### Added

- Enable Extend to widescreen to fill wide displays while keeping the whole battlefield visible on non-Cavern maps.
- Dark tank silhouettes fill the space beside the battlefield on wide screens.

## 0.159.3 – 2026-12-26

### Fixed

- The scenes of the Laser, the Fuel Tank and the Earth Disrupter in the reference of the weapons show what they do.

## 0.159.2 – 2026-12-26

### Changed

- Work under the hood, for the native game in Godot: nothing new to see.

## 0.159.1 – 2026-12-26

### Changed

- Work under the hood: nothing new to see.

## 0.159.0 – 2026-12-26

### Added

- A new site at scorch.mobile around the game: a film of a battle in 3D, pages about playing with friends and the computer tanks, and answers to common questions.

### Changed

- The game is now at scorch.mobile/play. Old links and codes still lead to it, and your settings stay.

## 0.158.5 – 2026-12-26

### Fixed

- The scenes of the diggers and the sandhogs in the reference of the weapons show their tunnels and the dirt that falls.

## 0.158.4 – 2026-12-25

### Changed

- Work under the hood: nothing new to see.

## 0.158.3 – 2026-12-25

### Changed

- Work under the hood: nothing new to see.

## 0.158.2 – 2026-12-25

### Changed

- Work under the hood: nothing new to see.

## 0.158.1 – 2026-12-25

### Changed

- Work under the hood: nothing new to see.

## 0.158.0 – 2026-12-25

### Added

- A single player game can be paused on the result between the rounds too, and the standings stay in view.

### Fixed

- The land and the sky come back when the graphics driver of the computer starts again during a round.
- In the application for Windows and Mac, Esc on the whole screen closes the open menu, and leaves the whole screen only when nothing is open.
- The System menu fits in a low window: it scrolls, and Close stays in sight.
- In the application the back button of a mouse no longer ends a game.

## 0.157.0 – 2026-12-25

### Added

- A single player game can be paused, in a round and in the shop, with a button or the Pause key.
- The main menu of the application for Windows and Mac ends with Exit game, which closes it.

### Fixed

- The field keeps its size while you choose a guidance system and its target.

## 0.156.0 – 2026-12-25

### Changed

- On a computer Settings, Weapons and What's new open over the main menu, as large as the window lets them be. The X, Escape or a click beside them closes them.
- The page of a weapon has all of its scene in sight, and in a large window its numbers and its text beside the scene.
- The way back from the other pages is called Main menu, as in other games, instead of Back to the front page.

## 0.155.20 – 2026-12-25

### Changed

- In a low window the two columns of the menu on the front page are equally high.

## 0.155.19 – 2026-12-25

### Changed

- Work under the hood: nothing new to see.

## 0.155.18 – 2026-12-25

### Fixed

- The whole front page fits on the screen of a computer, so Join with a code is in sight without scrolling. In a low window the menu is in two columns.

## 0.155.17 – 2026-12-25

### Changed

- Work under the hood: nothing new to see.

## 0.155.16 – 2026-12-24

### Fixed

- The game no longer stops with an empty page when the browser translates it: the game itself is not offered for translation any more, and the pages of text beside it still are.

## 0.155.15 – 2026-12-24

### Fixed

- Shots fired at once no longer catch on a TV: this came with 0.155.14 and was left out of its list.

## 0.155.14 – 2026-12-24

### Fixed

- Tanks blow up without the picture catching on a TV: the pictures of their ball of fire are made before they are needed.

## 0.155.13 – 2026-12-24

### Fixed

- A round starts without a long pause on a TV and on a phone: the moon, the stars, the surface of the ground and the snow clouds are painted a moment after the round is seen.

## 0.155.12 – 2026-12-23

### Fixed

- A round starts sooner on the big screen and on a phone: its picture is painted once, where it was painted twice.

## 0.155.11 – 2026-12-23

### Changed

- A 4K screen has fewer of the smallest, farthest snowflakes, so that a snowstorm is drawn more smoothly.

### Fixed

- Explosions and the northern lights are drawn more smoothly on a TV or another slow screen when much happens at once.

## 0.155.10 – 2026-12-23

### Fixed

- Graphics at Auto change to Performance sooner on a TV or another slow screen that draws in jerks when much happens at once.

## 0.155.9 – 2026-12-23

### Changed

- Work under the hood: how smoothly a TV draws the heavy scenes was measured on a second computer. Nothing new to see.

## 0.155.8 – 2026-12-22

### Fixed

- In a long game with many different weapons the shots no longer stutter now and then: their pictures are kept while they are in use, and only the ones unused the longest are let go.

## 0.155.7 – 2026-12-22

### Fixed

- A TV or another slow large screen no longer stutters as much when tanks blow up, when many shots fly and in a snowstorm.

## 0.155.6 – 2026-12-22

### Fixed

- A phone held upright draws much more smoothly while shots fly and tanks blow up: the close-up under the field stutters far less when it follows a shot.

## 0.155.5 – 2026-12-22

### Fixed

- The game no longer stutters when much dirt is left hanging over holes and tunnels, as after several diggers and sandhogs at once: it looks the same and falls when it did.

## 0.155.4 – 2026-12-22

### Fixed

- Graphics at Auto now change to Performance on a slow TV or phone that draws in jerks when much happens, and on a very slow device that did not change at all before.

## 0.155.3 – 2026-12-22

### Changed

- Work under the hood: nothing new to see.

## 0.155.2 – 2026-12-21

### Changed

- Work under the hood: the tools that measure how smoothly the game draws can now play a TV, an 8K screen and the graphics built into a processor. Nothing new to see.

## 0.155.1 – 2026-12-21

### Changed

- Work under the hood: the tools that measure how smoothly the game draws now run on a Windows PC too. Nothing new to see.

## 0.155.0 – 2026-12-21

### Added

- In a public online game, a name or a speech bubble with a slur or a coarse insult in it is refused, and you are asked to write something else. Private games, hotseat games and single player are not filtered.

## 0.154.2 – 2026-12-21

### Changed

- Work under the hood: nothing new to see.

## 0.154.1 – 2026-12-20

### Changed

- Work under the hood: nothing new to see.

## 0.154.0 – 2026-12-20

### Added

- Where the dirt left hanging after an explosion falls, a little dust and a few crumbs rise as it lands, more where more of it fell, and the wind takes the dust.

## 0.153.0 – 2026-12-20

### Added

- In an online game you can mute another player: its name is shown as "Player 3" and its speech bubbles are hidden, on your device only, and nobody is told.
- Mute is in the list of the players in the lobby, and under Mute players in the System menu during a round.
- The host of an online game can mute a player for everyone in the game, and unmute it. A muted player still plays, but cannot say anything.

## 0.152.0 – 2026-12-20

### Added

- How to play is a page of its own beside the game: the ways to play, aiming, the turns, the shop, the keys and tips for a first game.
- Every weapon and accessory is on a page of its own beside the game, with what each does and its numbers.
- A page tells the history of Scorched Earth, and how Scorch follows it decades later.
- What's new is also a page of its own beside the game.
- The front page links to How to play and History beside the version.

## 0.151.1 – 2026-12-20

### Fixed

- A sandhog fired up into the roof of the Cavern tunnels up into it, and its charges no longer go off again and again in one place.
- The charges of a sandhog on the ground go off along its tunnels, each in a place of its own, and all of them go off even near the edges and the bottom of the field.
- A digger fired up into the roof of the Cavern digs as much as one in the ground.

## 0.151.0 – 2026-12-20

### Changed

- A Digger no longer shows a brown ball: dust billows up from the ground where the dirt over its tunnels falls in, and only when it falls.
- The sandhogs raise the same dust when the dirt over their tunnels falls; their charges still burn as before.
- With Suspend Dirt the dust of a digger or a sandhog waits until the hanging dirt comes down, and never comes if it stays up.
- The diggers and the sandhogs dig more slowly, so that their tunnels can be seen to grow: a Digger takes 0.4 s; what they dig and what falls are the same as before.
- An Earth Disrupter no longer shows a brown ball: a wave runs through the ground out to both ends of the field, raising dust all along it.
- A Dirt Clod, a Dirt Ball and a Ton of Dirt throw clods and a cloud of dust out of the edge of the ball as it lands.

## 0.150.0 – 2026-12-20

### Changed

- A Riot Charge or Riot Blast is no longer a small blue ball: a cloud of dust rolls out of the turret along the wedge it clears, wider and fuller for the Riot Blast.
- A Dirt Charge throws clods out of the turret one after another, as from a hose, and they land as the wedge of dirt.

## 0.149.1 – 2026-12-20

### Changed

- Work under the hood: nothing new to see.

## 0.149.0 – 2026-12-20

### Changed

- A tank that goes up in sparks now shows orange streaks flying out along the rays of holes they burn, the edges of the holes glowing and cooling, and a soft pop of light at the tank, in place of a small blue ball.

## 0.148.0 – 2026-12-20

### Changed

- Liquid Dirt flows as dark, shining wet mud and dries into the ground of the round a few seconds after it stops.

## 0.147.0 – 2026-12-20

### Added

- At night and in the Cavern, explosions, burning Napalm and burning wrecks light the land around them with a short warm glow, brightest on the slopes that face them (Balanced and Ultra graphics).

## 0.146.0 – 2026-12-20

### Changed

- The Laser is a thin white-hot beam in a deep ruby glow: it shoots out from the turret, the dirt it burns through glows and cools after it, and a tank it goes through throws sparks.

## 0.145.0 – 2026-12-20

### Changed

- The shields are glowing bubbles of energy: a hit crackles round the rim, a Force Shield wobbles like jelly when it throws a shot back, and a shield grows out of its tank, flickers when weak and bursts as it comes down.

## 0.144.0 – 2026-12-20

### Added

- The land of each round now has a form of its own: the classic hills, gentle slopes, rolling hills, ridges, a canyon, mesas or dunes, with dirt that suits it.

## 0.143.0 – 2026-12-20

### Added

- Tanks, wrecks and trees cast a soft shadow on the ground under them, a little away from the light and following the slope, at the Balanced and Ultra graphics.

## 0.142.3 – 2026-12-20

### Fixed

- On a laptop or desktop the bar of a round stays one row again: Fuel and Shield are shown as their icons, and a long name or weapon is shortened with "…" only when the row is full.

## 0.142.2 – 2026-12-20

### Fixed

- A tank clangs of metal only when a shot hits it, no longer when a shot only lands near it.

## 0.142.1 – 2026-12-20

### Fixed

- The tanks in the standings between rounds and in the final result have their whole barrels again: the tips are no longer cut flat at the top.

## 0.142.0 – 2026-12-20

### Added

- Now and then a small rain cloud drifts across a day sky and rains behind the land, and half of them bring a rainbow that looks real.

## 0.141.0 – 2026-12-20

### Added

- Now and then, rarely, a small surprise crosses the sky: a cyclist with a basket across a full moon, or a jet plane with a white trail high in a day sky or a sunset.

## 0.140.0 – 2026-12-19

### Changed

- At the Balanced and Ultra graphics quality the dirt is lit by its shape: slopes facing the light are lighter, slopes turned away, valleys, deep dirt and the undersides of overhangs darker.

## 0.139.0 – 2026-12-19

### Changed

- The Plasma Blast is a cloud of violet and pink plasma that wells out of the tank, with threads of light that reach for the tanks it hurts, in place of the red ball.

## 0.138.0 – 2026-12-19

### Changed

- The Riot Bomb and the Heavy Riot Bomb burst as a cloud of dust and flying dirt in the colours of the ground, in place of a flat blue ball.

## 0.137.1 – 2026-12-19

### Fixed

- The wheels of the tanks are spaced evenly along their tracks, and the heavy tank and the half-track have one row of road wheels instead of overlapping ones.

## 0.137.0 – 2026-12-19

### Added

- Trees grow on the field, each kind of land with its own: groves on the grass, spruces and birches on the moss, pines on the stony earth, cacti and palms on the sand, firs low on the mountains and glowing mushrooms in the Cavern.
- The trees are part of the war: explosions blow them away, snap them or shake them, Napalm, nukes and lightning set them on fire, they fall and are buried with the dirt, and a tank that drives into one runs it over. The wind leans them.
- A switch on the Settings page and in the System menu turns the trees off on a device. They are only a look: shots fly through them.

## 0.136.0 – 2026-12-19

### Changed

- The tanks are drawn after real ones: a T-34-85, a Tiger II, a Panhard EBR armoured car, a Sd.Kfz. 251/9 half-track, an LCAC hovercraft, a Maginot Line turret and a ZSU-23-4. They are hit and placed just as before.

## 0.135.1 – 2026-12-19

### Changed

- The paths of older shots are slightly see-through, so the field shows through them; the path of the newest shot stays solid.

## 0.135.0 – 2026-12-19

### Added

- On a tall phone held upright, the empty room under the field shows a close-up of your own tank, which moves with the aim.
- A finger on the field shows that place in the close-up, with a thin frame on the field around it; lifting the finger there chooses the target of a guidance system.
- While a shot flies, the close-up follows it and stays a moment where it lands.

### Changed

- On a tall phone held upright, the controls are at the lower edge of the screen, near the thumbs, with the close-up above them.

## 0.134.0 – 2026-12-19

### Added

- On a phone held sideways, a thumb stick at the lower left of the field turns the turret and changes the power: the further and the longer it is pushed, the faster.
- The System menu and the Settings page can turn the thumb stick off.

## 0.133.2 – 2026-12-19

### Changed

- A new game controller layout: in a round the right stick aims and sets the power, the D-pad does it a step at a time, the left stick moves the tank, RT fires, LT engages the shield, A opens the inventory, X uses a battery and Y chooses the guidance.
- In the menus the left stick moves through them as the D-pad does, and the right stick scrolls the page, so the whole Settings page can be read with a controller.

## 0.133.1 – 2026-12-19

### Changed

- On a phone held upright, the settings of a new game take a much shorter page: the tanks and the tabs are two rows of three, the presets one row, and the name of each setting is beside its value.
- On a phone held upright, the button that starts a new game is always in sight at the bottom of the screen.

## 0.133.0 – 2026-12-19

### Added

- Play with an Xbox or PlayStation controller: aim, set the power, change the weapon, fire, open the inventory and move through the menus and pages.
- The Settings page lists what each button of the game controller does, with the names of the connected controller.
- On the big screen of a hotseat game, F1 or the Menu button of a controller opens the System menu.

## 0.132.0 – 2026-12-19

### Added

- A game can be watched on a TV or another device with its code, also once it has started: the field, the shop standings and the results, with nothing to press.
- The Join page has a link to watch the game, and the lobby of an online game shows the watch link and how many are watching.

### Changed

- When a game has already started, the Join page says that it can be watched.

## 0.131.1 – 2026-12-19

### Fixed

- The chosen guidance system, its target and an armed Contact Trigger stay chosen when the page is loaded again in the middle of a round.

## 0.131.0 – 2026-12-19

### Added

- The lobby of an online game has a Share key beside Copy, where the device can share, that sends the link and the code of the game through its own list of ways to share.

### Fixed

- Copy in the lobby of an online game works on a plain-HTTP page too, and when the link cannot be copied it says so and leaves the link selected to be copied by hand.

## 0.130.2 – 2026-12-19

### Fixed

- A page of an older or newer version is now always told that it is out of date, instead of sometimes that its message was wrong.

## 0.130.1 – 2026-12-19

### Changed

- Work under the hood: a local build of the game now runs from any folder. Nothing new to see.

## 0.130.0 – 2026-12-19

### Added

- Learn to play on the front page: a tutorial of seven short missions that teach how to aim and fire, correct a shot for a hill and the wind, shop, drive with fuel and raise a shield, and end with a first battle against a computer tank.
- Each mission tells what went wrong with a missed shot and how to correct it, and the front page tells how many missions this device has done.

## 0.129.2 – 2026-12-18

### Changed

- Projectiles in flight no longer leave a short trail of dots in the colour of their tank; their own look and glow show the way, and the traces of shots are as before.

## 0.129.1 – 2026-12-18

### Fixed

- A roller no longer drags the trace of its shot along the ground as it rolls, and a digger no longer drags it through its tunnel.

## 0.129.0 – 2026-12-18

### Added

- Weapons on the front page: every weapon and accessory, grouped by what they do and searchable, with what each does, its price, size, damage and reload, and a short scene of the real game where a tank uses it.
- In the shop, the name of an item opens what it does, without leaving the shop.

## 0.128.0 – 2026-12-18

### Added

- The sound effects are heard in stereo from where they happen on the field: shots, explosions, hits and what happens to each tank from its place, and a driving tank, a roller, a digger and the flight sound follow what makes them.

## 0.127.0 – 2026-12-18

### Added

- A Settings page, opened from the front page, sets the music, the effects, the flight sounds, the volume, the look and the graphics of this device, the same settings as in the System menu of a game.
- The front page menu can be gone through with the arrow keys of a keyboard or the remote of a TV, and Enter chooses.

### Changed

- The front page has one menu, one entry under another: the ways to play, then Settings and What's new, with places kept for Learn to play and the weapons.

## 0.126.0 – 2026-12-18

### Added

- A new hotseat, online or single player game starts with the settings of the last game of that kind on this device, single player with its computer opponents too.
- The settings of a new game can be saved as a named preset, chosen again on any setup page, renamed and deleted, and Defaults brings back the settings of a new game.

## 0.125.0 – 2026-12-18

### Added

- A Graphics row in the System menu chooses how sharp the field is drawn on this device: Auto, Performance, Balanced or Ultra.
- Auto, the default, draws a little less sharp than every pixel of a dense phone screen, and steps down to Performance by itself when a device is too slow.

### Changed

- Explosions and falling dirt draw much more smoothly on slower phones and tablets, at every quality.

## 0.124.0 – 2026-12-18

### Added

- The screen of a phone stays on during a game, so it no longer locks while you wait for your turn.

## 0.123.1 – 2026-12-18

### Changed

- The documentation of the game and its pictures are up to date: what the game is, the three ways to play it, and how to run and test it.

## 0.123.0 – 2026-12-17

### Added

- Now and then it snows on the mountains of snow and ice: grey clouds drift in with the wind, and fine snow falls from them, light, medium or heavy. A strong wind can turn heavy snow into a snowstorm.
- While it snows, craters and burnt-out wrecks slowly turn white.
- The snow shows how the wind blows: it falls nearly straight down in a calm and nearly level in a strong wind.

## 0.122.0 – 2026-12-17

### Changed

- The bombs of a Funky Bomb burn in gold, violet, red and rose, with smoke, glow and light in their own colour, so that they are easy to tell apart.
- Each bomb of a Funky Bomb flies in the colour it will burn in, and the Funky Bomb itself has the same four colours.

## 0.121.0 – 2026-12-17

### Added

- A tank that lightning strikes glows along its edges and crackles for about a second, with arcs that run along the ring of its shield, and the crackle is heard after the thunder.

### Changed

- The blue beam of a destroyed tank is a tube of plasma: two strands wind around a white-hot core, red sparks fly from the dirt it burns through, and the edges of its shaft glow for a moment after it.

## 0.120.0 – 2026-12-17

### Added

- The weapons in flight look like what they are, each pointing the way it flies: missiles with a flame that lights the air, nukes, glowing napalm, rolling balls, drills and brown missiles full of dirt. A MIRV opens into its warheads.
- You can now see which weapon is coming before it lands. With the Bomb Icon set to Small every weapon is the same dot as before, so nobody can tell, and Invisible shows nothing.

### Changed

- The tail in the colour of the player starts behind the weapon, and the weapons are drawn larger on the small field of a phone.

## 0.119.0 – 2026-12-17

### Changed

- The moon has a phase of its own in each round, from a thin crescent to full, the same on every screen. It no longer follows the real moon, and about one moon in five is full.

## 0.118.0 – 2026-12-17

### Added

- The leaderboard shows the tank of each player, and the one who leads has a golden plate and a halo of rays: everyone in a shared lead, and the whole team in a game of teams.
- After a round you see what it changed: the sums count up, the rows glide to their new places, and each row tells how many places the player rose or fell and what the round gave it.
- At the end of a game the winner is shown large in the halo: the tank of the player, or the emblem of the team.

### Changed

- The result of a round comes sooner, 0.8 seconds after its end, but not before the last explosion has been seen.
- At the end of a game on a phone the buttons are in a tidy row, and the text is as large as the number of players leaves room for.

### Fixed

- In single player the list no longer says "You (you)".

## 0.117.2 – 2026-12-17

### Changed

- Work under the hood: nothing new to see.

## 0.117.1 – 2026-12-17

### Fixed

- On a phone held sideways Aim and More are as high as a thumb needs, and so are the guidance, the menu, Leave, the full screen and Say where the window has the room.
- When your turn ends while you drive with the fuel on a phone, a press that comes a moment too late no longer changes the power of your next shot.
- On the phone of a hotseat game the fuel is in the middle of its box, with room above the word.

## 0.117.0 – 2026-12-17

### Added

- A speech bubble is heard: a radio opens its channel for a moment, with a little static and a short beep, when a tank talks and when a player says something. In a hotseat game it comes from the big screen.

## 0.116.10 – 2026-12-16

### Changed

- On a phone held upright the note that others are raising their shields is no longer over the field: whose turn it is and the clock are in the controls under it.

### Fixed

- On a phone many keys are easier to hit: those of the settings of a game and their tabs, the filters of Online games, Join, Remove, "Back to the front page", the switches at the top of a page, Sell and Buy, the weapon, Inventory and Contact Trigger.
- On the big screen the torn corner of the final result no longer touches "New game".

## 0.116.9 – 2026-12-16

### Fixed

- On a phone the names of the tanks, what is said and the wind are large enough to be read on the field, held upright or sideways, and so are the numbers of the teams.
- On a phone the names keep clear of each other, of the tanks and of the wind, also with ten players: a name that is not right at its tank has a line to it in the colour of the tank.

## 0.116.8 – 2026-12-16

### Changed

- In the shop on a phone held upright the way out of the game is only its picture, so that your name fits beside it.

### Fixed

- The host of an online game sees "Start the game" without a scroll on a phone, held upright or sideways, however many players there are.
- The lobby of an online game opens at its top on a phone, for the host and for those who join.
- On the big screen of a hotseat game a long name ends in dots, and no longer drops the players and "Start the game" under the QR code.
- Another tab of the shop or of the settings of a game opens at its top, not where the last one was scrolled to.
- On a low phone held sideways the tanks to choose from are in sight when a new online game is set up, and in a game of teams the settings have more room.
- On a narrow phone the menus of Reassign players are in line.
- On a phone the letters g, y and p are whole in the list of the players, a long name does not cut the emblem of its team, the name of the game does not touch the keys beside it, and the lines of a game in Online games do not touch each other.

## 0.116.7 – 2026-12-16

### Changed

- On a low phone held upright the controls of an online and a single player round are on two pages, Aim and More, for a player who owns something for the round, so that FIRE and the turn with its clock are always in view.
- Your name in the bar of a round is in the colour of the other text, with a square of your colour before it, so that it can be read in every colour by day and by night.

### Fixed

- On a phone the result of a round online and in single player has all the players in view, with ten players too.
- On a phone held upright the menu of the guidance and the Contact Trigger are beside each other with nothing covered, and the name of the guidance is on one line.
- In Safari the text of the menus of the guidance and its target is in the middle of them.
- On the lowest phones held sideways FIRE and the last row of More no longer go under the keys Aim and More.

## 0.116.6 – 2026-12-16

### Fixed

- The smoke at the end of a Baby Nuke, a Nuke and the other explosions of fire thins evenly, and no longer jerks.
- The light of an aurora, and the flash of a nuke in the sky, no longer light up a thin line along the edge of the land.
- The trace of every bomb of a Funky Bomb starts where the Funky Bomb went off: those of the last bombs started in the air, or were missing.
- When several Funky Bombs go off at the same time, the traces of their bombs are no longer mixed up.

## 0.116.5 – 2026-12-16

### Fixed

- On a small phone held sideways the three ways to play on the front page have keys of the same height, with the text of each on one line.
- When the server cannot create a new online or hotseat game, the reason is told beside the button that was pressed, not out of view at the top of the page.
- On a phone held sideways What's new uses the whole height of the screen.
- On a phone held sideways the front page, Online games, What's new, the lobby of an online game and joining a game keep clear of the notch.
- On a phone held sideways Create a game is wholly in view when there are no online games to join.

## 0.116.4 – 2026-12-16

### Fixed

- The button that opened the System menu or "Leave the game?" is no longer drawn over it, where it could cover the key that leaves the game.
- In the Auto Defense turn the Inventory opens with the shields first, so that they are in view also on a phone held sideways.
- On a phone Close of the Inventory and of the System menu stays in sight while the list scrolls.
- On a phone the keys of the dialogs that are opened in a round, such as Leave and Cancel, are as large as those of the other dialogs.

## 0.116.3 – 2026-12-16

### Changed

- The keys on the phone of a hotseat game are larger and further apart, so that a thumb hits the right one.

### Fixed

- On the phone of a hotseat game FIRE and Done are always in sight, at the lower edge of the screen, whatever you own.
- On a phone held sideways the settings of the parachutes fit in the prompt of Auto Defense in a hotseat game.
- When the Auto Defense turn ends, the phone of a hotseat game is back at its top, where the turn and its clock are.
- The controls of a hotseat game keep clear of the notch of a phone held sideways.

## 0.116.2 – 2026-12-16

### Fixed

- When the connection is lost during a round, an online player and the phone of a hotseat game are told so in the place of the turn, until it is back, and what cannot be sent is out of use.
- The guidance, its target and the Contact Trigger stay chosen when the shot could not be sent.
- A double tap on Done in the Auto Defense turn no longer fires a shot.

## 0.116.1 – 2026-12-15

### Changed

- On a large phone held sideways, such as an iPhone Pro Max, the text outside a round is as large as on other phones, so that more fits on the screen, as in the settings of a game and in the shop.

### Fixed

- On a large phone held sideways the controls of a hotseat game no longer shrink to less than half of their size.

## 0.116.0 – 2026-12-15

### Changed

- On a phone held sideways the controls of an online and a single player round are on two pages, so that nothing needs a scroll: Aim has the power, the angle, the weapon and FIRE, and More has the rest.
- On a phone held sideways a dot on More tells that a guidance or a Contact Trigger is armed for the next shot, and what you say to the others is behind the button Say on that page.
- On a phone held sideways the field and the controls are in the middle of the screen, and the controls are clear of the notch.
- On a phone held sideways the greatest power is written after the power, as in 450/1000, and the arrow of the angle is at the side the barrel points to.
- On a phone held sideways the weapons open over the whole screen, and the Contact Trigger is in the Inventory.
- On a phone held sideways the shop has its two pages side by side and all of Ready in view, and the end of a game shows up to ten players beside how it went.
- On a phone held sideways the settings of a new game are beside your tank and the button that starts the game, and scroll on their own.

### Fixed

- On a phone held sideways the text of the turn no longer covers the greatest power and the power, and the name of the weapon is not cut.
- On a phone held sideways the button that starts a game no longer covers the settings.
- The System menu and the Inventory open at their top on a low screen, and all of them can be reached.
- On a small phone held sideways all of FIRE is in view on the controller of a hotseat game.

## 0.115.8 – 2026-12-15

### Fixed

- The stars of the night sky are finer on a phone, where they were so large that they filled the sky; on larger screens they are as before.

## 0.115.7 – 2026-12-15

### Changed

- On a phone held upright the turn has a row of its own under your name, so that all of it can be read, with its clock.

### Fixed

- On a phone the height from which your parachutes open can be set again: its "+" was past the edge of the inventory.
- On a small phone the names in the shop no longer run over the prices, and your name is not under the button that leaves the game.
- On a phone the choice of the guidance is in the middle of its menu, and a long name fits the menu of the target.
- The result of a round has its numbers in view on a phone also with long names.
- The version at the top of the pages is not cut on a small phone.

## 0.115.6 – 2026-12-15

### Fixed

- The bar of a round stays on one row with a Heavy Shield up: the box of the turn gets narrower first, instead of the small buttons moving to a second row.

## 0.115.5 – 2026-12-15

### Fixed

- The time left of your turn over the inventory and the list of weapons, and the call to raise your shields in the inventory, can be read again by day and by night.

## 0.115.4 – 2026-12-15

### Fixed

- With Tunneling on, a shot that lands where the dirt at the bottom of the field is thin explodes there, instead of vanishing with no explosion.

## 0.115.3 – 2026-12-15

### Fixed

- On a computer the bar of a round goes on to a second row when you own more than fits on one, so that Fire, the turn with its clock and the buttons at the end are always in view.

## 0.115.2 – 2026-12-15

### Fixed

- The pictures of the tanks to choose from fit in their keys again on a phone and a tablet held upright, and a tap picks the tank it is on.

## 0.115.1 – 2026-12-15

### Fixed

- With Fast Computers on, a destroyed tank breaks up together with its own explosion in a round that is hurried, and not a second later with another bang.

## 0.115.0 – 2026-12-15

### Added

- A tank that blows up is heard: its steel tears, buckles, booms or splinters with nuts and bolts raining down, and no two tanks in a row sound alike.
- The plates and the turret that fly off clatter when they land.

### Changed

- When the energy of a tank runs out, its steel creaks tighter and tighter until it bursts, instead of a buzz that sinks.

### Fixed

- A destroyed tank is no longer heard to fire a shot just before it blows up.

## 0.114.0 – 2026-12-15

### Changed

- The parachute of a tank is cloth in the air: a round canopy with every other gore in the colour of the player, and a thin line from each seam.
- It opens when the fall begins, sways a little, leans with the wind, and the tank pulls it in after the landing.
- The barrel of a tank stays where it points while the tank comes down, and is no longer hidden for the fall.

## 0.113.0 – 2026-12-15

### Added

- A destroyed tank catches fire, breaks up in its explosion and leaves a burning wreck of its own type: plates fly off it or its turret is blown away, and what is left is burnt out, blown open or fallen in. It burns for 11 seconds and smokes for a while after. Wrecks do not stop a shot, as before.

## 0.112.0 – 2026-12-15

### Changed

- The pale ground is now limestone in beds and blocks, the brown ground earth full of stones, and the salmon ground sand with the ripples of the wind, each still in its colour of the original and lit by the sky. They sharpen in the first second of a round. The greens, the mountains and the Cavern are as before.

## 0.111.0 – 2026-12-15

### Changed

- The tanks look like real machines: plates, rivets, hatches, wheels and tracks in worn paint, lit from above, and still in the colour of their player.
- It is dark between the wheels of a tank, where the sky showed through before.
- The tanks in the choice of your tank are as sharp as the screen.

## 0.110.0 – 2026-12-15

### Added

- A tank that drives with fuel is heard: each type has an engine of its own, from the clattering tracks of the tank to the fan of the hovercraft.
- A shield that is switched on swells up around the tank with a round tone, lower the stronger the shield.
- A battery is heard as a ratchet and a clank of metal.

### Changed

- A shield that collapses is a short circuit that sputters out, lower the stronger the shield was.
- The Funky Bomb sounds more like the original: the high whine is gone, its bombs chirp higher, and each ball has a soft thump under it.

## 0.109.0 – 2026-12-15

### Changed

- An explosion looks real: a ball of black smoke with fire between its billows, which throws a few embers and comes apart into the smoke that the wind takes.
- The bombs of a Funky Bomb burn as real fire, and the smoke of each is orange, magenta, red or pink.
- A Baby Nuke, a Nuke and the last explosion of a Funky Bomb are a large, slowly billowing ball of fire. The Plasma Blast is plasma, as before.

## 0.108.0 – 2026-12-15

### Added

- The sky lights the ground a little: warm at sunset, a touch of blue by day, dim and blue at night, and darkest in the middle of the Cavern.

### Changed

- The ground is drawn as finely as the skies and the tanks: grains, stones, grass, moss and the faces of the mountains are sharp and smooth on a large screen instead of coarse squares.
- The salmon and the light green dirt, the grass, the moss and the dirt of the Cavern are calmer, so that the tanks stand out from them.
- Dirt burnt by Napalm has softer edges.

## 0.107.0 – 2026-12-15

### Changed

- An explosion is only its bang: the crackle of debris after it is gone, and so are the crackling embers of the nuclear weapons.
- No two explosions in a row sound the same: each is brighter or duller, and shorter or longer, than the one before.

## 0.104.0 – 2026-12-15

### Added

- A tank that is hurt shows it: scorched dents on its body, more of them the more energy it has lost.
- A thin wisp of smoke rises from a tank when its energy bar turns yellow, and a little more when it turns red. It leans with the wind.

## 0.103.0 – 2026-12-15

### Added

- A tank that an explosion hits clangs like steel on top of the explosion, louder the harder it is hit.

### Changed

- A shield that is hit gives an electric zap instead of a ring of metal, and it is heard as the explosion goes off.

## 0.101.0 – 2026-12-15

### Changed

- The stars of the night sky are small soft points of light in faint colours, instead of grey squares that grew with the screen: the sky looks good on a phone and on a 4K TV alike.

## 0.98.0 – 2026-12-15

### Added

- Explosions leave dark smoke that the wind blows away across the sky, the nukes the most, so the wind can be seen and not only read in the corner.
- Soft, slightly see-through fair weather clouds drift slowly with the wind behind the hills under the Plain, Shaded and Sunset skies: in each round many small puffs, a few big ones or a few long ones.

### Changed

- The nukes no longer leave their own short puff of smoke, except under the Stormy sky: their smoke now drifts with the wind.

## 0.97.1 – 2026-12-14

### Fixed

- The menus have a larger solid arrow with more room from the edge, and their list drops down below the menu in the colours of the day or night look (in Chrome and Edge).
- The menus of Reassign Players are sunken boxes like the other menus, and the weapon button has the same arrow.

## 0.97.0 – 2026-12-14

### Added

- Some night skies have northern lights: a soft green arc, or green curtains with pink, that wave and pulse slowly with the stars shining through.

## 0.96.1 – 2026-12-14

### Fixed

- The barrels of the Tank, the Armoured car, the Half-track and the Triple turret sit on their tanks again, instead of floating above them.

## 0.95.0 – 2026-12-14

### Changed

- The ground looks a step more real, in its old colours: its colour varies a little, it has grains and small stones, the dark green ground is grass in tufts and the green ground is moss.
- The rock, ice and snow of the mountains look more like photographs, in smooth tones with a fine grain.
- Dirt burnt by Napalm is charred in patches, darkest at the surface.

## 0.94.0 – 2026-12-14

### Added

- Some night skies have a moon, with seas and craters, in the phase of the real moon of the day.
- Shooting stars cross the night sky now and then, sometimes several at once.

### Changed

- The sun of a sunset now glows white in the middle and darkens to orange at its edge, like a real sun.

## 0.93.0 – 2026-12-14

### Added

- Under the Stormy sky the rain wets the ground: drops tint the top of the dirt bluish here and there, more in a heavier shower, and each speck fades slowly away.

## 0.92.0 – 2026-12-14

### Added

- A roller now rumbles with a heavy, chugging roll for as long as it rolls, deeper for the heavier rollers.
- The heads of a digger or a sandhog now scrape with a rasp that bites on and off as they dig.
- Under the jumping tones of a ball of a Funky Bomb, a high whine swells and rings out with an echo.

### Changed

- Burning Napalm catches with a crack and roars low under a flickering sizzle, with embers popping on top; Hot Napalm sizzles hotter.

## 0.91.0 – 2026-12-14

### Changed

- Explosions sound like real blasts: a sharp crack, a fat middle, a deep rumble and crackling debris that fades, bigger the bigger the explosion.
- A Baby Nuke and a Nuke go off with a crack, and embers crackle in their roar.
- A Missile and the nuclear weapons are fired with the crack of a gun, a thump and a whoosh.
- The new sounds are about as loud as the old ones, so the music and the other sounds keep their balance.

## 0.90.0 – 2026-12-14

### Changed

- Under the Stormy sky the clouds drift slowly to the side the wind blows, a little faster in a strong wind.
- The rain slants clearly with the wind, and falls straight down when there is no wind.
- Rain under the Stormy sky now comes in light, medium and heavy showers by chance; heavy rain is the rarest.

## 0.89.0 – 2026-12-14

### Added

- A volume in the System menu: Quiet, Desktop, TV or Loud. Desktop is as loud as the game has always been.
- While a game is cast to a TV, the TV plays louder than a computer, and its volume can be changed in the bar at the top of the computer's screen.

### Changed

- Stop casting is in a bar at the top of the computer's screen while casting, where it is always in view, also at the end of a game of many players.

## 0.88.2 – 2026-12-13

### Fixed

- The result of a round on a phone is shown in the same kind of box as the rest of the game, not in a brown one.

## 0.88.1 – 2026-12-13

### Fixed

- The time left of your turn is shown at the top of the weapon list and the inventory, which cover the bar on a phone, so the turn no longer runs out unseen.
- In the last 10 seconds of your turn the time turns red and the phone vibrates once more.

## 0.88.0 – 2026-12-13

### Added

- The results of a hotseat game show the QR code and the join code during the Play again countdown, on the big screen, on a TV it is cast to and on the remote control of the cast.
- New players can join the next game from them until the countdown ends or the game is full, and start it as everyone else does.

### Changed

- A phone that opens the link of a game that is full or has already started is told so plainly, with a link back to the front page.

## 0.87.0 – 2026-12-13

### Added

- At the end of a hotseat game each phone has Play again, with 30 seconds to choose, and the big screen counts down the same time and tells who is in.
- The next game starts with those who chose, when the time is out or everyone has chosen: the same room, screen and settings, a fresh start, and nobody has to join again.
- A phone that did not choose is told that the next game started without it, with a way back to the front page.

### Changed

- With fewer than two who chose to play again, the hotseat room goes back to its lobby, where new players can join by the QR code.

## 0.86.0 – 2026-12-13

### Added

- The big screen of a hotseat game can be cast to a TV with Chromecast or Google TV, from Chrome on a computer: press Cast in the lobby, in the shop or during a round.
- While the game is on the TV, the computer is its remote control: start the game, remove players, the System Menu, New game and Stop casting are there, and the music and sounds play on the TV.
- On the TV the field fills the whole screen, with no buttons on it, and whose turn it is is written in its top left corner.
- A computer that is reloaded while it casts finds the TV again and goes on as its remote control.

## 0.85.0 – 2026-12-13

### Changed

- The explosions are drawn in the style of the original, smooth and lit: a Missile and the other plain explosions are balls of reds that run outwards from black to red, with a faint red glow.
- A Baby Nuke and a Nuke are a smooth, hotter plasma with a shock ring, a red glow on the field, and shreds at the end, and dark smoke drifts up after them. The last ball of a Funky Bomb looks the same.
- The balls of a Funky Bomb are smooth waves of orange, magenta, red and pink, with a soft glow.
- With reduced motion, the explosions have no shock ring, their colours run slower and their smoke does not climb.

## 0.84.3 – 2026-12-13

### Changed

- When the server is updated in the middle of a game, the screen and the phones say so, instead of only that the game has ended.

### Fixed

- Games are no longer ended by updates of the game that do not change the server: the server is restarted only when it has changed.

## 0.84.2 – 2026-12-13

### Fixed

- On the big screen of a hotseat game, the round has one bar under the field with Menu, the sound, Look, Full screen and whose turn it is: the turn no longer covers the switches, they are no longer shown twice, and Full screen can be used during a round.
- The wind in the corner of the field has a dark edge, so it can be read on a light sky.

## 0.84.1 – 2026-12-13

### Fixed

- The trail of a Smoke Tracer is a thin line, as wide as the other traces, as in the original.

## 0.84.0 – 2026-12-13

### Added

- The Stormy sky has a new storm cloud of billows, lit from below, that is different in every round.
- Light flickers inside the storm cloud now and then.
- A light drizzle falls in showers under a storm and leans with the wind.

### Changed

- Lightning is now a forked bolt with a glow that flickers and lights up the sky, and calmer when less motion is asked for.

## 0.83.1 – 2026-12-13

### Fixed

- Holding down or quickly tapping the arrow keys no longer makes the aim fail with an error, and every press moves the turret or the power.

## 0.83.0 – 2026-12-13

### Changed

- The flames of Napalm and Hot Napalm are lower, about as high as in the original, and look more like real fire: tongues of flame with a hot core flicker over the burning pool, sparks fly up, the fire glows on the ground around it, and it dies down at the end and leaves a moment of smoke.
- With reduced motion on, burning Napalm only breathes gently, with no sparks or smoke.

## 0.82.1 – 2026-12-13

### Fixed

- When the victory, defeat or draw music at the end of a game is over, the title music fades in instead of silence.
- The music fades in and out as quickly when the game is in a tab in the background.

## 0.82.0 – 2026-12-13

### Changed

- The names over the tanks, the wind and what the tanks say are written in the same font as the rest of the game.

## 0.81.1 – 2026-12-13

### Fixed

- The barrel of a tank is one tube to its tip, with no darker end on it.
- The name and the energy bar over a tank stand clear of its barrel, not almost on it.

## 0.81.0 – 2026-12-13

### Changed

- Back to the front page is in the top right corner of every page, as in single player, and Create a game is at the bottom of the online games.
- The chosen settings tab opens into its page without a line under it, and its arrow has room before the name.
- The switches at the top of the pages have a little more room above and below their words.
- The turn of the bar has more room around its words.

### Fixed

- The words and the + and − of the keys sit in the middle of the keys, not a little above it.
- The arrows that turn the turret are drawn in the middle of their keys.
- The infinity of Baby Missile can be read.
- The tips of the buttons in a round show over the playing field, not under it.
- Privacy choices tells when they cannot be opened, instead of doing nothing.

## 0.80.0 – 2026-12-13

### Added

- A Baby Nuke and a Nuke light up the sky for a moment as they go off, and the ground and the tanks near the blast catch the light. It is much softer when your device asks for less motion.

## 0.79.0 – 2026-12-13

### Changed

- The Shaded, Sunset, Stormy and Cavern skies are smooth gradients through the colours of the original, without its bands.
- The storm cloud has a soft, gently rippled edge and a light texture, in place of steps of pixels.

## 0.77.0 – 2026-12-13

### Changed

- New music: two pieces for the rounds, and new pieces for a victory, a defeat and a draw.

## 0.76.0 – 2026-12-13

### Changed

- Fire is red when it can be pressed, by day and by night, as the fire button of the original.
- The numbers of the bar of a round keep their width, so the bar no longer moves as the power, the angle, the most power or the shield change.
- The safety threshold of the parachutes is as high as the keys beside it, with room for its words.

## 0.75.1 – 2026-12-13

### Fixed

- In the shop on a phone held sideways, Ready no longer covers the lower half of Leave the game.

## 0.75.0 – 2026-12-13

### Changed

- The tanks look like those of the original Scorched Earth: each type is drawn after its icon there, smooth and shaded in the colour of its player, and faces the way its barrel points.

## 0.74.0 – 2026-12-13

### Added

- A day look and a night look: the panels, keys and boxes have the grey face of the original by day and a dark face with green values by night.
- The look follows the light or dark mode of the device, and a switch beside the sound switches, or in the System menu during a round, chooses day or night by hand.
- A few panels have a torn corner where a cut wire sparks now and then, and warnings have hazard stripes.
- An arrow points at what is chosen, as in the original, so a choice is not told by colour alone.
- A clear two-coloured ring shows where the keyboard is on any panel.

### Changed

- The list of the weapons, the inventory and the System menu have the new look too.
- A key that cannot be pressed now lies flat with text that can still be read, instead of fading.
- The lamp of a lost connection is an empty red ring that blinks, not only a red dot.
- Between a phone and a wide window the sound switches at the top are pictures only, so the top of the page stays on one row.

### Removed

- The trial page of the look, now that the look is in the game.

## 0.73.0 – 2026-12-13

### Changed

- New title music on the pages before a game and in the lobby.

## 0.72.4 – 2026-12-12

### Changed

- Work under the hood: nothing new to see.

## 0.72.3 – 2026-12-12

### Changed

- Work under the hood: a trial page for a new look of the panels, buttons and boxes, by day and by night, for choosing from. Nothing in the game looks different yet.

## 0.72.2 – 2026-12-12

### Changed

- The flash of a nuke behind the front page is a little less white, so that the page over it stays easier to read.

## 0.72.1 – 2026-12-12

### Changed

- Work under the hood: nothing new to see.

## 0.72.0 – 2026-12-12

### Added

- The picture of the front page lives: its fires flicker and throw embers, smoke drifts, the two tanks fire in turns, their shells explode on the hills, napalm burns, and now and then a nuke flashes.
- The picture stays still when the device asks for less motion or to save data, or when it cannot keep up.

## 0.71.0 – 2026-12-12

### Changed

- A fiercer logo: the name of the game is forged steel, scarred by battle above and glowing and dripping below, on the front page and in the corner of every page.
- New icons for the tab of the browser and the home screen, and a new picture for a shared link, all from the new logo.

## 0.70.0 – 2026-12-12

### Changed

- The texts of the game are in a new font, Oxanium, in place of the DOS font. The names and the numbers on the playing field keep the font of the original.

## 0.69.2 – 2026-12-12

### Fixed

- Every bomb that a Funky Bomb throws leaves its pale blue trace, from where it leaves to where it comes down, also one that hits the dirt at once.
- The traces of the bombs of a Funky Bomb follow the arcs the bombs flew, also in thick air, in strong gravity and with Tunneling.

## 0.69.1 – 2026-12-12

### Changed

- Work under the hood: nothing new to see.

## 0.69.0 – 2026-12-12

### Added

- The dirt of the flat colours has a few pixels of the original's own colours: blades of grass in the green and the dark green, a fine dither in the others, still mostly in the colour of the round.

### Changed

- The top of the dirt is smoothed a little from a column to the next, instead of a hard staircase, also after craters and falling dirt.

## 0.68.1 – 2026-12-12

### Changed

- Work under the hood: nothing new to see.

## 0.68.0 – 2026-12-12

### Changed

- On a 4K or 8K screen at full size, the front page, the setups, the shop, What's new and the bar of a round grow with the window, as the big screen of a hotseat game does, instead of staying small in the middle.

## 0.67.0 – 2026-12-12

### Added

- A code pasted on the front page fills all six boxes, also when it is pasted as a link to the game.

### Changed

- Join with a code on the front page has a box for each of the six characters, with larger letters: typing moves to the next box and Backspace goes back.

## 0.66.1 – 2026-12-12

### Fixed

- On a phone held upright, the settings of single player and of a new online game are shown whole and scroll with the page, instead of in a small box that scrolls by itself.

## 0.66.0 – 2026-12-12

### Added

- Auto Defense has a turn of its own at the start of each round, before the first shot: every owner puts up a shield at the same time, on their own phone or page, with the field already shown.
- A shield raised in the Auto Defense turn shows on the field at once, so the others can answer it with their own.
- In the Auto Defense turn a bright prompt tells its owners to raise their shields now, with the time left, and their inventory opens by itself; the others see whom they wait for.
- In the Auto Defense turn the fire button says Done; on a hotseat phone the shields come first.
- The Auto Defense turn ends as soon as every player who owns it is done, or after 20 seconds: putting up your last shield is done, and an owner with no shield has no turn.
- A computer that owns Auto Defense puts up its strongest shield at once, so nobody waits for it.

### Removed

- The shop no longer asks which shield Auto Defense raises, and no shield goes up by itself at the start of a round.

## 0.65.4 – 2026-12-12

### Fixed

- On a phone, a long player name in the bar of a round is shortened with an ellipsis, so that the turn no longer covers Max and Max is never cut off.

## 0.65.2 – 2026-12-12

### Fixed

- The settings of a new game keep their tabs on one row and their names beside the values in a window 1630 to 1829 pixels wide, as the column of your tank stays narrow there too.

## 0.65.1 – 2026-12-12

### Fixed

- The note that your tank was destroyed leaves the field after a few seconds, instead of staying for the rest of the round.

## 0.65.0 – 2026-12-12

### Changed

- The full screen switch at the top of the pages has its name beside its picture on a wide screen.
- The column of your tank is narrower on a laptop screen, so that the settings of a new game have more room.
- A test version of a change shows its version as v0.65.0-6583f0.

### Fixed

- The front page fits the screen of a phone or a tablet again, instead of being cut off at the side.
- The computer opponents of single player are listed in one column under the menu that sets them all.

## 0.64.2 – 2026-12-12

### Changed

- Work under the hood: nothing new to see.

## 0.64.1 – 2026-12-12

### Changed

- Work under the hood: nothing new to see.

## 0.64.0 – 2026-12-12

### Added

- When something goes wrong in the game or on the server, a report of the error is sent so that it can be fixed, without anything that tells who you are.

### Changed

- The privacy policy tells what a report of an error holds.

## 0.63.2 – 2026-12-11

### Fixed

- With Fast Computers, the rest of a round after your tank is destroyed goes about three times as fast: the shots of the computers fly fast again, and their explosions and the falling dirt no longer hold each turn at the usual pace. The round still goes just as it would have at the usual pace.
- In single player, the note that your tank was destroyed says the rest of the round is fast-forwarded only when Fast Computers is on.

## 0.63.1 – 2026-12-11

### Fixed

- The counting of how the game is played and the ads are switched on in the game at scorch.mobile.

## 0.63.0 – 2026-12-11

### Added

- The whole game can be on the full screen: the switch at the top of every page keeps the front page, the lobby, the shop and the field on the whole screen, and the game remembers it and goes back to the full screen on the first click or tap.
- Added to the home screen of a phone, an iPhone too, the game opens on the whole screen with its own name and icon.

### Changed

- The pages fit the screen without scrolling the page: the settings, the lists and the changelog scroll inside their own box, the top bar stays in sight, and the button that starts the game is always on the screen, also on a phone held sideways.

## 0.62.0 – 2026-12-11

### Added

- The game counts how it is played, without cookies and without anything personal: which pages are opened, and when a game is started, a round played, a game finished, the shop used or a phone joined.
- A Privacy page, linked from the front page, tells what is counted, how the ads use cookies and what the game keeps on your device.

## 0.60.0 – 2026-12-11

### Added

- Ads pay for a game server that is always on: a banner on the front page, in the lobbies and in the shop of the big screen, and at most every third shop a full-screen ad when you are done buying. Never during a round, and never on a hotseat phone.
- Privacy choices on the front page, to change what you allowed the ads to do.

## 0.59.1 – 2026-12-11

### Fixed

- With Fast Computers, the round the computers play after your tank is destroyed now goes just as it would have at the usual pace, also when their shots dig or fly off the field, only sooner.

## 0.59.0 – 2026-12-11

### Added

- Scanned mountains, as in the original: in a part of the rounds the land is a craggy mountain face of rock, ice or snow, lit from one side, in 16 colours with the grain of a photograph, and the picture shows wherever there is dirt. How often is set in the Landscape settings (Scanned mountains, 20 % of the rounds by default).

## 0.58.0 – 2026-12-11

### Added

- The Cavern sky of the original: a ceiling of dirt hangs over the field, with a dark cave in the colour of the dirt between it and the ground. Shots explode on the ceiling, and what goes out over the top through a hole in it is gone. It can be chosen as the sky, and a random sky can be a cavern.

## 0.57.0 – 2026-12-11

### Added

- The land can be set in the Landscape settings, as in the original: Bumpiness for more or fewer small hills and bumps, Slope for gentler or steeper hills, Flatten Peaks to keep the hills from getting too steep, and Random Land to have all three drawn by chance for each round.

## 0.56.0 – 2026-12-11

### Changed

- The triple turret has a wide turret with three barrels side by side, and each of its three missiles leaves from its own barrel, a little apart from the others.

## 0.55.2 – 2026-12-11

### Changed

- The big screen of a hotseat game scales to large displays, from Full HD to 8K: the text, the turn, the result of a round, the shop, the standings and the QR code grow with the screen in the same proportion as the playing field.
- The lobby of the big screen fits on the screen without scrolling, also in a browser window that is not in full screen.
- The edge of the playing field, in the colour of the walls, is thicker on a 4K or 8K display, so that it is as easy to see there.

### Fixed

- The playing field is drawn sharp again after its window is moved to a display of another pixel density.

## 0.55.1 – 2026-12-11

### Changed

- Work under the hood: the plan tells what is left for version 1.0.0. Nothing new to see.

## 0.55.0 – 2026-12-11

### Changed

- A new game has a strongest wind of 100 instead of 200, so that a wind that blows shots far off course comes more rarely; the host can still set it up to 500.

## 0.54.0 – 2026-12-10

### Changed

- A hotseat game is set up first: its settings are chosen on a page of their own, and the QR code for joining is shown when the game is opened. The lobby no longer has the settings, so those who join see the game they join.

### Fixed

- The setup and the lobby of a hotseat game have a way back to the front page.

## 0.53.3 – 2026-12-10

### Fixed

- A shield stops the bombs a Funky Bomb throws from beside its tank, and what comes up out of the dirt under it, instead of letting them in.

## 0.53.2 – 2026-12-10

### Fixed

- With Fast Computers, a round no longer speeds up when the player is destroyed and only one computer is left: its last explosions are seen at their usual pace.

## 0.53.1 – 2026-12-10

### Fixed

- The traces of the bombs a Funky Bomb throws reach the top of their arcs, also when they fly only a short way, as from a destroyed tank that goes off as a Funky Bomb.
- The traces of those bombs reach where the bombs came down: the balls of the bombs no longer blow away their ends.
- The traces of those bombs all go when the last ball of the Funky Bomb starts, as in the original, instead of losing where they start under it.
- A tank that a Funky Bomb destroys waits for the whole Funky Bomb to be over before it explodes.

## 0.53.0 – 2026-12-10

### Changed

- The tanks have new pictures: shaded in the colour of their player and lit from above, with tracks and road wheels, armour plates, hatches and slits, and barrels that are tubes. Each is as wide and as high as before, so where a tank is hit does not change.

## 0.52.0 – 2026-12-10

### Added

- Flight sounds can follow the speed of a shot, as Vel of the original does: the faster the shot, the higher the tone. The switch of the flight sounds steps through off, by the height and by the speed.

## 0.51.0 – 2026-12-10

### Changed

- In the bar that tells how a round of teams stands, the power of each team reaches out from the middle, so that it shows how much each has left and which is ahead.
- That bar and the energy bars of the tanks are rounded tubes through which the field is seen, and what fills them is rounded and gleams.
- The power of the teams is in the colours of energy, green, yellow and red, as the bars of the tanks are.
- What a hit bites off an energy bar flashes for half a second before the bar runs down over it.

## 0.50.0 – 2026-12-10

### Added

- The emblems of the two teams are on the front page, large at its edges, or small at its foot on a phone.

### Changed

- The bar that tells how a round of teams stands is a third larger, and its emblems look as if made of metal.
- The power of a team in that bar counts what the shields of its tanks have left, as well as their energy.

## 0.49.0 – 2026-12-10

### Changed

- The icons of the weapons and the accessories are drawn without pixels, so that they stay sharp at any size and look as in the original at its size.

## 0.48.0 – 2026-12-10

### Changed

- The flight tone is called Flight sounds, as in the original, and can be turned on and off in the System menu too.
- The System menu has the music and the effects too, and a picture before each of its choices.

## 0.47.0 – 2026-12-10

### Changed

- Talking Tanks is a setting of single player only. In an online or a hotseat game people play every tank and talk for themselves, so the tanks there say nothing by themselves.

## 0.46.0 – 2026-12-10

### Changed

- The settings of a game are in the groups and the order of the menus of the original: Game, Economics, Physics, Landscape, Play options and Weapons, each under its own tab.
- The names of the settings are in a column, and every value starts at the same place beside it. On a narrow screen the name is above its value.
- Computers Buy and Fast Computers of single player, and who can join an online game, are among the other settings where the original has their kind.

## 0.45.0 – 2026-12-10

### Added

- The size of the field is a setting of a game: Small, Medium, Large as before, or Huge. The tanks and the explosions are the same on every field, so a small field is a close fight and a huge one a long-range one.

## 0.44.0 – 2026-12-10

### Changed

- On a phone held upright, the field of an online or a single player round is at the top and the controls are under it over the whole width, with large buttons at the edges and FIRE as the largest.
- On a phone held sideways, the controls of a round are a panel of rows beside the field, in an online game as in single player, with buttons large enough for a thumb.
- The shop on a phone held sideways shows the list over the whole height of the screen, with the money, the pages and Ready in a column beside it.
- The phone of a hotseat game held sideways has the dial at the left and the weapon and FIRE at the right, in sight without scrolling.
- The list of the weapons on a phone held sideways is in two columns.

### Fixed

- The switches of the sound no longer run out of a narrow screen: there they are only their pictures.
- The choices of the settings and of the list of online games go on to the next row on a narrow screen instead of out of it.

## 0.43.0 – 2026-12-10

### Added

- Napalm and Hot Napalm leave the dirt they burned on blackened, in speckles of darker shades as in the original. The marks stay for the rest of the round, fall with the dirt and are blown away with it.

## 0.42.0 – 2026-12-10

### Changed

- The shields are drawn as smooth rings, as the tanks are, and not in large pixels. The ring is centred on the tank and stands clear of the turret, and the name and the energy bar of the tank are lifted over it.
- The bars of a Mag Deflector are smooth too, and a little higher over the tank.

## 0.41.0 – 2026-12-09

### Added

- Teams, as in the original: a game can be set to Standard, Corporate or Vicious teams, and each player chooses one of two teams in the lobby, Team Vanguard or Team Aegis.
- The teams are always even: as many players in both, or one more in one of them. A change that would make them uneven cannot be chosen, and if players leave before the game starts, those who joined the larger team last are moved.
- Standard teams: a round ends when one team is left, the whole team wins it, and hitting a teammate costs points.
- Corporate teams: as Standard, and a team shares one bank account in the shop.
- Vicious teams: as Standard until one team is left, and then everyone is against everyone.
- Each team has an emblem, shown with the name of a tank on the field, after the name of a player in the lists and the standings, and beside the name of the team: a spearhead in a V over a tank track for Team Vanguard, and a spiked shield with an A for Team Aegis.
- On the field the emblem of the team is before the name of a tank, and both are in the colour of the team: orange for Team Vanguard and blue for Team Aegis.
- A bar at the bottom of the field tells how a round of teams stands: the tanks each team has left, and how the energy of those is shared between the teams.
- Single player: the teams of you and of each computer opponent are set before the game, and the computers do not aim at their teammates.

## 0.40.0 – 2026-12-09

### Changed

- A Funky Bomb throws its bombs one at a time, each when the ball of the one before has grown, and they fly much faster, as in the original.
- A Funky Bomb sounds as in the original: each ball is a run of jumping tones, each bomb chirps as it flies, and the last ball roars as a Baby Nuke does.
- The flight tone follows the original: it starts at the same pitch from every tank and rises with how high the shot is above where it was fired.
- The bombs of a Funky Bomb come down further apart, as on the default screen of the original: up to about twice as far from the hit as before.
- The wind no longer pushes the bombs of a Funky Bomb, as in the original: they fly the same arcs in every wind.
- The bombs of a Funky Bomb rise as high and come down as far in every gravity, as in the original.
- A Funky Bomb beside a side of the field throws its bombs slower towards it, so none of them flies out, as in the original.

## 0.39.0 – 2026-12-09

### Added

- A Funky Bomb ends as in the original: when its bombs have gone off, a last large ball of red and black plasma goes off where it hit, digs a crater twice as wide as the first and hurts the tanks it reaches.

### Changed

- The Funky Bomb is stronger than before because of its last ball.

## 0.38.0 – 2026-12-09

### Added

- A third way to take turns, Synchronous: everyone sets a shot and presses fire to get ready, and when all are ready the shots go off at the same time.
- In the Synchronous mode a tick above a tank shows that its player is ready, and the bar tells how many are still waited for and how much time is left.
- The computer players of single player play the Synchronous mode too.
- The list of online games can show only the Synchronous games.

## 0.37.0 – 2026-12-09

### Added

- Reassign players in the System Menu of single player: turn your tank over to a computer of any kind in the middle of a game, and take it back.
- In the same list you can change the kind of any computer tank, and its name follows.

## 0.36.0 – 2026-12-09

### Added

- A guidance system can be aimed at any point of the field: with one chosen, click or tap the field in an online game or in single player, and the shot is steered there and goes off at that point.
- The point is marked on the field with a cross, and the list of targets takes it back to a tank or to none.

## 0.35.0 – 2026-12-09

### Added

- Free Market, a setting of a game as in the original, off at first: the prices of the shop follow the demand, so what is bought a lot gets more expensive and what nobody buys gets cheaper, with a delay and a little bounce.
- With Free Market the shop shows the prices of the day, an arrow where a price is above or below its list price, and what each item you have sells for.

### Changed

- With Free Market the computer players of single player pay the prices of the day too.

## 0.34.0 – 2026-12-09

### Added

- Two more pieces of music for the rounds.

## 0.33.0 – 2026-12-09

### Added

- Extra Dirt as a setting of a game, off at first as in the original: on, a Dirt Charge throws its dirt half as far again.
- Talking Tanks as a setting of a game, off at first as in the original: the tanks say a line of their own in a speech bubble when they fire and when they are destroyed, all of them or, in single player, only the computers.
- Talk Probability as a setting of a game: how often a tank that talks says its line, from 0 to 100 per cent.

## 0.32.0 – 2026-12-09

### Added

- Single player has the computer players of the original: Moron, Shooter, Poolshark, Tosser, Chooser, Spoiler and Cyborg, chosen for each opponent, and Unknown, which is one of them and does not tell which.
- A Cyborg goes for the tanks that are weak, that lead the game or that have shot at it.
- The computer tanks are named after their kind.

### Changed

- The kinds replace the levels Easy, Normal and Hard: a Moron is what Easy was, a Tosser is near Normal but its first shot is a guess, and a Spoiler is Hard that hits more often but does not count viscous air.

## 0.31.0 – 2026-12-09

### Added

- You can retreat from a round, with the R key or from the System Menu: your tank leaves and blows up, nobody gets points for it, and it costs you nothing. It asks first.
- The System Menu, with F1 or its button: Clear the traces wipes the traces off your field, and the host can end a round with a Mass Kill, where those who are left share the reward and nobody wins.
- More keys of the original in a round: S chooses a shield and E engages it, T opens the Inventory, U tells the round and the walls, and K answers as the original does.

### Changed

- On a wide screen the choices of Walls and Sky in the settings of a game are on one row.

## 0.30.0 – 2026-12-09

### Changed

- A MIRV or a Death's Head that hits something before it has split goes off there as one warhead and throws the others on the way it was going, as measured from the original.
- A Funky Bomb throws five to ten bombs instead of six, all as high and each sideways at a speed of its own, as measured from the original: low on the field they fly far, high on a hill they fall back near where it hit.

## 0.29.0 – 2026-12-09

### Changed

- A roller rolls on the Shield or the Heavy Shield of another tank as on ground, as in the original: one that comes down on the shield rolls off it and takes nothing from it, and one that rolls to it along the ground explodes at its edge.

## 0.28.0 – 2026-12-09

### Added

- The picture buttons of a round tell what they are at once when they are pointed at: leaving, the full screen, the music, the effects and the flight tone, which follows the height of what flies.
- The buttons of the sound and of leaving that have words have the same pictures before the words.

## 0.27.0 – 2026-12-09

### Added

- A parachute that opens is seen: the tank comes down under a white parachute of the shape of that of the original, at half the speed of a fall without one, as measured.

### Changed

- A fall under a parachute is heard for as long as it lasts, and after an explosion the turn waits until the tank is down.

## 0.26.1 – 2026-12-09

### Fixed

- A shield that a blast wears is shown weaker on the field at once, also while other blasts are still seen.

## 0.26.0 – 2026-12-08

### Added

- Each sort of weapon is fired with a sound of its own: a Baby Missile is a pop, a Nuke a deep boom, and rollers, dirt weapons, Napalm, tracers and the weapons that split each have theirs.
- Sounds for what happens in a round: a tank that falls and lands, a tank destroyed, a shield hit or used up, a Force Shield throwing a shot back, a Mag Deflector pushing one away, dirt landing, and thunder with lightning.
- The flight tone of the original, as a third sound switch: a tone that rises and falls with the height of the shot. It is off until you turn it on.

### Changed

- A dirt weapon that lands is a soft thud instead of a click.

## 0.25.0 – 2026-12-08

### Added

- Single player has the setting Computers Buy: turn it off and the computer tanks keep their money instead of shopping.
- Single player has the setting Fast Computers: turn it on and the rest of a round goes faster once your tank is destroyed.

### Changed

- Single player no longer speeds up by itself after your tank is destroyed: that is now the setting Fast Computers, off at first as in the original.

## 0.24.0 – 2026-12-08

### Added

- Parachutes can be set passive or deployed, and their safety threshold from 1 to 100, beside the accessories: one opens only when deployed and the fall would do more damage than the threshold. The P key changes the state, as in the original.
- The shop shows the rounds left and the interest your money has earned since the start of the game.

### Changed

- A bundle that does not fit under 99 is sold in part, for a fifth more per item, as in the original, instead of being refused.

## 0.23.2 – 2026-12-08

### Changed

- Lightning is a thin yellow bolt as in the original: it comes down from the top of the field in a zigzag and frays into a few strands on the way.
- The treads and the wheels of the tanks are solid, in a darker shade of the colour of the tank: the sky and the ground no longer show through them.
- With Medium or Large explosions a Baby Nuke and a Nuke go off as a ball that shades from red to black, as in the original, and as plasma only at Normal.

## 0.23.1 – 2026-12-08

### Added

- A link to the game shows a picture of it where the link is shared, with the name of the game and what it is.
- The tab of the browser has an icon: a tank.

## 0.23.0 – 2026-12-08

### Added

- The sky of a game can be chosen in the settings: Random, or one sky for every round. The Black sky of the original is among them.
- Hostile Environment is a setting: turned off, the lightning of a storm strikes but does no damage.
- Bomb Icon is a setting: a projectile is drawn Big, Small or not at all (Invisible).
- Useless Items is a setting. It is off at first, as in the original: the shop hides the Smoke Tracer when every shot leaves a trace, the Earth Disrupter when no dirt hangs in the air and the Contact Trigger when nothing tunnels.

## 0.22.2 – 2026-12-08

### Changed

- The explosions of a Funky Bomb look as in the original: solid balls through which waves of orange, magenta, red and pink run, with black between them.

### Fixed

- The traces of the bombs that a Funky Bomb throws stay in the air until the last of its explosions is over, as in the original. They faded away one by one.

## 0.22.1 – 2026-12-08

### Changed

- Work under the hood: nothing new to see.

## 0.22.0 – 2026-12-08

### Added

- Two new pieces of music play during the rounds, among the four there were.

## 0.21.0 – 2026-12-08

### Added

- Every weapon and accessory has its icon from the original, in the shop and in the list of the weapons.

### Changed

- The weapon is chosen from a list of our own in the style of the original, with the icon, the name and how many are left. On a phone it opens as a sheet at the bottom of the screen.
- The shop is in the style of the original: Weapons and Miscellaneous are pages of their own, on tabs, and each row tells how many you have, the icon, the name and the price of a bundle.
- The shop has as many columns as the names fit in: two on a desktop and three in a very wide window. The shield that Auto Defense raises is chosen in the bottom row, beside Ready.

## 0.20.1 – 2026-12-08

### Changed

- On a desktop the bar and the field of a round stay together in the middle of the window, instead of the bar at the top and the field apart from it.

## 0.20.0 – 2026-12-08

### Fixed

- The trace of a Tracer, and of every shot with Trace Paths on, is a clean thin line instead of dots far apart.
- The trace of a shot ends where it lands, as in the original: the tunnels of a digger or a sandhog and the way of a roller along the ground are no longer traced.
- The cloud of a Stormy sky has a smooth wavy edge as in the original, instead of a jagged one.

## 0.19.0 – 2026-12-08

### Added

- A shield that is up can be taken down with Lower shield beside the accessories, as in the original. The shield is not given back, and another one can be put up.

## 0.18.1 – 2026-12-06

### Changed

- A shot that hits a Shield or a Heavy Shield directly does not explode, as measured from the original: the shield loses a little of itself, a tenth for a Shield and less for a Heavy Shield, whatever the weapon. An explosion beside the shield wears it as before.

## 0.18.0 – 2026-12-06

### Added

- Play Order as a setting of the classic mode, as in the original: Random, Losers first, Winners first or Round robin.

### Changed

- In the classic mode the turn passes from tank to tank from the left to the right, from a player drawn to go first, as measured from the original. Before, the whole order was drawn.

## 0.17.1 – 2026-12-06

### Changed

- A fall hurts a tank twice as much as before, as measured from the original: 2 of its energy for each pixel fallen. A parachute opens for a shorter fall than before.

## 0.17.0 – 2026-12-06

### Added

- Borders Extend as a setting, from 0 to 10000 as in the original: how far past the sides of the field a shot is followed before it is lost. At 0 nothing that leaves by a side comes back with the wind.

## 0.16.0 – 2026-12-06

### Added

- Gravity as a setting, from 0.05 to 10 as in the original: with less of it the shots fly further, with more they fall short. The computer players and Ballistic Guidance aim with it.

### Fixed

- Turning Tunneling off no longer sets the air viscosity back to 0.

## 0.15.1 – 2026-12-06

### Changed

- Shields look as in the original: a thin, sharp ring with nothing inside it, a thicker one for the Heavy Shield and the Super Mag, and two yellow bars over the tank for the Mag Deflector.
- A shield is as large as in the original and around the bottom of the tank: it reaches a little further than before, and what flies into it is stopped there. Only the part of the ring that is in the sky is seen.

## 0.15.0 – 2026-12-06

### Added

- Air Viscosity, a new setting from 0 to 20: thick air slows down everything that flies, as much as in the original.

## 0.14.0 – 2026-12-06

### Added

- Tunneling, as in the original: a shot that lands in the dirt burrows into it before it explodes. It is a setting of the game, on by default.
- The Contact Trigger: arm one for a shot with its button or the minus key, and the shot explodes where it lands instead of burrowing.

## 0.13.0 – 2026-12-06

### Added

- Auto Defense is in the shop at the price of the original, which grows with the rounds left and falls with the interest.
- The owner of Auto Defense chooses a shield in the shop, and one of it goes up around the tank by itself at the start of each round.

### Changed

- With classic turns, shields and batteries can be used only on your own turn, before you fire, as in the original.

## 0.12.2 – 2026-12-06

### Changed

- Napalm spills about half as much as before, as much as in the original, so it no longer burns tanks far from where it lands; Hot Napalm spills less too.

## 0.12.1 – 2026-12-06

### Fixed

- The next turn waits until a destroyed tank has finished exploding: its beam of light or its flames are no longer still burning when the next player fires.
- The flames of Napalm burn out before the next turn starts.

## 0.12.0 – 2026-12-06

### Added

- The scoring of the original as a setting: Basic pays only for kills and for surviving, Standard also for damage, and Greedy ranks the players by their net worth.

### Changed

- The standings show the points each player has scored in the game, as the rankings of the original, or the net worth with Greedy scoring; the shop on the big screen still shows the money.
- Destroying a tank pays $1,500 on top of the damage instead of $2,000, so that a whole tank is worth $3,500, as measured from the original.

## 0.11.0 – 2026-12-06

### Added

- The guidance systems of the original: Heat Guidance, Ballistic Guidance, Horz Guidance, Vert Guidance and the Lazy Boy can be bought and fired with.
- Choose a guidance system for the next shot beside the weapon, and its target by tapping the name of an opponent; G goes through them on a keyboard.
- Heat Guidance steers to a tank the shot comes near, Horz and Vert Guidance turn at the level or over the target, and Ballistic Guidance sets the power that hits.
- The Lazy Boy flies straight to its target and climbs over the hills in its way.

## 0.10.0 – 2026-12-05

### Added

- All the walls of the original: Concrete stops a shot, Padded throws it back at half the speed and Spring faster, next to None, Rubber and Wraparound.
- Random walls change each round and Erratic walls after each shot.
- The edge of the field is drawn in the colour of the walls in effect, as in the original.

## 0.9.1 – 2026-12-05

### Changed

- The Sandhogs dig as in the original: several heads dig straight tunnels that turn now and then, and set off charges along them, and the dirt above falls a moment later.

## 0.9.0 – 2026-12-05

### Added

- The size of the explosions is a setting, as Scale in the original: Normal, Medium or Large. Medium makes every explosion twice as large and Large three times, craters and all.

### Changed

- The bombs of a Funky Bomb are a little smaller, of the sizes measured from the original.

## 0.8.1 – 2026-12-05

### Fixed

- On a phone held sideways, the single player game shows the whole bar beside the field again, and the page no longer scrolls sideways.

## 0.8.0 – 2026-12-05

### Added

- A destroyed tank explodes a moment later, as in the original: as a Baby Nuke or a Nuke, a Funky Bomb whose bombs fly out of the tank, Napalm, a beam of light that burns a shaft down through the dirt, a burst of sparks, a ball of dirt, a Missile, or with nothing to be seen.
- The explosion of a destroyed tank hurts the tanks it reaches, and a tank it destroys explodes in turn.

### Changed

- A round is over only when the destroyed tanks have exploded.

## 0.7.0 – 2026-12-05

### Added

- A Full screen button in the bar of a round, where the browser can show the game on the whole screen. On an iPhone, add the game to the home screen to play it without the bars of the browser.

### Changed

- A round fills the whole window, with no margins around it, and the bar under the field is gone: leaving the game and the music and sound switches are small pictures at the end of the bar above it.
- The skies are those of the original: Plain, Shaded, Stars, Stormy and Sunset, sometimes with a big yellow sun, and the land is of one of six flat colours for a round.
- The wind is written in the top right corner of the field, as in the original.
- The bar above the field in an online game and in single player looks like the status bar of the original: grey, with black text, the power and the angle first, the name in the colour of the tank and the most power it can fire with.

### Fixed

- The controls beside the field on a phone held sideways no longer scroll sideways.

## 0.6.3 – 2026-12-05

### Changed

- The Diggers eat twisting, cave-like tunnels in a tenth of a second, and the dirt above them falls a moment later, as in the original.

## 0.6.2 – 2026-12-05

### Fixed

- Rollers roll at an even, slower pace, as in the original: downhill and along level ground, never up, and they explode where the ground starts to rise.
- Napalm and Hot Napalm spill all at once and burn for under a second, as in the original.
- A bomb of a Funky Bomb thrown into a slope explodes there, instead of flying on through the dirt.

## 0.6.1 – 2026-12-05

### Fixed

- A Ton of Dirt, a Dirt Ball and a Dirt Clod drop their ball of dirt at once, with no explosion, as in the original; what of it hangs in the air falls a moment later.

## 0.6.0 – 2026-12-05

### Added

- Enter fires, as the space bar does.
- B uses a battery and I opens the inventory, as in the original.
- F makes the arrow keys move your tank with fuel, until F or Escape, as the Moving Control Panel of the original.

### Changed

- Shift with an arrow key now aims finely, as in the original, instead of in big steps.

### Fixed

- The arrow keys aim again after a weapon is chosen with the mouse, instead of changing the weapon.
- The lines between the players in the standings no longer touch the names, and there is no line under the last.

## 0.5.0 – 2026-12-05

### Added

- Fuel Tank in the shop: 100 units of fuel for $10,000, as in the original.
- Move your tank with fuel: hold the arrow buttons beside the fuel, or press A and D in an online game. A step takes a unit of fuel, and a unit more for each pixel climbed.
- A tank cannot climb a slope that is too steep, and down a steep slope it slips, slides to the bottom and is hurt by the fall unless a parachute opens.
- In the classic mode a tank moves on its own turn before it fires; in the live mode at any time, but not faster than a set speed.
- The Bunker is a fixed emplacement: it cannot buy fuel or move.

### Changed

- A tank stands on the highest ground under it, as in the original: it drives over small dips, and falls only when the ground under all of it is gone.
- A tank that slips is seen sliding down the slope and falling, not jumping to the bottom.
- A tank on uneven ground is drawn down on its lower side, so that it does not seem to hover.
- An explosion blows away the traces it covers, of a Smoke Tracer and of every shot.
- At the end of a game Play again, Change settings and Leave the game are on one row under the standings.

### Fixed

- The shop no longer hides how many of an item you own under the Sell button on a narrow row.
- A shot that falls down a hole to the bottom of the field explodes there, as on the ground, instead of vanishing.
- The bar of a round fits on one row with a shield up and fuel, without hiding whose turn it is.
- A shot that hits a Shield or a Heavy Shield explodes on the shield, not inside it on the tank.

## 0.4.0 – 2026-12-05

### Added

- Choose your tank when you join: Tank, Heavy tank, Armoured car, Half-track, Hovercraft or Bunker. As in the original, a wider tank is easier to hit and the small Bunker harder.
- Computer players have tanks of all kinds, and some have a triple turret, which fires three Missiles or Baby Missiles at a time.

## 0.3.0 – 2026-12-05

### Added

- Join a game with its code of six characters: type it on the front page under "Join with a code", or read it aloud to the others.
- The screen of a hotseat game shows the code under the QR code, and an online game shows it next to its link.

### Changed

- The code of a game no longer changes every 30 seconds: it stays the same as long as the game is there.
- Trying too many wrong codes stops joining from that address for ten minutes, so that a private game cannot be found by guessing.

## 0.2.0 – 2026-12-05

### Added

- A Nuke and a Baby Nuke growl low for as long as their explosion lasts.
- Each bomb that a Funky Bomb throws whines as it flies, the higher the further it is thrown.
- The end of a game has a heading for how it went: Victory!, Defeat or It's a draw! A drawn game has music of its own.
- A round under a storm sky has thunder music of its own.
- The computer players buy different weapons each, and parachutes now and then, and do not all turn up with the same thing.

### Changed

- A Funky Bomb throws its bombs one after another, to the left and to the right, to random distances: more of them land near, and some fly far.
- A tank loses its energy when the explosion has faded, not while it is still growing, and its energy bar runs down and does not jump.
- The way back from a page is a button like the others.
- The flames of Hot Napalm are lower.

### Fixed

- The difficulty of a single player game is chosen from buttons like the other settings, not from a tiny menu.
- The list of the weapon menu can be read: it was dark text on a dark background.
- A Laser also hits a tank when its beam goes through the turret, or right beside the body: it was easy to miss a tank that the beam was seen to touch.
- Music that is on starts at the first touch of the page, also in browsers that hold it back without telling.

## 0.1.0 – 2026-12-04

Everything made before the versions were counted.

### Added

- Hotseat games: one big screen for everyone, and phones that join as controllers by scanning a QR code.
- Online games: everyone plays on a device of their own. A game is public, in the list of the lobby, or private, joined with a link.
- Single player: a game against computer tanks on this device, on three levels.
- Two ways to take turns: classic, one player at a time, and live, everyone at once.
- Rounds with a shop between them: money for damage, interest, and selling back what was bought.
- The weapons of the original: missiles and nukes, MIRV and Death's Head, Leap Frog, Funky Bomb, rollers, diggers and sandhogs, dirt and riot weapons, Napalm, Liquid Dirt, Earth Disrupter, Plasma Blast, Laser and tracers.
- Shields, Mag Deflectors, parachutes and batteries.
- Wind that can change, walls around the field, and Suspend Dirt.
- A sky and a land drawn by chance for each round, with lightning in a storm.
- The look of the original: metal panels and the IBM VGA font.
- Music and sound effects, each with a switch of its own.
- This list, and the version of the game on the front page and in the top corner.
