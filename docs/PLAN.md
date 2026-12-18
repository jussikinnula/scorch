# SCORCH – plan

Status: version 0.123.0, 18 December 2026. The core of the original is in the game: the three ways to play, the whole arsenal, the settings of the original and its computer players in single player. This plan tells what the game is and how it is built. What is still to be done is in the [GitHub issues](https://github.com/jussikinnula/scorch/issues), not here; where this plan names something that is not built, it says so.

Sources: the original Scorched Earth 1.5 (its manual and the game itself run in DOSBox-X, see [ORIGINAL.md](ORIGINAL.md)), the tank-duel prototype and sirad-web-app. The original is the source of the rules and the numbers, tank-duel is only a reference for ideas, and sirad-web-app is the model for the server, the tests and the deploys.

## 1. Goal

An artillery game in the browser that follows the original Scorched Earth as far as is sensible: terrain that is destroyed and piles up, wind, a large arsenal, money and a shop between the rounds. It is a game between people, 2–10 players, on a shared big screen or each on a device of their own, and a single player game against the computer players of the original.

The name is SCORCH and the address is `scorch.mobile`. The game uses its own graphics, sounds and texts, nothing from the files of the original. Only the small icons of the weapons follow the shop of the original cell by cell, drawn again as sharp shapes (ORIGINAL.md, "The shop and its icons").

The deliberate differences to the original:

| The original                                 | This game                                                                  |
| -------------------------------------------- | -------------------------------------------------------------------------- |
| Computer opponents (Moron … Cyborg)          | Only in the single player game: the same seven kinds and Unknown           |
| Everyone on the same keyboard                | Everyone has a device: a phone or a tablet as a controller, or a browser   |
| Local play only                              | Three ways to play: hotseat (QR code), online and single player            |
| Simultaneous mode without reload times       | Live mode, where each weapon has its own reload time                       |
| Buying on the shared screen, one at a time   | The shop is on each player's own device: everyone buys at once, in private |
| Reduced controls in the simultaneous mode    | The full controls in every mode, because nobody shares a keyboard          |
| A dead player waits for the end of the round | A dead player can write speech bubbles above the wreck of the tank         |

## 2. Ways to play

There are two independent choices: how the game is joined and how the turns go. All four combinations are allowed.

### 2.1 Joining

**Hotseat.** One big screen (a TV, a laptop, a projector) shows the playing field. The players scan a QR code on the screen, which opens the controller. The controller does not show the playing field: the eyes are on the shared screen.

- The game is started from the screen. It also starts by itself when the maximum number of players has joined.
- The maximum is set on the screen before the game: 8 by default, at most 10 (see 2.4).
- The room is not in the list of online games: it is joined only from its QR code or with its code.
- A QR code is technically just a link to the room, with its code of six characters. The same code is shown on the screen, so it can also be read aloud and typed on the front page when the QR code does not work: there it has a box for each character, in two halves as it is shown, and a code or a link to the game that is pasted fills them all. It does not change while the room is there. Nobody has to approve a player who joins.
- The QR code is shown in the lobby. During the game the playing field has the whole screen, with no QR code, title or list of players, and nobody new can join. That holds for the whole game, the shop between the rounds included: new players come in only in the lobby, before a game.
- A device is one player. The server knows the device and keeps what the player chose before the game (the name, the tank, the equipment), so a device that scans the code again, or whose connection was lost, returns to the player it is and cannot join under another name.
- A player can be removed from the screen in the lobby.
- The screen is made for displays from Full HD to 8K. The field is drawn with as many pixels as the display has, and the text, the bars and the QR code of the screen grow with the window without a limit, in the same proportion to the field (1.25 % of the width of the window, or 2 % of its height when that is less, at least 14 pixels): the lobby, a round, its result, the shop and the final standings look the same at every size, and the lobby fits in the window without scrolling also in a window that is not in full screen. The screen was measured at 1280×720 to 7680×4320 CSS pixels and at device pixel ratios 1 and 2.
- The big screen can be cast to a TV with Chromecast or Google TV (issue 248), from Chrome on a computer only: the Cast button is in the lobby, in the shop and on the bar of a round. Chrome draws the page itself and sends it to the TV as a video, so the TV needs nothing of ours and nothing has to be registered with Google; Chrome on Android casts only apps registered with Google, never a page, and has no Cast button, and iPhones cannot cast a page at all. The TV takes the room over as its screen with the host key, which it gets over the connection of the cast, not in its address, so neither the server nor the protocol changed. On the TV nothing can be pressed: the field fills the screen, with the turn over its top left (the wind is at the top right), and the line around the field is left out when there are no walls, as it looks like a white border of the TV there. The computer is then the remote control of the TV: the lobby with its QR code, Start, removing players, the System Menu and New game are on it, with Stop casting and the volume of the TV in a bar at its top that stays in view in every phase (issue 270), and its sound and look are those of the TV. It does not play. A reload of the computer finds the cast again by the id of the presentation, and when the TV loses the server or the game is gone, the computer says so. The video of the cast is at most about 30 frames a second, which makes a flight less smooth than on the computer; a receiver app of our own on the TV, which would draw the field there, needs a registration with Google ($5) and is not made.
- The other pages (the front page, the setups, an online or single player game with its shop, What's new) grow with the window too, above 2400 pixels: the text is 1/75 of the width or 1/42 of the height, whichever is less, so that they keep the proportion they have at 2400×1350, and it is a whole multiple of 16 pixels, the height of the letters of the font, so that the pixels of the font stay whole. The bar of a round grows from 2880 pixels in the same way, at most to 1/50 of the height. Below 2400 pixels and in a short wide window nothing changes (issue 199).

**Online.** Everyone plays on their own device, which shows both the playing field and the controls. The one who creates the room chooses its visibility:

- Public: the room is in the list of open games, and anyone can join.
- Private: the room is not in the list. It can only be joined with a link that can be copied, or with its code. An address that tries too many wrong codes is refused for a while, so that the room cannot be found by trying.

The creator of the room is the host, who chooses the settings when the room is made (they cannot be changed after that), starts the game and removes players. If the host leaves, the one who has been in the room the longest becomes the host. How online play is built is in [ONLINE.md](ONLINE.md).

**Single player.** One player against computer tanks, in the browser alone (`#/solo`): the page runs the rules of the server (`server/rooms.ts`) with no connection. The kinds of the computer players are those of the original, from Moron to Cyborg (see 3.8 and phase 4 below).

### 2.2 Turns

**Classic.** The Sequential mode of the original. One player at a time aims and fires, the projectile flies to the end, the dirt falls, the tanks fall and the turn passes on. An addition is a turn clock (45 s by default), so that the game cannot get stuck: when the time runs out, the turn is skipped. The time left is shown in the bar and at the top of the weapon list and the inventory, which cover the bar on a phone, and in its last 10 seconds it turns red and the phone vibrates; it never stops while a list is open. The play order is as in the original: Random, Losers-first, Winners-first or Round-robin.

**Live.** The Simultaneous mode of the original, with reload times. Everyone aims and fires at the same time.

- The reload timer is one per tank. Its length comes from the weapon that was fired.
- While reloading, the player can already change the weapon and aim. Only firing is blocked.
- With Changing Wind the wind moves a little whenever the air has cleared after a shot, as in the classic mode.
- The original lets a player fire again only when the previous projectile has exploded. The reload time replaces that rule: a slow projectile does not block the next shot.

In the original the simultaneous mode is a reduced game, because everyone shares one keyboard: no Tank Control Panel, shields only with Auto Defense, batteries used automatically, no guidance, triggers or fuel. Here everyone has a controller of their own, so the live mode has everything the classic mode has.

**Synchronous.** The third mode of the original. Everyone who is left sets a shot and presses the fire button, which makes the player ready: the tank gets a tick above it, and the bar tells how many are waited for. When all are ready the shots go off at the same time, and when everything has landed those who are left set a shot again, so everyone gets as many shots. The clock of the classic mode is one time for all here: those who are not ready when it ends do not fire in that volley. A player who is ready cannot take it back. The aims of the others are seen while the shots are set, and what is done on one's own turn in the classic mode (accessories, moving, retreating) is done before getting ready. What is our own in it is listed in docs/ORIGINAL.md, "Play options".

### 2.3 The structure of a match

1. The lobby: the players join and choose a name, a colour and a type of tank. The host adjusts the settings.
2. The shop: everyone buys equipment on their own device, if they have money.
3. A round: played until one tank is left (or none).
4. The results of the round: points, money and interest.
5. Steps 2–4 are repeated for the agreed number of rounds (10 by default, 1–1000 in the original), then the final results.
6. In a hotseat game, each phone then has Play again for 30 seconds, which the big screen counts down too (issue 263). The next game starts with those who chose, when the time is out or everyone has chosen: a new game with the same settings, in the same room, so nobody joins again and a cast TV goes on. Those who did not choose are taken from the room, and with fewer than two who chose the room goes back to its lobby. The big screen's New game still takes everyone to the lobby at once. An online game goes back to its lobby by its host, as before. During the same 30 seconds the results show the QR code and the join code, and new players can join the next game from them until it is full (issue 264).

"Choosing the weapons before the game" is the shop before the first round. As in the original, there is one only if the cash at start is not zero.

### 2.4 The number of players

2–10, as in the original. The default maximum of a room is 8.

Nothing technical prevents more. The limits are practical: the width of the field per tank, colours that can be told apart on a TV, and in the classic mode the wait between one's own turns. The maximum is one constant, so that larger games are easy to try.

To be tested: the live mode may need a lower maximum than the classic mode, because many simultaneous explosions on a small field can make the round short and chaotic. Until that is tested, the maximum is 10 in both.

### 2.5 The tutorial

A tutorial for new players (issue 414, `#/tutorial`, offered on the front page): missions that teach the game by playing it, one thing at a time, in the browser alone as single player. A mission is a round of single player with the usual rules, on a field set up for it, against a practice target that does not fire. Its field is always the same: the land, the places of the tanks and the wind are set by the mission (the `scene` option of the rules, which the rooms of the server do not have), and everything else drawn comes from a fixed seed. A practice round is in the live mode, so that the player never waits for a turn of the target. A mission is done only by what happens on the field: a shot counts when it is in the air, and the target is hit when its energy goes down (`client/tutorial/judge.ts`). After a miss the player is told what to change (more or less power, higher over a hill, the wind), never the aim itself; a mission has a number of shots, and when they are used up it can be tried again on the same field. What is done is remembered on the device, and the tutorial can be started over.

Built so far: the first three missions, First shot, Over the hill and Against the wind. Not built yet: buying in the shop with a small budget, a shield or moving with fuel, and a first battle against a computer tank; the list of missions shows them as coming.

## 3. The game

[ORIGINAL.md](ORIGINAL.md) lists what the original has. This chapter says what is taken from it and when.

### 3.1 Terrain

The terrain is a bitmap (each pixel is dirt or air), not a height curve as in tank-duel. The reason: tunnels, Diggers, Sandhogs, dirt that stays in the air and projectiles that tunnel are not possible with a height curve. Inside, it is stored as runs of dirt per column, which makes the falling of the dirt and sending it over the network light.

- A logical playing field of 1280 × 720, scaled to the screen. The host can choose another size (`fieldSize`): small (640 × 360), medium (960 × 540) or huge (1600 × 900). The terrain is made for the size and the tanks are spread over it; the tanks, the explosions and the speeds stay as they are, so a small field is a close fight where everything looks twice as large, and a huge one a long-range one where everything looks smaller.
- Generated from a seed, with the Bumpiness, Slope and Flatten Peaks of the original as parameters, which are settings of a game; with Random Land they are drawn for each round (`generateTerrain` and `drawLand` in `shared/sim/terrain.ts`, docs/ORIGINAL.md, "The land"). A scanned mountain takes the place of this land in a part of the rounds (`generateMountain`).
- An explosion carves a circle, the dirt weapons add dirt, and loose dirt falls column by column.
- A tank falls if the dirt under it goes, and takes damage from the fall.

### 3.2 Physics

Gravity, wind (a maximum and "changing wind" as settings), air viscosity and the effect of the walls (None, Concrete, Padded, Rubber, Spring, Wraparound, Random, Erratic) follow the Physics and Landscape menus of the original. All of them are in the game.

### 3.3 Tanks

A tank has an energy of 0–100. As in the original, the maximum firing power is ten times the energy, so a damaged tank shoots shorter. The player chooses the type of the tank, which is its looks and its width. Each type is drawn in the colour of its player, lit from above, with its tracks or wheels, plates and hatches. A tank moves along the ground with fuel, as in the original (ORIGINAL.md, "Moving with fuel"): in the classic mode on its own turn before the shot, in the live mode at any time but no faster than 20 pixels of the original a second. The Bunker is a fixed emplacement, which cannot buy or use fuel. **Done.**

### 3.4 Weapons and reload times

The prices, the bundle sizes and the blast radii are those of the original (checked on the buying screen of the game). The reload times of the live mode are our own starting values, to be tuned by playing. All the weapons and accessories of the original are in the game; their data is in `shared/weapons.ts` and `shared/accessories.ts`, and the table below has the weapons of the first phase as an example. The principle: the reload time grows with the destructive power, so that the rate of fire of the Baby Missile really competes with the big weapons.

| Weapon                                  | Price / bundle | Radius | Reload (live) |
| --------------------------------------- | -------------- | ------ | ------------- |
| Baby Missile                            | unlimited      | 10     | 3 s           |
| Missile                                 | $1,875 / 5     | 20     | 5 s           |
| Baby Nuke                               | $10,000 / 3    | 40     | 12 s          |
| Nuke                                    | $12,000 / 1    | 75     | 20 s          |
| MIRV (5 warheads, splits at the apogee) | $10,000 / 3    | 20     | 15 s          |
| Baby Roller                             | $5,000 / 10    | 10     | 5 s           |
| Roller                                  | $6,000 / 5     | 20     | 7 s           |
| Heavy Roller                            | $6,750 / 2     | 45     | 14 s          |
| Dirt Clod                               | $5,000 / 10    | 20     | 4 s           |
| Dirt Ball                               | $5,000 / 5     | 35     | 6 s           |
| Ton of Dirt                             | $6,750 / 2     | 70     | 12 s          |
| Riot Bomb                               | $5,000 / 5     | 30     | 5 s           |
| Heavy Riot Bomb                         | $4,750 / 2     | 45     | 8 s           |
| Tracer                                  | $10 / 20       | 0      | 1 s           |

**The rest of the weapons** (phase 4, done): Leap Frog, Funky Bomb, Death's Head, Napalm and Hot Napalm, Smoke Tracer, Riot Charge and Riot Blast, the Diggers, the Sandhogs, Liquid Dirt, Dirt Charge, Earth Disrupter, Plasma Blast, Laser.

**Accessories** (phase 4, done): Parachute, Battery, Mag Deflector, Shield, Force Shield, Heavy Shield, Super Mag, Auto Defense, Fuel Tank, Contact Trigger and the guidance systems Heat, Ballistic, Horizontal, Vertical and Lazy Boy. The target of a guidance system is chosen on the controller by tapping the name of an opponent, or, where the player has the field on the page, by clicking or tapping any point of the field.

### 3.5 Economy and scoring

The economy of the original is taken as it is, with all of its settings for the host (the Economics menu, see ORIGINAL.md):

| Setting       | Range                            | Default of the original |
| ------------- | -------------------------------- | ----------------------- |
| Cash at Start | $0 – $1,000,000, steps of $5,000 | $0                      |
| Interest Rate | 0 – 30 %                         | 5 %                     |
| Scoring Mode  | Basic, Standard, Greedy          | Standard                |
| Free Market   | on / off                         | off                     |
| Arms Level    | 0 – 4                            | 4                       |

- Unspent money earns interest between the rounds.
- Items can be sold back, usually at a loss. The offer depends on the quantity.
- At most 99 of an item. A bundle that does not fit is sold partly, with a markup of about 20 %.
- With Free Market on, the prices follow the demand: what is bought a lot gets more expensive, what nobody buys gets cheaper. The market lives for one game, from its start to its end: the next game of the same room starts at the list prices, and nothing is kept as the `scorch.mkt` file of the original keeps it. Done (`shared/market.ts`): the prices move once between two rounds by what was bought and sold in the shop before, between a half and twice the list price, and the shop shows the prices of the day, whether each is above or below its list price, and what an item sells for. How fast and how far the prices move is our own (ORIGINAL.md, "Buying and selling").
- The price of some items is not fixed. Auto Defense is listed at $1,500 in the manual, but the game asked $12,161 with ten rounds left and an interest of 5 %: the price depends on the rounds left and on the interest rate.

All of these settings are in the game.

The manual tells the principles of the scoring but no numbers, and nothing about how selling prices, the free market or the price of Auto Defense are calculated. The scoring has been measured from the original since (ORIGINAL.md, "Scoring"). What has not been measured has values of our own until it is: how interest is paid, the selling price and the Free Market (ORIGINAL.md, "To be measured").

### 3.6 Speech bubbles

A dead player can write short texts, which are shown as a speech bubble above the wreck of the tank, both on the big screen and to the online players. This gives the dead something to do until the round ends, and it is the place of the Talking Tanks of the original (the comments of the tanks when they fire and die), with texts of our own and of the players. With the setting Talking Tanks on, the tanks also say ready-made lines of our own by themselves, when they fire and when they are destroyed, as often as Talk Probability says; what a player writes always goes first.

It is free text in front of other people, so in public online games it is limited (see 4.8).

### 3.7 Sounds

The original makes its sounds with the PC speaker: beeps, and optionally a tone in flight whose pitch follows the height or the speed of the projectile (the Flight Sounds setting). Here the sounds are made properly, with the Web Audio API:

- A launch sound when a weapon is fired and an explosion when it hits, both of which vary by weapon: a Baby Missile is a pop, a Nuke is not.
- Sounds for the other events of a round: a tank falling, a shield hit, dirt landing, a death.
- A radio that is heard for a moment with each speech bubble, the same for Talking Tanks and the chat (issue 316).
- The flight tone of the original, as a setting.

The sounds are played on the device that shows the playing field (the TV in a hotseat game), from the events the server sends (see PROTOCOL.md). A browser lets a page make sound only after the user has touched it, so the sound is unlocked by the click that creates or starts the game. Hearing the sounds from where they happen on the field, in stereo, is #411.

**Done so far.** The music (`client/assets/music`): the title music on the pages before a game and in the lobby, the game pieces one after another during a round, the market music in the shop, and at the end of a game the victory music on the big screen of a hotseat game, and the victory or the defeat music for each player of an online game by whether it won. A piece that changes fades out to silence before the next one fades in. The music is off until it is turned on, and the effects are on; each has a switch on every page and over the playing field, and the choices are remembered on the device (`client/sound/sound.ts`, `client/components/SoundControls.tsx`). The phones of a hotseat game are silent. The effects are made in the browser (`client/sound/effects.ts`): a sound for a shot, one for an explosion, deeper and longer the larger it is, and a click for what lands or goes off without exploding. An explosion, a nuclear weapon, a shot and a heavy missile are built from parts that can be used for more sounds: a crack (a burst of bright noise), a body (noise in a band), a rumble (noise through a filter that closes), a tone and a tail (two echoes that feed back, cut off where the sound ends so that it never rings on, and let go when it has stopped). They are as loud as the sounds they replaced, and all the effects go through one limiter, so that many at once are pressed together and do not clip.

The nuclear weapons, the Plasma Blast, the Laser and burning Napalm have sounds of their own, made the same way. A Nuke and a Baby Nuke growl low for as long as their explosion is shown, after the PC speaker of the original, and a Funky Bomb sounds as measured from the original (ORIGINAL.md, "Sounds"): each of its balls is a run of pitches with no order while it grows, each bomb that it throws chirps for the moment it is in the air, the longer the higher it is thrown, and its last ball roars as a Baby Nuke does; under the jumping tones of a ball is a soft thump and a puff of air of our own. These belong to the effects and not to the flight tone, as in the original. Burning Napalm catches with a crack and roars low under a high sizzle that flickers, quicker for Hot Napalm, with embers popping on top and a short tail. A roller that rolls and a digger or a sandhog whose heads dig are heard for as long as they are on the ground (`working` in `client/sound/events.ts`): a heavy, chugging roll, and a scraping rasp that bites on and off, deeper for the heavier weapons. Each is one sound that goes on however many roll or dig, not a sound for each; it dies away by itself a moment after it was last told, and stops at once when the round is over, the field is left or the effects are turned off. A dig is heard for half a second at least, as the heads of a digger are done in a tenth of one. The sandhogs dig with the sound of the diggers: they dig tunnels too, and their charges are heard as explosions. A game that ends in a draw has music of its own (`draw.mp3`). The music of the end of a game is played once, and then the title music fades in, so that the end screen is not silent; a fade goes by the clock, so it takes as long in a tab in the background, where the browser steps it less often. A round under a storm sky plays the thunder pieces (`thunder01.mp3`, `thunder02.mp3`) in place of the game pieces.

A weapon is fired with the sound of its sort, not one for each weapon (`launchSound` in `client/sound/events.ts`, from the kind of the weapon and, of a missile, the size of its explosion): a pop for a Baby Missile, a thump for a Missile, a deep boom for the nuclear weapons, a thump with a chirp for what splits, leaps or throws bombs (MIRV, Death's Head, Leap Frog, Funky Bomb), a hollow knock for the rollers, a dull thud for what digs, fills or moves dirt, a whoosh for Napalm and a blip for the tracers. The Laser, the Plasma Blast and the charges are not thrown: they have the sound of what they do.

The other events of a round are heard too. The server does not tell them as events, so they are told from what it does tell (`tankSounds`, `absorbed` and `settleDirt` in `client/sound/events.ts`): a tank that is lower than it was falls, with a whistle for as long as it is shown falling and a thud when it lands; one that lost its last energy is destroyed, with a crunch and steel that creaks until its explosion, and as it is seen to blow up its steel is torn, crushed, burst or splintered and its plates and its turret clatter down, each when it is seen to land (`client/sound/wreck.ts`, told by `followDead` in `client/components/wrecks.ts`); a shield that an explosion or a shot hits zaps, and one that is gone sputters out as a short circuit; one that is put up swells up around the tank; a tank with more energy than it had used a battery, which is a ratchet and a clank; a tank at another place drove there, with the engine of its type (`client/sound/engine.ts`) for as long as it goes on; a tank that an explosion hits clangs on top of it, louder and longer the more energy it takes; a Force Shield that throws a projectile back and a Mag Deflector that pushes one away have sounds of their own; dirt that lands, of a dirt weapon or left in the air by an explosion, is a soft thud; and lightning is a crack and thunder, with a short crackle after it when it strikes a tank. The server takes the energy only when an explosion has faded, so what an explosion hits is reckoned when it goes off, as the server does (`blastHits`), to be heard together with it. What happens to many at once is heard once. All of it is synthesised: there are no sound files but the music.

The flight tone of the original (its Flight Sounds) is a setting of the device, off until it is turned on and remembered as the music and the effects are. It is Flight sounds, a third switch beside those of the music and the effects at the top of the page and in the bar of a round, and in the System menu, which has the switches of the music and the effects too, as the Sound menu of the original has Sound and Flight Sounds. It is one of the effects, so it is silent when they are off. The switch steps through its three ways, as Flight Sounds of the original has Off, Pos and Vel: off, by the height and by the speed. A saved choice from before, when it was only on or off, is read as by the height. It is one tone for as long as something flies, measured from the original (docs/ORIGINAL.md, "Sounds"). By the height its pitch follows how high the highest projectile is above where the shot left: 1,010 Hz as it leaves and 7.94 Hz more for each pixel of the original above that, as much less below (`flightPitch`). By the speed it follows how fast the fastest projectile moves: 1,010 Hz standing still and 74 Hz more for each pixel of the original a step (`speedPitch`).

The volume (issue 270) lifts or lowers the music and the effects together, so that they keep their balance: Quiet (−6 dB), Desktop (the loudness the game always had), TV (+10 dB) and Loud (+15 dB). It is in the System menu, under the sound switches, and is remembered on the device. A computer that casts keeps a second volume for the TV, TV at first, which the bar at the top of its remote control and its System menu set and which is sent to the TV with the other sound settings over the cast connection; the computer's own volume is not touched. The music and the effects go through one master bus (`client/sound/mixer.ts`): the music's audio elements are taken into the effects' AudioContext, each with a gain of its own for its fades, then the volume, then a limiter (a compressor at −2 dBFS, ratio 20, with its makeup gain taken off again), so that a boosted volume does not clip. Measured with OfflineAudioContext (PR 279): the music plays at about −25 … −28 LUFS on a desktop and an ordinary explosion much lower, against −23 LUFS of TV programmes and −14 … −16 LUFS of the apps; at TV an explosion is 10 dB louder, and a nuke, which on a desktop peaks at −6 dBFS, is held at about −1 dBFS.

**Not heard, as the client cannot tell them from what the server sends:** a player who takes down a shield (it looks the same as a shield that stopped a projectile some time ago). A parachute that opens has no sound of its own: the fall under it is heard for twice as long, as it is shown. That a plain Shield stopped a projectile is a guess from where the projectile was going when it vanished, since the server tells the weakened shield only with the next change to the field.

**Not done:** listening and tuning: nobody has yet decided by ear how loud each of them should be.

### 3.8 What is left out

Computer players in the hotseat and online games (the single player game, `#/solo`, has them: it runs the rules of the server in the browser, with no connection), everything about registering, the hardware settings and saving a game to a file. Joining a game in progress to watch it, a spectator mode, is not built (#419). A game is not kept over a deploy of the server (#261, see 4.9).

## 4. Architecture

### 4.1 Overview

An authoritative Node server owns the state of each room and runs the simulation. The browsers are thin: they send inputs and draw what the server tells. The same server and the same simulation serve both hotseat and online; the difference is only which views the clients open and how a room is joined.

```
            ┌────────────────── Node server ─────────────────┐
            │  Rooms · join tokens                            │
            │  Room = state machine + simulation (shared/sim) │
            └───────▲───────────────▲───────────────▲─────────┘
                    │ WebSocket     │               │
        ┌───────────┴───┐   ┌───────┴──────┐  ┌─────┴──────────┐
        │ Screen (TV)   │   │ Controller   │  │ Online player  │
        │ field + QR    │   │ (phone)      │  │ field+controls │
        └───────────────┘   └──────────────┘  └────────────────┘
```

### 4.2 Technology

The skeleton follows the structure and the tools of sirad-web-app, so that both projects work the same way:

- One npm package, TypeScript everywhere, Node 22.
- The server: Express and `ws`, a WebSocket API at `/ws`, a health check at `/health`, the allowed origins in `ALLOWED_ORIGINS`. It is run with `ts-node`, without a separate build.
- The browser: Vite + React for the user interfaces (lobby, shop, controller), Canvas 2D for drawing the playing field. WebGL is not needed for these graphics.
- The connection: the `ApiConnection` of sirad-web-app as it is (reconnects with a growing delay, ping/pong).
- The messages are described in one place (`shared/protocol.ts`, explained in [PROTOCOL.md](PROTOCOL.md)), and the server checks every message it receives with a type guard, because in online play no input can be trusted.
- The tests are run with Vitest; the browser and the server are tested together against the real server (`test/backend.ts`), not a mock.
- ESLint, Prettier and husky with the settings of sirad-web-app.

### 4.3 The structure of the repository

```
client/    the frontend: the views, the controller, drawing the playing field
server/    the rooms, joining, the WebSocket API, running the simulation
shared/    what both use: the protocol, the data of the weapons, the simulation
test/      helpers of the tests
docs/      this plan, the protocol, the notes about the original, the logo and the screenshots
tools/     scripts that are not part of the game (measuring the original, the pictures, the screenshots)
```

The difference to sirad-web-app is the `shared` folder. The simulation (`shared/sim`) is plain TypeScript with no dependencies on Node or the browser, so it can be tested alone and run as the same code on the server and in the browser.

The frontend is a static site in GitHub Pages, which cannot serve the same page for every path. That is why the view is in the hash of the address: `#/screen/<room>` (the big screen), `#/join/<token>` (where the QR code leads), `#/controller/<room>` (a phone), `#/play/<room>` (an online player) and `#/solo` (single player). All the views are listed in README.md, "Structure".

### 4.4 Simulation and synchronisation

- A fixed step of 60 Hz and a seeded random number generator of our own, no calls to `Math.random`.
- The terrain is sent at the start of a round, and to a device that returns, as runs of dirt for each column (`field`). After that only the operations on it are sent (`terrain`: carve a circle, add dirt, let the columns fall, pour, burn), and the client repeats them with the same `sim` code. The operations are integer rasterisation, so the result is the same on every device.
- The projectiles are sent as snapshots 20 times a second (`shots`, every 50 ms), and the client draws them between the snapshots; the tanks come with the changes of the terrain.
- A checksum of the terrain, with which a client whose terrain differs would ask for the whole field again, is not built: so far the terrains have not been seen to differ.

Latency matters little: the input of a player is turning the turret, setting the power and firing, and none of these needs prediction on the client. The movement of one's own turret is shown at once, everything else comes from the server.

### 4.5 The state machine of a room

`lobby → shop → round → results → (shop … ) → end → (hotseat: play again → shop …, or lobby)`

In the protocol the phases of a room are `lobby`, `shop`, `playing` (the rounds and their results) and `finished`.

Inside a round in the classic mode: `aiming → flight → settling → next turn`. In the live mode a round is one continuous state, where each player has a reload timer.

### 4.6 Identifying a player and losing the connection

No user accounts. When joining, the browser gets a player token for the room, which is stored on the device. If the phone locks or the network drops, the same token returns the player to the same tank.

- Classic: the turn of an absent player is skipped when the turn clock runs out.
- Live: the tank stays on the field where it is.
- Hotseat: the game goes on while the screen is away, and the screen gets the field as it is when it returns. A room whose screen has been away for five minutes is removed.
- An online room with no connected player is removed after five minutes.

### 4.7 The controller (a phone)

Designed for portrait and one thumb:

- Angle: a large arc that is dragged; fine adjustment of ±1° with buttons.
- Power: a slider and fine adjustment.
- Weapon: a list with the number left and, in the live mode, the reload time.
- A fire button, which in the live mode shows how the reload proceeds. The other controls work during the reload.
- With fuel: two buttons that move the tank to the left and to the right while they are held, with the fuel left between them.
- One's own energy, money and the wind are visible; in the classic mode a clear "your turn" state and a vibration.
- Held sideways, the dial with the angle and the power is at the left and the turn, the weapon and FIRE at the right, so that a shot needs no scrolling.

A phone that shows the field too (an online game or single player) has the controls as a panel of rows (`client/index.css`, "Phones"): the name and the turn (held upright each has a row of its own, so that neither is cut), the power and the angle with their buttons at the edges of the panel, the weapon, FIRE, and after them what is needed less often. Held upright, the field is at the top and the panel under it over the whole width; held sideways, the field is at the left and the panel beside it. There the panel has two pages, so that nothing needs a scroll: Aim has the power, the angle, the weapon and FIRE, and More has the fuel, the guidance, the Inventory with the Contact Trigger in it, and the small buttons, with Say among them. The field and the panel are in the middle of the screen when there is room to spare, the greatest power is written after the power, and the list of the weapons has the whole screen. What scrolls in a dialog goes under its Close, which stays in sight. The turn with its clock is on both, a dot on More tells that something is armed for the next shot, and the panel turns back to Aim when the turn of the player is over. For a second after that the steps of the aim take no press: they come to the place of the arrows of the fuel, and one who was still driving would change the power unnoticed (#361). The buttons that are held or pressed often are at least 44 pixels. Held sideways, Aim and More are too, and the rows of More share the height that is left, up to the same; only the lowest windows, as with a home bar under them, have them lower, so that nothing scrolls (#360). Held upright, a low phone (up to 880 pixels high) has the same two pages for a player who owns something for the round, so that FIRE and the turn with its clock never scroll out of sight (#345, #350); a higher one, and a player who owns nothing, has everything on one page. The name in the bar is in the colour of the other text, with a square of the colour of the tank before it as in the lists: the original writes the name in the colour itself, which cannot be read on the bar in many of the ten colours (#344). The result of a round has all its rows in view: they share the height of the window, and held upright the plate goes on over the controls (#341). The settings of a new game held sideways are beside the tanks and the button that starts it, and scroll inside themselves. The shop of a phone held sideways has the money, the pages and Ready as a column at the left and the list over the whole height beside them, and the end of a game has how it went at the left and the players beside it.

The phone of a hotseat game, which does not show the field, has all of its controls on one page that scrolls. The key that ends the turn (FIRE, or Done in the Auto Defense turn) stays at the lower edge of the screen while the rest scrolls behind it, so the other keys can be at least 44 pixels high on a small phone too; only on a phone held sideways that is 345 pixels high or less are those beside the dial and over FIRE lower. After the Auto Defense turn the page is back at its top, where the turn and its clock are.

The other keys of a phone answer a tap in 44 pixels of height as well, where the page has the room (`client/index.css`, "Keys for a thumb"): some are as high as that, and others look lower and answer in an area around them. The lower ones are the tabs of the settings where they are on two rows held sideways, and some of the keys of a round and of the shop, where higher ones would make the panel scroll.

- When dead: a text field for the speech bubbles.
- Not built: the controller showing the damage of one's own tank (the picture of the tank with holes, scratches and wreckage as the energy goes down, and a DANGER light on the gauges when the damage is critical). The tanks on the field do show their damage (4.7, "The tanks").
- The screen is kept awake (Screen Wake Lock, `client/hooks/useWakeLock.ts`), because the player looks at the TV for long stretches (#421). The controller asks for the lock from the lobby to the end of the game, asks again when the page is visible again (the browser drops the lock when the page is hidden), and releases it on the result of the game and when the page is left. The page of an online game and of single player do the same, as their player too waits on the shots of the others without touching the phone. Where the API is missing or the lock is refused (an old browser, a page that is not HTTPS, low battery), the phone dims as before and nothing is told.

In the online view and in single player the same controls are below the playing field, and on a desktop the keys work as well, as in the original (ORIGINAL.md, "Keys in a round"): the arrows aim, Shift finely, the space bar or Enter fires, Tab changes the weapon, B uses a battery, I opens the inventory, and F makes the arrows move the tank until F or Escape. A and D move the tank at any time.

**The look of the original** (phase 5, done in our own form). The menus and the controls look like those of the original game, made in the style of our own time. What the look of the original is, from its screens (ORIGINAL.md):

- Light grey panels with bevelled edges, as if raised from the screen: the status bar, the dialogs (Rankings, Inventory) and the buttons are all of this kind. A pressed or chosen button looks sunk.
- A small bitmap font, in black on the grey, with the key of a button picked out in another colour.
- The status bar of a round: two rows of small text and icons on a grey bar above the field. The bar of the online view already has its content and place.
- The shop: a list of rows, each with how many the player has, a small icon of the weapon, its name and its price for a bundle.
- Plain, strong colours on the field itself, and the tanks in the colours of the players.

Two things belong to this:

- **The weapon menu** is done: the weapon is chosen from a list of our own in the same style (`client/components/WeaponControl.tsx`), with the icon of the weapon, its name and how many are left, as in the status bar and the shop of the original. Only the weapons the player has are in it. It is a group of radio buttons under a button: it opens under the bar on a desktop and as a sheet at the bottom of a phone, and the Tab key still picks the next weapon.
- **The shop** is done in the style of the original (`client/components/Shop.tsx`): Weapons and Miscellaneous are two pages, as there, on tabs (there the Tab key changes the page), with rows that are sunken boxes with how many the player has, the icon, the name and the price of a bundle. The columns go by the room the list has, so that no name is cut: one on a phone, two on a desktop and three where the list has 75rem (a window of about 2000 pixels). In a list narrower than 20rem (a small phone) the price is under the name. Each row has its Sell and Buy buttons, which the original has not. The bottom row stays in place under the list, with Ready.
- **The icons** are those of the original, read pixel by pixel from its shop (`client/icons.ts`; docs/ORIGINAL.md, "The shop and its icons"), and the game shows them drawn without the pixels, so that they are sharp at any size: as shapes in the same cell and colours, drawn over the pixels so that as large as in the original they look the same (`client/fineIcons.ts`, issue 145). Where the pixels are dithered the drawing keeps the idea in finer form: the rollers are speckled spirals, the riot weapons and Dirt Charge are rough grit, and the Parachute has the shape of the parachute on the field. A page that is not linked from anywhere (`#/symbols`) shows each drawing beside its pixels.
- **The front page** is done in its first form: the name of the game over a picture and the two ways to play; the online games have a lobby of their own (`#/online`) and a page for setting up a new game (`#/online/new`). The lobby and the other pages still get the look of the original. The picture lives (issue 219): it is drawn on a canvas, and over it its own fire flickers and throws embers, the air over the largest fires shimmers, pieces of its own smoke drift, the two tanks fire in turns, their shells fly an arc and explode on the far hills in the colours of the explosions of the game, about a third of them napalm that burns with the flames of the picture, and about once in 70 seconds a nuke flashes behind the hills. The places are marked in the pixels of the picture (`client/front/scene.ts`) and follow its crop, and in a narrow window the shells land where the picture is in sight. It is a function of the time alone, so it never loops, and is drawn at 30 pictures a second on a canvas no larger than the picture. The still picture is shown at once and the motion starts when its code has loaded; it stays still when less motion is asked for, when data is to be saved, and on a device that does not keep up 20 pictures a second in its first three seconds, and nothing is drawn while the tab is hidden. Effects on a canvas were chosen over the picture in layers that sway and over a video that loops, which were tried on a page of their own (PR 224).
- **The look of the original** is in place in its first form: the text of the pages is in Oxanium, a font of our own time (issue 218; ORIGINAL.md, "The text font"), what is written on the playing field also in Oxanium (0.82.0), with the IBM VGA 8x16 font of the original behind it for the arrows, the name of the game is its logo (#217, `client/components/LogoArt.tsx`): the letters of Black Ops One as forged steel, bevelled and battle-scarred above and glowing and dripping below, drawn as SVG in the page so it is sharp at every size; and the plates, the bars and the keys have the grey face of the original made in our own time (issue 220, the end of `client/index.css`): black text, a light and a dark edge, sunken boxes for the rows and the values, soft corners and shadows, the fire of the logo for what starts things, and the arrow of the original at what is chosen, so that a choice is not told by colour alone. It has a day look and a night look: the day is the grey face a little lighter, with white boxes; the night is the same shapes on the dark plate of the logo, with the green of the original for the values, and the black icons of the weapons on small grey chips. It follows the light or dark mode of the device, and a switch beside the switches of the sound (in a round, in the System menu) chooses the day or the night by hand, remembered on the device (`client/theme.ts`). A few plates have a torn corner with a cut wire that sparks about once a minute (`client/components/TornCorner.tsx`), a warning has the stripes of a hazard, and the turn of the player and Ready in the shop have a ring that breathes; there is no spark and no breathing when less motion is asked for. The look was chosen on a trial page of its own (PR 223), which is gone now that it is in the game. The menus (issue 288) have a solid arrow of the colour of their text with room from the edge, also on the weapon button; where the browser has customizable select (`appearance: base-select`, Chrome and Edge), their list is the list of the weapons in the look and drops down below the menu, shortened to the room there, and opens above only where a few rows do not fit below. Elsewhere the menu keeps the list of the browser, which on a phone is its picker. Each menu carries the words of its choices (`client/components/menuLabels.ts`), so that a styled one is as wide as its widest choice and what is beside it does not move. The shop has its items in columns on a wide screen, and its money and its Ready button stay in sight.
- **Themes.** The sky and the colour of the land are drawn by chance for each round (`shared/sim/weather.ts`), in the colours measured from the original (ORIGINAL.md, "The playing screen"): the Plain, Shaded, Stars, Stormy, Sunset and Cavern skies, whose bands SCORCH smooths into gradients through the measured colours (issue 234), and dirt of one of the six flat colours, which SCORCH draws a step more photorealistic in the original's own colours (issue 275): a colour that wanders a little, grains and small stones, grass in tufts in the dark green and moss in the green, inside a sharp, softened surface, drawn at the pixels of the screen as the skies and the tanks are, and lit a little by the sky: warm at sunset, dim and blue at night (issue 302, `client/components/groundPicture.ts` and `skyLight.ts`). Outside the Cavern the pale dirt is limestone in beds and blocks, the brown is earth full of stones and the salmon is sand with the ripples of the wind (issue 305, `client/components/materialDirt.ts`), each still of its measured colour as a whole, painted over the whole field as fine as the screen and sharpened by workers beside the page (`materialPicture.ts`). Burnt dirt is charred in patches. Now and then a round has a scanned mountain in place of the random land, as often as the Percent Scanned Mountains of the game says: a craggy mountain whose dirt is a picture of rock, ice or snow, fixed to the field, in smooth tones like a photograph (the pictures of the original are under copyright, so ours are drawn). Under the Cavern a ceiling of dirt hangs over the field, and the cave between it and the ground is dark in the hue of the dirt. In the storm sky lightning strikes now and then: it takes a little energy from a tank it hits, but never the last of it, and the edges of that tank glow and crackle for a second (issue 377, `client/components/electric.ts`). The weather of the storm is our own (issue 243, `client/components/storm.ts` and `stormCloud.ts`): a generated cloud of billows lit from below that drifts slowly with the wind (issue 272), flashes inside it now and then, rain in showers that slants with the wind and is light, medium or heavy by chance (issue 273), blue specks where the drops land on the top of the dirt, more in heavier rain, that fade slowly and follow the dirt as it changes (issue 274, `client/components/wetGround.ts`), and a forked bolt with a glow that flickers and lights the sky by the amounts measured from the original; calmer with less motion. It is only drawn, the same on every screen, and where, when and how hard lightning strikes is as before. The bodies of the sky are our own too (`client/components/skyBodies.ts`): the sun of a Sunset looks real (issue 276), the stars of the Stars sky are small soft points in faint colours that do not grow with the screen, as dense as in the original (issue 292, `client/components/stars.ts`), some Stars rounds have a moon drawn from nothing in a phase by chance for each round (issues 277 and 391), shooting stars cross the Stars sky now and then, sometimes several together, and some Stars rounds have an aurora that waves and pulses slowly, a green arc or green curtains with pink (issue 281, `client/components/aurora.ts`). The sky can also be chosen for a game (Sky).
- **The wind in the sky** (issues 278 and 282, ORIGINAL.md, "The wind in the sky"): every explosion of fire leaves smoke that the wind blows away, and under the Plain, Shaded and Sunset skies soft fair weather clouds drift with the wind behind the land, one of three kinds in each round, from its seed (`client/components/skyWind.ts`, `smoke.ts`, `thinClouds.ts`). Only the look, the same on every screen.
- **Snow** (issue 387, ORIGINAL.md, "The playing screen"; `client/components/snowfall.ts`): on the mountains of snow and ice it snows now and then in one round of three. Grey clouds drift in with the wind, fine snow falls from them, light, medium or heavy by chance and a snowstorm in a hard wind, and craters and burnt-out wrecks slowly turn white. It is our own and only drawn, the same on every screen.
- **The size of the explosions** is a setting, as the Scale of the original: Normal, Medium or Large, which make every explosion twice or three times as large, as measured (ORIGINAL.md, "The sizes of the explosions").
- **Death explosions.** A destroyed tank explodes about 1.2 seconds later, in one of the ways measured from the original, by chance as often as each was seen (ORIGINAL.md, "Death explosions"): as a Baby Nuke or a Nuke, a Funky Bomb whose bombs fly out of the tank, Napalm, a beam of light that burns a shaft down through the dirt (a tube of plasma with two strands that wind around it and red sparks at its sides, issue 376, `client/components/plasmaBeam.ts`), a burst of sparks, a ball of dirt, a Missile, or not at all. What it does to other tanks is done in the name of the one who destroyed the tank, and a tank it destroys explodes in turn. The round is over only when the explosions are. The tank breaks up in its explosion, with plates or its turret flying off, and leaves a wreck of its own type that burns for 11 seconds and smokes for 22 (issue 299, `client/components/wrecks.ts`, our own; ORIGINAL.md, "No wreck"): one of three ways to blow up and one of three wrecks, from the seed of the round, the same on every screen. It is only the look: a projectile flies through a wreck.
- **The weapons in flight** are drawn as what they are, with code only, in place of the same white dot for all (issue 374; docs/ORIGINAL.md, "Weapons", Bomb Icon). The shapes are lists of parts in `client/projectileShapes.ts`, and `client/components/projectiles.ts` paints each once for a size and a direction, keeps it, and places it. The server tells only where a projectile is: which way it points, and which are the warheads of a MIRV, the client works out from the places. Everybody now sees which weapon is coming, which only the one who fired knew before; a game with the Bomb Icon Small or Invisible hides it.
- **The tanks** are drawn after the seven icons of the original (issue 229): each type in the outline of the icon it is most like, made smooth, facing the way its barrel points, in the box where it is hit (see "Tank icons" in ORIGINAL.md). Inside it is a machine of plates, rivets, wheels and tracks in worn paint, lit from above, with every part in the hue of its player (issue 303, `client/tankPaint.ts`). A tank is painted once for each type, way it faces, colour and size, at most one new one in a frame, and then only copied. A tank that is hurt shows it (issue 289, `client/components/damage.ts`, our own): it gets scorched dents, one more for each eighth of its energy lost and the same on every screen, and a thin wisp of smoke that leans with the wind rises from its back when its energy bar turns yellow, a little more when it turns red. The smoke is faint and under the tanks, so that it hides nothing and does not get in the way of aiming.
- **The playing screen** is as in the original, except that the names and the energy bars stay over the tanks: the wind in the top right corner of the field, and the bar of the online view and of single player with the grey face and black text of the status bar of the original. A round fills the window: leaving, the whole screen and the sound are small pictures at the end of that bar, and only the chat of an online game stays under the field. On a phone what is written on the field has a least size, and the names and the speech bubbles make room for each other (issue 338; ORIGINAL.md, "The text font"). Safari on an iPhone cannot show a page on the whole screen; there the game has it when it is added to the home screen.
- **Full screen for the whole game** (#175). The switch of the whole screen is at the top of every page beside the sound, and in the bar of a round; both are the same switch, which puts the root of the page into full screen (`client/fullScreen.ts`), so the game stays on the whole screen from the front page to the lobby, the shop and the field and back: the views are in the hash, and a change of the hash does not load the page again. A browser goes into full screen only from a click or a key, so the choice is remembered on the device, and while it is on, the first click or key on a page that is not on the whole screen (after a reload, or a phone put away) asks for it again. Leaving with Esc or the back gesture of a phone forgets the choice, as the switch does. A web app manifest (`client/public/manifest.webmanifest`, `display: fullscreen`) makes the game added to the home screen of a phone open on the whole screen, an iPhone too, which has no Fullscreen API in Safari; opened so, the switch is not shown. The pages fit the window, in full screen or not: the app is as high as the window, and what does not fit scrolls inside it under the top bar, never the page itself. The pages of settings (single player, a new online or hotseat game) give the settings the height that is left, and on a wide window the name, the tank and the button that starts the game are a column beside them; the lobby of an online game has the players and the invitation side by side there. In a low window (a phone held sideways) the button that starts the game stays at the foot of the window while the rest scrolls, and the phone of a hotseat game hides the top bar in a round.
- **The look of the explosions.** Done, photorealistic (issue 301, `client/components/blasts.ts`, `fire.ts` and `fireFilm.ts`, ORIGINAL.md, "The look of the explosions"): a plain explosion is black smoke with fire between its billows; the balls of a Funky Bomb burn so too, each with smoke, glow and light in one of four hues of our own, further apart than the measured ones so that the bombs are told apart (issue 383); a Baby Nuke, a Nuke and the last ball of a Funky Bomb are a larger and slower ball of fire, with a shock ring and a red light; and the Plasma Blast keeps the original's ball of plasma, red clouds with black veins whose colours run, with shreds at its end. The pictures of the fires are worked out from noise in a worker when the field is shown. The pale blue traces of the bombs of a Funky Bomb stay in the air until the last of their explosions is over, and then its last, large ball goes off where it hit (ORIGINAL.md, "The Funky Bomb"). A Baby Nuke and a Nuke flash as they go off (issue 237, `client/components/nukeFlash.ts`), a flash of our own, as the original has none: the sky lights up from the top down, as lightning lights it, and the ground and the tanks near the blast catch the light, in one pulse of about a third of a second, drawn under the tanks and their names; nukes that go off together are one flash, none comes again for 3 seconds, and it is a fifth as bright when less motion is asked for. Every screen draws it from the explosions it already draws.
- **The settings of a game** are in the groups and the order of the menus of the original, a tab for each (Game, Economics, Physics, Landscape, Play options, Weapons), with the names in a column and the values beside them; on a narrow screen the name is above its value (`client/components/LobbySettings.tsx`, docs/ORIGINAL.md, "Game settings").
- **The end of a game on a phone** (issue 335, `client/index.css`, `.controller--finished`): the keys are side by side in one row of one height where they fit, held sideways under both columns, and otherwise one under another and all as wide. The text of the list follows the number of players and the longest name, so that held sideways all ten are in view from 844x390 up.
- **Graphics quality** (issue 413, `client/quality.ts`), done: a row of the System menu, "Graphics", kept on each device alone (`localStorage`, nothing goes to the server). Ultra draws every pixel of the device, as before; Balanced at most 2 pixels of the canvas to one of the page and at most 8.3 megapixels, so a 4K screen stays sharp; Performance at most 1.5 to one and about Full HD, with half the far snowflakes and smoke puffs. The looks are the same at every quality, only less sharp, and the names, the wind and the bars keep their least size on the page. Auto, the default, starts at Balanced and steps down once to Performance when more than 30 % of the frames take over 25 ms for three windows of 2 seconds in a row; a paused tab does not count, and it does not step back up before the page is loaded again. The TV page of casting has its own. At every quality, when the ground changes only the columns that changed are drawn again in the picture of the background, which was most of the time of a frame on a slow phone. How it was measured, with what targets and results, is in `tools/perf/README.md`.
- **Everything else in the same style:** the front page, the lobby and its settings, the shop, the standings, the bar of the online view and the controller of the phone.

It came late on purpose: the pages changed with every feature, and restyling them all was best done once.

### 4.8 Protecting public online games

Because anyone can join a public game: a limit on the length and the characters of names, a limit on the number of messages per connection, a limit on rooms and connections per IP address, the right of the host to remove a player, and a check of every input on the server (the number of projectiles, the reload time, the turn). These are built; the numbers are in ONLINE.md, "Protections". A word filter for the names and the speech bubbles, and muting a player, are not.

The speech bubbles are the only free text between the players. They are short (at most 60 characters) and rate limited (one in 2 seconds). There is no other chat. A word filter and muting a player are not built; reports and moderation are a question for after 1.0.0 (#417).

### 4.9 Running it

The same model as sirad-web-app:

- The server is a web service in Render.com (`render.yaml`, Frankfurt). It is deployed only from `main` by a GitHub Action, and only when what the server runs (`server`, `shared`, the dependencies) has changed since the commit that is live: not for the version alone, which every pull request raises, since a deploy ends every game in progress. On a deploy the server closes the connections with the code 1012, so that the clients can say the game was lost to an update (docs/PROTOCOL.md, "Connecting").
- The frontend is in GitHub Pages at `https://scorch.mobile`: production from `main`, published from the build by GitHub Actions (#188), and a preview for each pull request at `https://previews.scorch.mobile/pr-XX/`, in a repository of its own (`jussikinnula/scorch-previews`), so that the previews never touch the production site or hold up its deploys. The address of the server is given to the build in `API_URL`.
- The server is at `https://api.scorch.mobile`, a custom domain of the service in Render.
- A link to the game that is shared shows the name of the game, a line about it and a picture of a field with tanks, and the tab of the browser has a tank as its icon (`client/index.html`, `client/public`). Every link shows the same, a room or a join link too: the view is in the hash, which the static site never gets. The picture is always that of production.

Both are behind HTTPS, which the phones require (Wake Lock, vibration). Three things follow from this model:

1. **The rooms are in the memory of the server.** A deploy or a restart of the server ends the games in progress. This is decided (#261): the server is deployed only when what it runs has changed, the clients then say that the server was updated, and the state is not stored.
2. **The server is always on.** Production is on the Starter plan of Render (`render.yaml`), paid for by the ads (see README.md, "Ads"). The free plan sleeps when nobody is connected and waking takes tens of seconds, so the front page still shows "the server is starting", not an error, for a server that has been asleep, e.g. one of a fork on the free plan.
3. **The previews use the production server, and the frontend and the server are deployed separately.** So a frontend and a server of different versions of the protocol do meet. They do not try to talk then: the versions must match (see PROTOCOL.md, "The version of the protocol"), the page tells what is going on, and the version is raised whenever the protocol changes.

In development the phones reach the Vite server of the computer over the local network or with ngrok (README.md, "Trying it with phones").

## 5. Phases

The game was built in these phases. They are history now: the core of the original is done, and what is left of them is told under each ("Not done"). New work is in the issues.

**Phase 0 – Skeleton (done).** The package, the build, lint, the tests, the CI and deploy workflows, `render.yaml`. The server greets a client and answers a ping, the page shows the state of the connection and knows the addresses of the views. The data of the weapons of phase 1 is in `shared/weapons.ts`.
Setting up the Render service, the secrets and the variables in GitHub and Pages is done by hand, as the README tells.

**Phase 1 – Hotseat + Classic (done).** The measurements of the original (ORIGINAL.md), the core of the simulation (terrain, ballistics, wind, the weapons of phase 1, fall damage), rooms, joining with a QR code and a changing token, the lobby, the shop, rounds, points and money, returning after a lost connection.
Done when: four people play a match of ten rounds from a TV with phones, from start to end.
Done so far: rooms, joining with the QR code, the lobby, returning after a lost connection, the playing field, turning the turret, speech bubbles, the ballistics measured from the original, firing one weapon with craters and falling dirt, energy and damage (a direct hit destroys a tank, as measured from the original; how the damage falls with the distance is still to be measured), destroyed tanks, rounds that end when one tank is left, and a game of a set number of rounds with standings by the rounds won. Both ways of taking turns work: the classic mode with a turn clock, which is the default, and the live mode with reloading. All the weapons of this phase can be chosen on the phone and fired: the missiles and the nukes, the MIRV, the Rollers, the dirt weapons, the riot bombs and the tracer, each with its own blast radius and, in the live mode, reload time. The weapons are bought in a shop that opens on the phones before a round, with the money a round pays: the amounts for winning a round and for damaging oneself are measured from the original, those for damaging and destroying others are our own until they are measured. The host sets the cash at the start, the interest that unspent money earns and the arms level. Nobody new joins once the game has started, not in the shop either. Each round has a wind, measured from the original, up to a strongest wind the host sets (100 in a new room, half of the 200 of the original, so that a strong wind is rarer; see ORIGINAL.md, "Wind"). A tank whose ground goes falls and is hurt by the fall. A Tracer leaves a trace of its path, and the host can make every shot leave one (Trace Paths); a projectile outside the field is shown on its edge. On the phone everything needed to aim and fire fits on the screen at once. The host can turn on Changing Wind, which moves the wind a little after every shot, as measured from the original. The host chooses the walls of the field: none, rubber or wraparound. Weapons can be sold back in the shop at a loss. The damage of a weapon falls with the distance from the middle of a tank, and each weapon has a most of its own, so that a Baby Missile takes a few hits to destroy a tank. An idea for later: a mode where the Baby Missiles are not endless, e.g. 99 for a round, as the original gives 99 of them. The fall damage and the scoring were measured from the original since. Not done: the damage by the distance from an explosion and the selling price are still values of our own (ORIGINAL.md, "To be measured").

**Phase 2 – Live (done).** Playing at the same time, reload times, continuous settling of the terrain, changing wind, the reload on the controller, the speech bubbles of the dead.
Done when: the same match of four works in the live mode, the reload times have been tuned after at least one play test, and the maximum number of players of the live mode has been tested. The live mode, its reload times and the speech bubbles of the dead are in the game. Not done: the reload times are still the starting values, and the maximum of the live mode has not been tested apart (2.4).

**Phase 3 – Online (done).** The combined field + controls view, the list of public games, private links, passing on the host, the protections, the limits of the speech bubbles.
Done when: the game works between players in different networks and stands the basic cases of deliberate disruption.
Done so far (phase 3): online rooms on the server (a public or a private room, whose creator is its first player and its host; the link; the list of public games; the host passing on; a game that goes on with those who are left), and the view of an online player with the field and the controls on one page, the layout for phones, the keys of the original on a desktop, and the limits per address. Not done: the word filter and muting (4.8). The design is in ONLINE.md.

**Phase 4 – The whole arsenal (done).** The rest of the weapons, shields, guidance systems, parachutes, batteries, fuel and moving, tunnelling and the Contact Trigger, the rest of the walls, air viscosity, the Basic and Greedy scoring.
Done so far (phase 4): the first accessories. Parachutes, which open by themselves; Batteries; and the Shield and the Heavy Shield, which take the damage of the shots of others. They are bought and sold in the shop with the weapons and used from the phone or the bar of the online view. Then the first of the rest of the weapons: Death's Head, Leap Frog, Funky Bomb, Smoke Tracer, Riot Charge and Riot Blast, and after them the Diggers, the Sandhogs and the Dirt Charge. Then the Suspend Dirt setting, with which the dirt an explosion leaves in the air can stay there and tunnels stay open, and the Earth Disrupter, which brings such dirt down. Then the weapons that flow: Liquid Dirt, and Napalm and Hot Napalm, which leave the dirt they burned on blackened, as in the original. Their flames are our own (issue 244): tongues of flame about as high as the original's over the burning liquid, with sparks, a glow and smoke, that die down at the end. Then the last two weapons, Plasma Blast and Laser, which use batteries: the power of the shot chooses how many. All the weapons of the original are now in the game. The Force Shield, off which the projectiles of others bounce, is in too, drawn in purple; the Shield and the Heavy Shield are drawn white when whole and a darker grey the less of them is left. The shields are drawn as smooth lines, as the tanks are, and not in the pixels of the original. A projectile that hits one of them directly does not explode, and the shield loses a little, as measured from the original. The Mag Deflector and the Super Mag, which push the projectiles above the tank up and onwards, are in as well: all the shields of the original are in the game. A player chooses the type of the tank when joining, from six shapes; computer players can also have the triple turret, which fires three Missiles or Baby Missiles at a time, each from a barrel of its own.

All the walls of the original are in the game: None, Concrete, Padded, Rubber, Spring and Wraparound, and Random and Erratic, which draw them for each round or each shot. The edge of the field is drawn in the colour of the walls in effect, as in the original (docs/ORIGINAL.md, "Walls").

The Sandhogs dig as in the original: several heads that dig straight tunnels in the eight directions, which turn now and then, and set off charges along them (docs/ORIGINAL.md, "Sandhogs").

All the guidance systems of the original are in the game: Heat Guidance, Ballistic Guidance, Horz Guidance, Vert Guidance and the Lazy Boy. The player chooses one for the next shot beside the weapon, and its target by tapping the name of an opponent; the choice goes back to none after the shot (docs/ORIGINAL.md, "Guidance"). In an online game and in single player the target can also be any point of the field, chosen with a click or a tap on it and marked there; the phone of a hotseat game, which does not show the field, chooses tanks only.

The host chooses the scoring of the original: Basic, Standard or Greedy, with the points measured from the original. The standings show the points each player has scored, or with Greedy scoring its net worth, as the rankings of the original do (docs/ORIGINAL.md, "Scoring"). Those who lead have a halo, and after a round the list goes from the old standings to the new ones before the eyes of the players (issue 317, our own).

A player can retreat from a round (`r`, or the System Menu, with a question first), and the System Menu (F1, or its button) has Clear Screen, for the host Mass Kill, and in single player Reassign Players: the player turns the own tank over to a computer of any kind and takes it back, and changes the kind of any computer tank, in the middle of a game (docs/ORIGINAL.md, "Reassign Players"; not in hotseat and online games, where the server has no computer players). The keys `s`, `e`, `t`, `u` and `k` of the original work in the online view (docs/ORIGINAL.md, "Keys in a round").

A shield that is up can be taken down with "Lower shield" beside the accessories, as choosing no shield and engaging it does in the original: a tank can then put up another one.

A roller rolls on the Shield or the Heavy Shield of another tank as on ground, as measured from the original: one that comes down on the shield rolls off it and takes nothing from it, and one that rolls to it along the ground explodes where the ring meets the ground (docs/ORIGINAL.md, "Shields").

The parachutes can be set passive or deployed, and their safety threshold from 1 to 100, beside the accessories; `p` changes the state in the online view. A parachute that opens is seen: the tank comes down under a parachute as large as that of the original, at half the speed of a fall, as measured (docs/ORIGINAL.md, "Parachutes"). The parachute is cloth in the air, which is our own (issue 312, `client/components/parachute.ts`): a round canopy of gores, every other in the colour of the player, with a line from each seam, that opens, sways a little, leans with the wind and is pulled into the tank after the landing. The shop sells the part of a bundle that still fits under 99 for a fifth more per item, and shows the rounds left and the interest earned.

Auto Defense is in the shop at the price of the original, by the rounds left and the interest. Its owners who have a shield have the Auto Defense turn at the start of each round, before the first shot, with a bright prompt to raise their shields now and their inventory opened for them, the shields first in it (the others see whom they wait for): all at the same time, each on its own device, with the field shown, they put up shields (which the others see at once), lower them and set the parachutes, and say Done with the fire button; the turn ends when every owner is done (one who has put up its last shield is), with the computers done at once, or after 20 seconds, and the turns of shooting begin as without it (docs/ORIGINAL.md, "Auto Defense").

Tunneling, as a setting that is on by default: a projectile that lands in the dirt burrows into it about as deep as in the original before it explodes. The Contact Trigger is armed for a shot on the controller or with the minus key, and makes its projectiles explode where they land (docs/ORIGINAL.md, "Tunneling").

More settings of the original, each with its default there: Sky (Random, or one sky for every round, Black among them), Hostile Environment (off: the lightning of a storm takes no energy), Bomb Icon (Invisible, Small or Big: how a projectile is drawn in flight, with Big as what it is, issue 374) and Useless Items (off: the shop hides what the other settings make useless).

Air Viscosity, as a setting from 0 to 20 that is 0 by default: the air slows down everything that flies as much as in the original (docs/ORIGINAL.md, "Air viscosity").

Gravity, as a setting from 0.05 to 10 that is 0.2 by default, as in the original: it pulls what flies, and the computer players and Ballistic Guidance aim with it (docs/ORIGINAL.md, "Gravity"). The fall of the tanks and of the dirt does not follow it.

Borders Extend, as a setting from 0 to 10000 that is 75 by default, as in the original: how far past the sides of the field a projectile is followed before it is lost (docs/ORIGINAL.md, "Borders Extend").

The computer players of the original in single player: Moron, Shooter, Poolshark, Tosser, Chooser, Spoiler, Cyborg and Unknown, chosen for each opponent, in place of the three levels (easy, normal, hard) there were. How each aims, chooses its targets and shops is our reading of the manual, as nothing of it was measured (docs/ORIGINAL.md, "The computer players"). A new game has a Moron, a Tosser and a Spoiler, which are what the three levels were.

Computers Buy and Fast Computers, as settings of single player only, kept in the browser and not in the settings of a room: with Computers Buy off the computer players keep their money, and with Fast Computers on the rest of a round goes faster once the human is out of it, while two or more computers are left (docs/ORIGINAL.md, "Play options").

Play Order, as a setting of the classic mode: Random as measured from the original (one player is drawn to go first, and the turn passes from tank to tank from the left to the right), and Losers-First, Winners-First and Round-Robin as its manual tells them (docs/ORIGINAL.md, "Play order").

Extra Dirt, off by default as in the original: on, a Dirt Charge throws its dirt half as far again, a value of our own (docs/ORIGINAL.md, "Weapons").

Talking Tanks (Off, Computers or All) with Talk Probability, in single player only (in an online or a hotseat game people play every tank and talk for themselves), off and 100 by default as in the original: a tank says a line by itself in a speech bubble when it fires and when it is destroyed. The lines are our own, in `shared/talk.ts`, and the server draws them, so that everyone sees the same bubble (docs/ORIGINAL.md, "Play options").

Teams, as a setting that is None by default: Standard (teams against each other, a round ends when one team is left, and hitting a teammate costs points), Corporate (as Standard, and a team has one bank account) and Vicious (as Standard until one team is left, then everyone against everyone). There are two teams, Team Vanguard and Team Aegis, each with an emblem, and they are always even: as many players in both, or one more in one of them. The players choose their team in the lobby while the teams stay even, and in single player the setup page gives the teams of the computer players, which do not aim at their teammates. The emblem of the team of a tank is after its name. At the bottom of the field a bar tells how a round of teams stands: the emblem of each team, the tanks it has left, and between them a bar, a rounded tube of shaded black through which the field is seen, in which the power of each team reaches out from the middle to its own side, rounded at its end and with a gleam along its top, in the colours of energy (green, yellow under a half of its side, red under a quarter) as the bar of a tank. The energy bars of the tanks are such tubes too, and in both what a hit bites off flashes for half a second before the bar runs down over it. The power is the energy of its tanks together with what their shields have left, one for one, and both sides are on the same scale (what the larger team has at full energy, or more when shields take a team past that), so that it is seen both how much each has left and which is ahead. Its emblems are fine ones, as if made of metal (`client/emblemMetal.ts`): their edges turned off at 45 degrees and lit from the top left, a polished face, a shadow, and for Aegis a domed shield plate with scratches, for Vanguard rivets along its V and cogs and a tread in its track, and the same fine emblems are large at the left and the right edge of the front page, or small at its foot where there is no room beside it. Elsewhere the emblems are flat, in the three colours of the team, and on the field before a name of one colour. The manual tells each mode in a line, and the rest is our own (docs/ORIGINAL.md, "Play options"). Moving a player to another team during a game, as the System Menu of the original can, is not there.

**Phase 5 – Finishing.** Teams (Standard, Corporate, Vicious: done, see above), the Synchronous mode (done, see 2.2), Free Market (done, see 3.5), the skies and the hostile environment (lightning: done), sound effects (launches and explosions by weapon, the other events of a round and the flight tone: done, see 3.7), the ready-made comments of the tanks (done: Talking Tanks, above), the look of the original for the whole user interface and a weapon menu of our own (done, see 4.7, "The look of the original"). Not done: a spectator mode (#419), and the damage of the tank and the DANGER light on the controller (4.7).

Online was phase 3 on purpose: with hotseat the core of the game can be played and tuned in the same room before the demands of a public service come along. The architecture is still the same from the start, so phase 3 was new views and joining logic, not a rewrite.

### Versions, and what is left for 1.0.0

The versions are counted from 0.1.0, which is everything made before 4 December 2026 (see `CHANGELOG.md`, and `AGENTS.md` for how a version is chosen). Version 1.0.0 is the first release for everyone: the game with the core of the original done, and what a public release needs around it. The core of the original is done. What is left for 1.0.0 are the issues with the label `1.0.0`:

- **Analytics** (#173), done: how many play, and how, counted without personal data. Umami Cloud was chosen after comparing it with Cloudflare Web Analytics (page views only), Google Analytics 4 (needs a consent banner in the EU), Plausible (paid), GoatCounter (events only as paths) and counters of our own on the server (no page views, and not single player): it sets no cookies, so it needs no consent and does not depend on that of the ads, it has events with properties, and its free plan is enough. `client/analytics.ts` counts the views, without the code of a room in the address, and the events `game-started`, `round-played` and `game-finished` (each with the mode: solo, hotseat or online), counted once for a game by the device that runs it (the big screen, the host of an online game, the page of single player), `shop-used` (by each player, once each time the shop opens) and `phone-joined`. Only a production build at the root of the site counts (`UMAMI_WEBSITE_ID`, see `README.md`). The privacy policy (`/privacy/`, a static page of the build, `client/privacy/index.html`) tells the players what is counted and how the ads use cookies; it is the address given to the consent message of AdSense.
- **Ads** (#174, **done**): AdSense pays for a backend that is always on. Banners only in the pauses of the game (the front page, the lobbies and the shop of the big screen), a full-screen ad at most after every third shop of a player with a device of their own, never on a hotseat phone, never during a round; off in development and in the previews of pull requests.
- **Reports of errors** (#191), done: the errors of the players' pages and of the server go to Sentry (the projects `scorch-frontend` and `scorch-server`), chosen after comparing it with Dash0 (no free plan) and GlitchTip. Errors and logs (the warnings and errors of the console), and a replay of a session that had an error, with every text masked; no tracing. Nothing that tells who the player is: no address, no cookies or headers, the codes of rooms taken out of the addresses. Only a production build at the root of the site reports (`SENTRY_DSN`, see `README.md`), and its source maps go to Sentry, not to the site.
- **Full screen for the whole game** (#175), not only the field, so that the game looks like a game from the front page on. Done ("Full screen for the whole game" above).

Still open for 1.0.0, each an issue of its own: stereo sound (#411), remembering the settings of new games (#412), a playable tutorial (#414), a visual reference of the weapons and accessories (#415), and bringing the documentation up to date (#416). The list in GitHub is the one that counts.

After 1.0.0, soon: whether to have a freemium model, with credits and a subscription (#176), and mobile apps, Steam and other platforms (#177).

### What to do next

The tasks are GitHub issues, not a list in this plan: https://github.com/jussikinnula/scorch/issues. An issue tells what the original does, what has to be decided and whether the protocol changes. Those with the label `1.0.0` are what is left for 1.0.0.

## 6. Testing

- Unit tests of the simulation: trajectories, the carving of explosions, the falling of dirt, the behaviour of each weapon.
- A determinism test: the same seed and the same inputs give the same checksum of the terrain on the server and in the browser.
- Tests of the browser and the server together against the real server, as in sirad-web-app.
- Not built: scripted test clients that join a room and fire at random, for load and regression testing.
- Returning after a lost connection: a player whose connection is lost stays in the game, shown as disconnected, and a device that returns must get everything it shows (see PROTOCOL.md, "Losing a connection"). To do with every feature that adds something a device shows: a test that loses the connection in the middle of it and returns, for the screen and for a controller. The lobby, the playing field, the aim, the turn, the reload, the energy, the shop and the weapons have theirs (`server/rooms.test.ts`).
- By hand: real phones (iOS Safari and Android Chrome) against a TV before a release (README.md, "Trying it with phones").
- The screenshots of the README are taken again with `tools/screenshots/take.mjs`.
- Performance: `tools/perf` plays seeded stress scenes in a production build and measures the frames, the start of a round and the memory (its README has the procedure, the targets and the results of 0.125.0). Run it before and after a change to how the field is drawn.

## 7. Open decisions

1. **The default of Cash at Start.** The original starts with $0, so the first round is played with Baby Missiles only and there is no shop before it. The setting is the host's in any case; the question is only what a new room starts with. A new game starts with $0 for now, as the original does.
2. **The maximum number of players in the live mode.** 10 for now; to be tested in phase 2 (see 2.4).

## 8. Decided

| Question                          | Decision                                                                                                                                                                                            |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The name                          | SCORCH                                                                                                                                                                                              |
| The address                       | `scorch.mobile`                                                                                                                                                                                     |
| The language of the documentation | English                                                                                                                                                                                             |
| The economy                       | The settings and the modes of the original; what the manual does not tell is measured from the game                                                                                                 |
| The reload in the live mode       | One timer per tank, its length by the weapon fired; changing the weapon and aiming work meanwhile                                                                                                   |
| A dead player                     | Writes speech bubbles above the wreck of the tank                                                                                                                                                   |
| Joining a hotseat game            | Its settings are chosen first (`#/hotseat`), then the room and its QR code are made, and the settings stay as they are; no approval; started from the screen or automatically when the room is full |
| The number of players             | 2–10, a default maximum of 8                                                                                                                                                                        |
| The server and the frontend       | Render.com and GitHub Pages, as in sirad-web-app                                                                                                                                                    |
| The look                          | The look of the original made in the style of our own time (issues 218 and 220, 4.7), with photorealistic effects of our own on the field                                                           |
| A deploy of the server            | Ends the games in progress; they are not stored (#261, 4.9)                                                                                                                                         |
