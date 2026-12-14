# The original game

What Scorched Earth 1.5 (Wendell Hicken, 1995, shareware) can do, as a reference for [PLAN.md](PLAN.md). It is collected from the manual of the game (`SCORCH.DOC`), from the names of the settings inside `SCORCH.EXE`, and from running the game.

Each fact is marked by where it comes from only when it is not the manual: **(seen)** means it was checked in the running game.

## Running the original

The game runs in [DOSBox-X](https://dosbox-x.com). Keep the files of the game in the folder `reference/` of the repository, which is in `.gitignore`: the game is not ours to redistribute.

```
dosbox-x -fastlaunch -time-limit 120 \
  -set "dosbox machine=svga_s3" -set "cpu cycles=20000" \
  -c "mount c reference" -c "c:" -c "scorch"
```

`-time-limit` (seconds) ends the run by itself, which makes a measurement repeatable: the same keys at the same times, and screenshots at known moments. On a machine without a display the same works under Xvfb, with the keys sent by `xdotool` and the screenshots taken with ImageMagick (`import -window root`). This is how the facts marked (seen) were checked.

With no display server at all, as on macOS, DOSBox-X runs with `SDL_VIDEODRIVER=dummy` and is driven from inside: its command `ADDKEY` types keys at set times (`addkey p9000 s` presses `s` nine seconds from the start), and `DX-CAPTURE /V scorch` runs the game and records the screen to a video (`.avi`, which `ffmpeg` reads), 70 frames a second in 640x480. The game makes its land and places its tanks from the clock: with the commands `date` and `time` of DOS run first, so that the clock is the same at every start, every run is the same game, and a shot can be aimed in one run at what another run showed. The commands go in a batch file on the mounted drive, since only a few fit on the command line and a second `AUTOTYPE` replaces the first (`tools/original/capture.py`).

Useful keys **(seen)**: in the main menu the highlighted letter of an entry opens it (`e` Economics, `y` Physics, `l` Landscape, `t` Play Options, `w` Weapons, `h` Hardware, `s` Start) and Escape closes a menu. In a menu the highlighted letter of a setting steps its value up or to the next choice; how to step down has not been found yet (Alt with the letter did nothing). When the game starts, each player types a name and presses Enter twice. On the buying screen Tab changes between weapons and accessories; by the manual Page Down shows the next page.

## Game settings

The settings are stored in `SCORCH.CFG` under the names in the last column.

**The menus, as measured** (issue 142; screenshots of the original in 640x480, each menu opened from the main menu). The main menu has, from the top: Start, Players, Rounds, Sound..., Hardware..., Economics..., Physics..., Landscape..., Play Options..., Weapons... and Save Changes. Each menu opens as a box of its own over the picture, and the tables below have the settings of each in the order of its box. In a box the value follows its name after a colon, and only the boxes of on and off are in a column at the right edge: the values are not lined up in a column of their own. Sound has Sound and Flight Sounds. Hardware has Graphics Mode, Bios Keyboard, Small Memory, Pointer, Mouse Rate, Firing Delay and Falling Delay, none of which is a setting of a game in SCORCH.

SCORCH shows the settings of a game in the same groups and the same order (`client/components/LobbySettings.tsx`): a tab for each menu, Game (the main menu: the players and the rounds), Economics, Physics, Landscape, Play Options and Weapons, of which one is shown at a time, as one box of the original is open at a time. The names are a column aligned to the right and the values start beside it, which is our own. The settings of our own are where the original has their kind: who can join an online game and the computer players of single player after the players, the size of the field first in Landscape. A setting of the original that SCORCH does not have is left out of its place.

### Main menu

| Setting | Range  | Default | Key          |
| ------- | ------ | ------- | ------------ |
| Players | 2–10   | 2       | `MAXPLAYERS` |
| Rounds  | 1–1000 | 10      | `MAXROUNDS`  |

### Economics

| Setting       | Range                   | Default  | Key             | Meaning                                                                                                                                                                                                                                 |
| ------------- | ----------------------- | -------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Interest Rate | 0–0.30                  | 0.05     | `INTEREST_RATE` | Unspent money earns interest at the start of each round. Also affects the price of Auto Defense.                                                                                                                                        |
| Cash at Start | $0–$1,000,000           | $0       | `INITIAL_CASH`  | If not zero, everyone gets to buy before the first round. One step is $5,000 **(seen)**.                                                                                                                                                |
| Computers Buy | on/off                  | on       | `COMPUTERS_BUY` | Whether the computer players buy.                                                                                                                                                                                                       |
| Free Market   | on/off                  | off      | `FREE_MARKET`   | The prices follow the demand, and the market is remembered between games in `SCORCH.MKT`.                                                                                                                                               |
| Scoring Mode  | Basic, Standard, Greedy | Standard | `SCORING`       | Basic: points only for kills and for surviving. Standard: fewer points for a kill, points for all damage to tanks and shields. Greedy: as Standard, but the ranking is by net worth (cash plus the depreciated value of the inventory). |

Points are money: what a player scores in a round is what there is to spend after it. A player loses points for hitting itself, and in team games for hitting a teammate.

### Physics

| Setting         | Range                                                               | Default | Key             |
| --------------- | ------------------------------------------------------------------- | ------- | --------------- |
| Air Viscosity   | 0–20                                                                | 0       | `AIR_VISCOSITY` |
| Gravity         | 0.05–10                                                             | 0.2     | `GRAVITY`       |
| Suspend Dirt    | 0–100 %                                                             | 0       | `SUSPEND_DIRT`  |
| Tanks Fall      | on/off                                                              | on      | `FALLING_TANKS` |
| Borders Extend  | 0–10000                                                             | 75      | `EDGES_EXTEND`  |
| Effect of Walls | None, Concrete, Padded, Rubber, Spring, Wraparound, Random, Erratic | None    | `ELASTIC`       |

- Suspend Dirt lets dirt stay in the air. The manual describes the number as the chance, per shot, that the dirt falls, which does not fit the default of 0 (dirt always falls); to be checked. SCORCH takes the number as the chance, for each explosion, that the dirt stays in the air (`suspendDirt`), without having measured it.
- Borders Extend is how far outside the screen a projectile is followed before it counts as a miss.
- Walls: Concrete stops a shot, Padded reflects it with a loss of energy, Rubber reflects it, Spring reflects it with a kick, Wraparound joins the left and the right edge. Random picks one for each round, Erratic for each shot. The colour of the border tells which is in effect.

### Landscape

| Setting                   | Range                                                       | Default | Key                   |
| ------------------------- | ----------------------------------------------------------- | ------- | --------------------- |
| Sky                       | Plain, Stormy, Stars, Shaded, Sunset, Cavern, Black, Random | Random  | `SKY`                 |
| Max. Wind                 | 0–500                                                       | 200     | `MAX_WIND`            |
| Changing Wind             | on/off                                                      | off     | `CHANGING_WIND`       |
| Hostile Environment       | on/off                                                      | on      | `HOSTILE_ENVIRONMENT` |
| Bumpiness                 | 0–100                                                       | 20      | `LAND1`               |
| Slope                     | 0–100                                                       | 20      | `LAND2`               |
| Flatten Peaks             | on/off                                                      | off     | `FLATLAND`            |
| Random Land               | on/off                                                      | off     | `RANDOM_LAND`         |
| Percent Scanned Mountains | 0–100                                                       | 20      | `MTN_PERCENT`         |

Some skies attack by themselves (lightning in Stormy) when Hostile Environment is on. Cavern has a ceiling. Changing Wind changes the wind a little between each shot. A new room of SCORCH has a Max. Wind of 100, not 200: see "Wind".

SCORCH has Sky and Hostile Environment as settings of a game (`settings.sky`, `settings.hostile`). The sky is Random or one of Plain, Stormy, Stars, Shaded, Sunset, Cavern and Black; a random sky is never Black, as the manual says and as was seen, and can be the Cavern, which was seen in rounds of Random (see "The Cavern"). With Hostile Environment off the lightning of a storm strikes as before and takes no energy.

SCORCH has Bumpiness, Slope, Flatten Peaks and Random Land as settings of a game (`settings.bumpiness`, `settings.slope`, `settings.flattenPeaks`, `settings.randomLand`), with the ranges and the defaults of the original. What they do to the land is our own: in the original only Random Land was seen to change the land (see "The land" under "Measured"). Percent Scanned Mountains is a setting of a game too (`settings.scannedMountains`, 0–100, 20 by default): that many rounds in a hundred have a scanned mountain in place of the random land (see "Scanned mountains").

**The size of the field is a setting of our own** (`settings.fieldSize`, issue 31). The original has no such setting: its field is as large as the screen of the graphics mode it runs in (`GRAPHICS_MODE`), and what else a mode changes was measured only where this document says so. The large field (1280 × 720) is the one that follows 640x480 of the original, two pixels of ours to one of its; small, medium and huge are 0.5, 0.75 and 1.25 times that in both directions, and these numbers were not measured from anything. No size has a limit of players of its own: ten tanks fit the small field, with the room between them made narrower so that the level spot of one is not under another (`TANK_GAP` in `shared/sim/field.ts`).

### Play options

| Setting          | Range                                            | Default    | Key                |
| ---------------- | ------------------------------------------------ | ---------- | ------------------ |
| Mode             | Sequential, Synchronous, Simultaneous            | Sequential | `PLAY_MODE`        |
| Teams            | None, Standard, Corporate, Vicious               | None       | `TEAM_MODE`        |
| Status Bar       | on/off                                           | off        | `STATUS_BAR`       |
| Play Order       | Random, Losers-First, Winners-First, Round-Robin | Random     | `PLAY_ORDER`       |
| Fast Computers   | on/off                                           | off        | `FAST_COMPUTERS`   |
| Talking Tanks    | Off, Computers, All                              | Off        | `TALKING_TANKS`    |
| Talk Probability | 0–100                                            | 100        | `TALK_PROBABILITY` |
| Attack File      | a file                                           | talk1.cfg  | `ATTACK_COMMENTS`  |
| Die File         | a file                                           | talk2.cfg  | `DIE_COMMENTS`     |

**The modes**

- _Sequential_: the players take turns.
- _Synchronous_: everyone sets a shot, and when all are ready the shots go off at the same time. Everyone gets the same number of shots.
- _Simultaneous_: everyone aims and fires at once on the same keyboard, six keys each (turret left and right, power up and down, fire, change weapon). A player cannot fire again until the previous projectile has exploded, but can aim meanwhile. The Tank Control Panel, the inventory and the mouse are not available, so guidance, triggers and fuel cannot be used, shields only with Auto Defense, and parachutes are always deployed. Batteries are used automatically when the energy falls below 91. The manual does not recommend more than three players.

**The Synchronous mode in SCORCH** (`settings.turns` is `synchronous`): everyone who is left sets a shot and presses the fire button, which makes the player ready; when all are ready the shots go off at the same time, and when everything has landed those who are left set a shot again. What the above does not tell of the original was not measured, so the rest is our own:

- The aims of the others are seen while the shots are set, as on the shared screen of the original: the turrets turn on every field as they are aimed.
- A tank that is ready has a tick above it on the field, and the bar tells how many are still waited for.
- A player who is ready cannot take it back, and the aim and the weapon of the shot cannot be changed any more: the simpler of the two.
- The clock is the turn clock of the classic mode (45 s), as one time for all. Those who are not ready when it ends do not fire in that volley, as a turn of the classic mode is skipped when its time ends; the shots of those who are ready go off. When nobody was ready the time starts again.
- What a player does on its own turn in the classic mode (a battery, a shield, the parachutes, moving, retreating) is done before the player is ready. The guidance and the Contact Trigger are chosen for the shot as it is set, and are used up when it goes off. A guidance system whose target has gone before that is kept, and the shot flies without it.
- The shots go off in the order of the ids of the players, in the same step of the flight. The weapon of a shot is used up when it goes off, not when the player gets ready.
- A tank that is destroyed, and a player who leaves, are not waited for. When one tank is left the round ends, as in the other modes.
- Lightning may strike once before each time the shots are set, as before each turn of the classic mode; the wind of Changing Wind and Erratic walls change after each volley, when the air has cleared.
- The computer players of single player set their shots as soon as they have thought, and then wait for the human.

**The teams**

- _Standard_: teams against each other.
- _Corporate_: as Standard, but a team has one bank account.
- _Vicious_: as Standard until one team is left, then everyone against everyone.

SCORCH has the teams as a setting of a game (`settings.teams`), None by default, with which nothing changes. The lines above and the line of the manual under "Economics" (a player loses points for hitting a teammate) are all that is known of the teams of the original: nothing of them was measured. Everything below is **our own**, the simplest that fits those lines (`shared/teams.ts`, `server/rooms.ts`):

- **How many teams.** Two, Team Vanguard and Team Aegis. The colours of the tanks stay those of the players: the team is an emblem after the name of a player, over the tank on the field and in the lists of the players and the standings, and before the name of the team where a team is told of or chosen. The emblem of Vanguard is the head of a spear in a V over the track of a tank, in orange; that of Aegis is an armoured shield with spikes and an A on it, in blue (`TEAM_LIST` in `shared/teams.ts`). On the field the emblem is of one colour, that of the team, before the name of the player, which is written in the same colour. At the bottom of the field, in the middle, a bar tells how the round stands between the teams: the emblem of each with the number of its tanks that are left, and between them a bar shared by the energy those tanks have together (`teamPower`).
- **How a player gets its team.** One who joins is put in the smaller of the two teams, in Team Vanguard when they are as large, so that the players are in the teams by turns; so is the last one to join a room that starts when it is full. A player chooses the other team in the lobby (the phone of a hotseat game, the lobby of an online game), and not after the game has started. In single player the setup page gives the team of the human and of each computer player. The System Menu of the original can move a player to another team during a game: SCORCH does not have that.
- **The teams are even.** As many players in both, or one more in one of them. A player can change its team only when the teams stay even after it: with teams as large nobody can, and otherwise only a player of the larger one. If players leave the lobby so that the teams are not even, the players of the larger team who joined last change to the smaller one when the game starts. In single player the game does not start while the teams that were set are not even. So a game of teams always has two sides.
- **When a round ends.** Standard and Corporate: when the tanks left are all of one team, or none is left. Vicious: only when at most one tank is left.
- **Who wins a round.** Standard and Corporate: the team whose tanks are left, and every player of it has the round among the rounds it has won, also those whose tanks were destroyed. Vicious: only the player of the last tank, as with no teams.
- **What surviving pays.** Standard and Corporate: what the last tank left gets without teams (`survivalReward`) is shared evenly, rounded down, between the players of the tanks that are left, as a Mass Kill shares it. Vicious: all of it to the last tank.
- **What hitting a teammate costs.** What hitting oneself costs: with Standard and Greedy scoring 15 for each point of energy, with Basic scoring 1,500 for destroying its tank and nothing for less. Damage to the shield of a teammate costs as damage to its tank would (with Basic scoring nothing). Nothing is paid for destroying a teammate.
- **Vicious, once one team is left.** The teammates are opponents from then on: damage to them pays as damage to anyone. Until then it costs as in Standard.
- **The bank account of a Corporate team.** The money of the players of a team is one account: it starts with the cash at start of each of its players together, everything a player of the team earns or loses goes to it, any of them spends it in the shop, and the interest is paid on it once. What is bought is the buyer's own, and so are the points of each player. With Greedy scoring the net worth of a player is the account of its team and the items of its own. A player who leaves leaves the account to the team.
- **Who wins the game.** Standard and Corporate: the team that won more rounds than any other, whatever the scoring; with no such team it is a draw. Vicious: a player, as with no teams.
- **The computer players** of single player do not aim at a tank of their own team, and the kinds that try their shots out count damage to a teammate against a shot as damage to themselves; in a Vicious game only while another team is left. In a Corporate game a computer player spends at most its share of the account of its team (the account divided by the players of the team), so that it does not empty the account before the human has bought.

**The play order**: by the manual, Random draws the order for each turn. Losers-First lets the last in the ranking go first, Winners-First the opposite. Round-Robin is random, but the first shot of a round passes from one player to the next. What Random does was measured: see "Play order".

**Computers Buy and Fast Computers**: SCORCH has both as settings of single player, the only game with computer players, with the defaults of the original (`client/solo/match.ts`). They are kept in the browser and are not settings of a room, so the protocol does not know them. With Computers Buy off the computer players buy nothing and keep their money. With Fast Computers on, once the tank of the human is destroyed, the rest of the round goes faster until the next round begins, while two or more tanks are left in it. When the one that destroyed the human is the last, the round is over, and its last explosions are seen at their usual pace: that is our own choice. How much faster the original goes was not measured, and the factors are our own: the flights are simulated four times as fast, and so is the time that an explosion, the beam of a destroyed tank or falling dirt keeps the turn, and a computer player thinks for 0.12 seconds instead of 0.65 before it fires. The page draws each explosion for its usual time, so the next shot may already fly while it fades. In the classic mode the round ends just as it would have at the usual pace, shot for shot: the rules play four ticks of the usual pace in the time of one, each told as at the usual pace, so that what the computers see of their shots and when a turn passes fall on the same steps of the simulation. The page is told of the four at once, as of one tick, so that it shows the shots flying four times as fast. In the live mode the reload times are a quarter of the usual, and since the shots of that mode depend on when they are fired, the round is not the same shot for shot.

**Talking Tanks**: a tank says a line from the attack file when it fires and from the die file when it dies. Each line of the files is one comment; a blank line means saying nothing.

SCORCH has Talking Tanks and Talk Probability as settings of a game (`settings.talkingTanks`, `settings.talkProbability`), with the defaults of the original, and shows the lines in the speech bubbles it already had. The lines themselves are our own, about 25 for firing and as many for being destroyed (`shared/talk.ts`): the files of the original are under its copyright and are not used, so there are no Attack File and Die File settings either, and no blank lines: how often a tank says nothing is what Talk Probability is for. The setting is in single player only, the one game with computer players: in an online or a hotseat game people play every tank and talk for themselves, so there the tanks say nothing by themselves (issue 152). The original has computer players in every game, so it has the setting in every game. Two limits are our own, as the original has neither bubbles that players write nor tanks that fire at the same time: a tank says nothing by itself for five seconds after its player wrote something, and in the live mode it says a line as it fires at most every five seconds, the time a bubble is shown.

### Weapons

| Setting       | Range                 | Default | Key                      | Meaning                                                                                              |
| ------------- | --------------------- | ------- | ------------------------ | ---------------------------------------------------------------------------------------------------- |
| Arms Level    | 0–4                   | 4       | `ARMS`                   | The highest arms level of the items that can be bought (see the tables below).                       |
| Bomb Icon     | Invisible, Small, Big | Big     | `BOMB_ICON`              | How a projectile looks in flight.                                                                    |
| Tunneling     | on/off                | on      | `TUNNELLING`             | Projectiles burrow into dirt before they explode, and can come out of the other side of a thin pile. |
| Scale         | Normal, Medium, Large | Normal  | `EXPLOSION_SCALE`        | The size of the explosions.                                                                          |
| Trace Paths   | on/off                | off     | `TRACE`                  | Projectiles leave a trail in the colour of the tank.                                                 |
| Extra Dirt    | on/off                | off     | `EXTRA_DIRT`             | Dirt Charges let out more dirt.                                                                      |
| Useless Items | on/off                | off     | `USELESS_ITEMS`          | Show the items that the other settings make useless.                                                 |
| Impact Damage | on/off                | on      | `DAMAGE_TANKS_ON_IMPACT` | Fall damage when landing, or while falling. Only in the file, not in the menu.                       |

SCORCH has Bomb Icon and Useless Items as settings of a game (`settings.bombIcon`, `settings.uselessItems`), with the defaults of the original.

Extra Dirt is a setting of a game too (`settings.extraDirt`), off by default as in the original. How much more dirt a Dirt Charge lets out with it was not measured, so the amount is our own: the wedge of dirt reaches half as far again (`EXTRA_DIRT` in `shared/sim/shots.ts`), which makes it as much wider too, a little over twice the dirt. Off, a Dirt Charge is as it was. The Riot Charge and the Riot Blast, which destroy dirt, do not change with it.

- **Bomb Icon** is a setting of the game, not of a device, as in the original: an invisible shot is as hard to follow for everyone. Big is the dot SCORCH has always drawn and Small is half of it; an invisible projectile has no dot, no tail and no mark at the edge of the field, and its trace is still drawn when it leaves one. The sizes are our own: the icons of the original are not measured.
- **Useless Items** off hides from the shop what the other settings leave nothing to do (`isUseless` in `shared/economy.ts`). The manual names the Smoke Tracer with Trace Paths on. The other two are our own reading of the same rule, as the list of the original is not measured: the Earth Disrupter when Suspend Dirt is 0, and the Contact Trigger when Tunneling is off. What a player already has of such an item is still shown and can be sold.

## Players and tanks

- 2–10 tanks, each a human or one of the computer players (Moron, Shooter, Poolshark, Tosser, Chooser, Spoiler, Cyborg, Unknown).
- Each player has a fixed colour and chooses a name and one of seven tank icons **(seen)**. An icon without wheels or treads is a fixed emplacement, which cannot buy or use fuel. One icon, the triple-turreted tank, is for computer players only in the shareware version: it fires three Missiles or Baby Missiles at a time.
  - SCORCH has seven types too (`TANK_TYPES` in `shared/protocol.ts`): Tank, Heavy tank, Armoured car, Half-track, Hovercraft, Bunker (the fixed emplacement) and Triple turret. Each is drawn after the icon of the original it is most like, in its outline, made smooth, in the box where the tank is hit (issue 229, see "Tank icons" under Measured). Each type is as wide, and so is hit as wide, as the tank of the original it was taken to be most like (`TANK_WIDTHS` in `shared/sim/field.ts`): the Heavy tank and the Armoured car 11/9 of the usual width, the Bunker 7/9, the others the usual. Which icon of the original each type is, checked in issue 229, and where the widths of the Bunker and the Half-track do not agree with it, is under "Tank icons" under Measured. The height is the same for all. Our own values, as they are not measured: a triple turret uses up one missile for its three, and the other two fly from barrels turned 6 degrees to each side (`TRIPLE_SPREAD`). In the original the three leave from one point, as far as is known; in SCORCH the triple turret has one wide turret with three barrels side by side, and each missile leaves from the tip of its own barrel (`SIDE_BARRELS` in `shared/sim/shots.ts`, issue 165). The side barrels are 2 pixels to each side of the middle one, as long as it and turned outwards, so that each of the side missiles starts, and on level ground lands, 2 pixels further out than from one point. The barrels turn as one, and the turret is inside the box where the tank is hit, which stays as wide as it was.
- The energy of a tank is 0–100. The maximum firing power is ten times the energy (1000 at full strength), and a tank with no energy is dead.
- The angle is 0–90 from the horizon, to either side.
- A tank falls when the dirt under it goes, and takes damage from the fall. A tank that lands on another damages it.

### The computer players

The manual tells of each kind in a line or two:

- **Moron**: picks an angle and a power and shoots.
- **Shooter**: deadlier, but only with a straight line of fire.
- **Poolshark**: as the Shooter, but with walls that rebound it bounces its shots off them.
- **Tosser**: starts as a Moron and corrects its aim shot by shot.
- **Chooser**: chooses the best of the methods above.
- **Spoiler**: counts the wind and the gravity, and hits nearly every time when nothing is in the way; it cannot correct for viscous air.
- **Cyborg**: as the Spoiler, and goes for the tanks that are weak, that are winning or that have attacked it.
- **Unknown**: one of the seven by chance, and does not tell which.

**Nothing of how they aim, choose their targets or shop was measured.** SCORCH has the seven kinds and Unknown in single player, one for each opponent (`client/solo/aim.ts`, `client/solo/shop.ts`), and what each does is our reading of the lines above:

- **Moron**: an angle of 22 to 86 degrees towards the target and 25 to 85 hundredths of the power it has, by chance, for every shot.
- **Shooter**: when a straight line from its turret to the middle of the target is free of dirt, a low and hard shot along it (about nine tenths of its full power), with the gravity counted and the wind not. Without such a line, or when the target is too far for such a shot, it shoots as a Moron.
- **Poolshark**: as the Shooter with a line of fire. Without one, when the walls rebound (Padded, Rubber or Spring), it tries shots both ways on the simulation, with the walls and the gravity but without the wind, and takes the one off a wall that hurts the target most; when none does, or the walls do not rebound, it shoots as a Moron.
- **Tosser**: its first shot at a target is a Moron's. After that it keeps the angle and changes the power by where the last shot came down, counting that the distance grows with the square of the power, by 180 at the most for a shot; a shot that is short at full power changes its angle.
- **Chooser**: the shot of the Shooter with a line of fire, else that of the Poolshark off the walls when there is one, else it corrects shot by shot as the Tosser.
- **Spoiler**: tries its shots out on the simulation, with the wind, the gravity, the walls and the dirt, and takes the best; one shot in ten is a little off. The air of its simulation has no viscosity, so in viscous air its shots fall short. That it counts the dirt, and so finds the way over a hill, is more than the manual promises.
- **Cyborg**: aims as the Spoiler. It shoots at the tank it wants most: the less energy a tank has the more (up to 1), the tank of the player who leads the game 0.4 more, and a tank whose shots have hurt it in the round 0.5 more. The rules do not tell a tank who hurt it, so it blames those whose shots were in the air last. The other kinds shoot at the nearest tank and keep to it.
- **Unknown**: drawn for each opponent when the game starts, each of the seven as likely. Its tank is named Computer and its number; the others have the name of their kind.

What they buy is our own as well, as the manual does not tell it. The Moron and the Shooter buy one thing at the most with four tenths of their money; the Poolshark, the Tosser and the Chooser two things with seven tenths, and a parachute now and then; the Spoiler and the Cyborg four things with all of it, and a parachute more often. All buy only the weapons that hurt where they come down, by chance from what they can afford.

The kinds that try their shots out do it in a worker of the browser. Where there is none, they correct shot by shot as the Tosser instead (a Cyborg still chooses its targets).

### What a player can do on a turn

- Turn the turret, set the power, change the weapon, fire.
- Use a battery: +10 energy each, up to 100.
- Set the parachutes passive or deployed, and their safety threshold (1–100, 5 by default): a parachute opens only if the fall would do more damage than the threshold.
- Choose a shield and energise it. Energising replaces the shield that was on, which is lost.
- Arm a contact trigger for the next shot.
- Choose a guidance system for the next shot. It is reset to none after the shot.
- Move the tank with fuel: one unit per pixel, more uphill. Too steep a hill cannot be climbed, and down too steep a hill the tank slips and falls (see "Moving with fuel" below).

**The time of a turn.** The original has no time limit on a turn: the game waits for as long as the player at the keyboard takes, also with a menu or the inventory open, and nothing of it was measured. The turn clock is our own (`TURN_TIME`, 45 s), so that a game of players on devices of their own cannot get stuck on one who is away. What goes with it is ours too (issue 265): the time left is shown in the bar, and also at the top of the weapon list and of the inventory, which cover the bar on a phone; in the last 10 seconds (`WARNING_TIME` in `client/components/TurnClock.tsx`) it is red and the phone vibrates once more. The clock does not stop or get longer while a list is open, so that holding one open is not a way to hold up the game. A weapon chosen in the list is sent at once, so one chosen at the last moment is the weapon of the next turn. Single player has the same clock, as its rules are those of the server.

### Keys in a round

From the manual (`SCORCH.DOC`, "Controls available"), with the playing field in front:

- Up and Down arrows change the power, held down they go on; Page Up and Page Down change it fast.
- Left and Right arrows turn the turret.
- Shift with an arrow changes the power or the angle more slowly; Alt with an arrow by one for each press.
- Tab changes the weapon to the next one owned, Shift-Tab to the one before.
- The space bar or Enter fires.
- `t` opens the Tank Control Panel, `i` the inventory, `k` a box that asks the others not to kibitz, `r` retreats from the round (the tank blows up behind a helicopter, with a question first), `u` shows the state of the game, and `0`–`9` show the tank of that number from the left.
- With the status bar on: `b` uses a battery, `p` changes the state of the parachutes, `s` chooses the type of the shield and `e` engages it, `g` chooses the guidance system, `f` opens the Moving Control Panel (whose Left and Right arrows move the tank), and `-` turns the contact trigger on and off.
- F1 or Alt-S opens the system menu at any time.

SCORCH (`client/keys.ts`) has the arrows, Page Up and Page Down, Tab and Shift-Tab, the space bar and Enter, `b`, `g`, `-` (the contact trigger, which SCORCH arms for the next shot only, as it does the guidance), `p` (the parachutes deployed or passive), `i` (its Inventory), `s` and `e` (the next of the shields the player has, and engaging it), `r` (retreating, with a question first), F1 (its System Menu) and `f` with the arrows until `f` or Escape, as in the original; A and D move the tank at any time as well. `t` opens the Inventory too, which stands for the Tank Control Panel; `u` tells the round, the rounds left and the walls in effect over the field for a moment; and `k` answers "No kibitzing, please." the same way. Shift makes the power change by one instead of five; Alt is left out, because with the arrows it goes back and forward in a browser. Left out on purpose: the numbers `0`–`9`, because the name and the energy of every tank are on the field all the time, and Alt-S, which a browser keeps for itself.

Retreating (`retreat` in `server/rooms.ts`) is as the manual tells it: the tank is out of the round and blows up, nobody is paid for it, and it does not cost what destroying one's own tank does. What the explosion does to those near it was not measured: in SCORCH it is the explosion of any destroyed tank, in the name of the one who retreated. With classic turns a player retreats on its own turn before the shot; with live turns at any time. There is no helicopter.

Of the System Menu of the original SCORCH has Clear Screen, which wipes the traces off the field of the device it is chosen on, and Mass Kill for the host of the room: every tank that is left is destroyed, and what the last one would have got for surviving is shared evenly between them, rounded down, with no win of the round for anyone. That the share is of that reward is our reading of the manual ("shares what was left to win"); it was not measured.

**Reassign Players**: in the original it changes who controls a tank, and its name, in the middle of a game. Nothing of it was measured: what follows is all a choice of our own. SCORCH has it in single player only (`client/solo/match.ts`, `assign`), in the System Menu: a list of the tanks, where the player turns the own tank over to a computer of any kind (Moron to Cyborg, or Unknown) and takes it back, and changes the kind of any computer tank. A computer tank cannot be given to the player. It takes effect at once, also in the middle of a turn: what the computer that had the tank was about to do is dropped. The tank keeps its place, its energy, its weapons, its money and its score. The name follows as the names of the computers do: a computer tank has the name of its new kind with its number ("Cyborg 2"; "Computer 2" for an Unknown), the tank of the player has the name of the kind with the number after the opponents ("Moron 4" in a game of four), and it is "You" again when it is taken back. While a computer has the tank of the player, the controls of the player do nothing, the computer does its shopping too, and the page of the player still shows the round; the player still answers what is asked between games (Play again). A round in which no human controls a tank plays on by itself, as it does when the tank of the player is gone, and Fast Computers applies to it in the same way, for as long as the computer has the tank. With Talking Tanks set to Computers the tank of the player does not start to talk when a computer has it: the rules are told who is a computer when a player joins. Nothing of this is a message of the protocol: the rules see the same messages from the tank whoever plays it. In a hotseat or an online game the menu does not offer Reassign Players: the server has no computer players to give a tank to, and a player who left returns to its tank with its own device, so there is nobody else to hand it to.

## Buying and selling

- Between the rounds everyone with money gets to buy. Items are bought in bundles.
- Items that the player cannot afford are not shown.
- At most 99 of an item. A bundle that does not fit is sold partly, with a markup of about 20 %.
- Everyone always has 99 Baby Missiles.
- An item can be sold back from the inventory. The offer depends on the quantity, is usually a loss, and does not change before the next round.
- With Free Market on, an item that is bought a lot gets more expensive and one that nobody buys gets cheaper. The prices move with a delay and bounce a little.
- The buying screen shows the cash, the rounds left and, with Update, the interest earned so far.

SCORCH sells the part of a bundle that still fits under 99 for a fifth more per item (`buyOffer` in `shared/economy.ts`), which gives the example of the manual: with 94 of an item sold 10 for $10,000, 5 for $6,000. How the original rounds such a price was not measured: SCORCH rounds it to the nearest dollar, which is our own choice. Its shop shows the rounds left and the interest the player has earned since the start of the game under the money.

**Free Market in SCORCH.** The setting is there, off by default as in the original, and off nothing differs. What the manual tells is all that is from the original: the prices follow the demand, with a delay and a little bounce. How fast and how far the prices of the original move was not measured, so the rules and every number of them are our own (`shared/market.ts`):

- A price is the list price times a level, which is 1 at the start of a game, rounded to the nearest dollar. The level stays between 0.5 and 2 (`MARKET_FLOOR`, `MARKET_CEILING`).
- The prices move once between two rounds, when the interest is paid, by what was bought and sold in the shop before the round that was played. While a shop is open they stay as they are, so the price of the day is the same for everyone.
- The demand of an item is the bundles bought less the bundles sold, divided by the number of the players. The level heads for 0.8 with no demand (`MARKET_IDLE`), and 0.6 higher for each bundle a player (`MARKET_DEMAND`): with a third of the players buying a bundle before each round a price heads for its list price.
- In a move a level goes half of the way to where it is heading (`MARKET_PULL`) and makes half of its last move again (`MARKET_MOMENTUM`), at most 0.15 at a time (`MARKET_STEP`). The first is the delay, the second the bounce: a price goes past where it is heading and comes back. Nothing in it is random.
- An item is sold back at four fifths of the price of the day, as without the market. The most a price moves at a time is less than that loss at the list price, so what is bought there cannot be sold with a profit one round later; what is bought cheap and sold when it is in demand can.
- Auto Defense is not on the market: its price goes by the rounds left, as measured. Neither is the Baby Missile, which is not sold.
- With Greedy scoring the net worth counts the items at the prices of the day.
- The market lives for one game, from its start to its end, and the next game of the same room starts at the list prices. The original keeps its market between games in `SCORCH.MKT`; SCORCH keeps nothing.
- The computer players of single player pay the prices of the day, and choose what to buy as before: they do not trade on the market.

## After a game

**Not measured.** After the final scores the original asks whether to play again, and a new game is then played by the same players with the same settings, from the start: the money of the start, no weapons and no wins. On one computer everyone is there to answer. SCORCH keeps that for a hotseat game (issue 263), and what follows is ours, because the players of a hotseat game each have a phone and some of them may want to go home: each phone has Play again for 30 seconds (`AGAIN_TIME`), which the big screen counts down too; the next game starts with those who chose, when the time is out or when everyone has chosen; those who did not choose are taken from the room; with fewer than two the room goes back to its lobby, where others can join. The next game starts fresh, as in the original: nothing of the last one is kept but the settings and the room. The big screen's New game takes everyone to the lobby at once, as before. An online game goes back to its lobby by its host, and single player asks only its one player.

## Equipment

The prices are per bundle. The arms level is the lowest Arms Level setting with which the item can be bought.

### Weapons

| Weapon          | Price   | Bundle | Radius     | Arms | What it does                                                                       |
| --------------- | ------- | ------ | ---------- | ---- | ---------------------------------------------------------------------------------- |
| Baby Missile    | $400    | 10     | 10         | 0    | The basic weapon; everyone has an unlimited supply                                 |
| Missile         | $1,875  | 5      | 20         | 0    | A larger explosion                                                                 |
| Baby Nuke       | $10,000 | 3      | 40         | 0    |                                                                                    |
| Nuke            | $12,000 | 1      | 75         | 1    |                                                                                    |
| Leap Frog       | $10,000 | 2      | 20, 25, 30 | 3    | Three warheads one after another; good against shields                             |
| Funky Bomb      | $7,000  | 2      | 80         | 4    | A chain of explosions scattered around where it hits                               |
| MIRV            | $10,000 | 3      | 20         | 2    | Splits into five Missile warheads at the apogee; a dud if it hits before that      |
| Death's Head    | $20,000 | 1      | 35         | 4    | As MIRV, with nine larger warheads                                                 |
| Napalm          | $10,000 | 10     | –          | 2    | Flows and burns; hotter in deep pools                                              |
| Hot Napalm      | $20,000 | 2      | –          | 4    | Hotter Napalm                                                                      |
| Tracer          | $10     | 20     | 0          | 0    | No damage; for finding the aim                                                     |
| Smoke Tracer    | $500    | 10     | 0          | 1    | A Tracer that leaves a trail                                                       |
| Baby Roller     | $5,000  | 10     | 10         | 2    | Rolls downhill to a valley or a tank, then explodes; rolls off a shield            |
| Roller          | $6,000  | 5      | 20         | 2    |                                                                                    |
| Heavy Roller    | $6,750  | 2      | 45         | 3    |                                                                                    |
| Riot Charge     | $2,000  | 10     | 36         | 2    | Destroys a wedge of dirt from around the turret; for digging oneself out           |
| Riot Blast      | $5,000  | 5      | 60         | 3    | A wider and thicker wedge                                                          |
| Riot Bomb       | $5,000  | 5      | 30         | 3    | A projectile that destroys a sphere of dirt; no damage to tanks                    |
| Heavy Riot Bomb | $4,750  | 2      | 45         | 3    |                                                                                    |
| Baby Digger     | $3,000  | 10     | –          | 0    | Tunnels into the dirt; fizzles on a tank                                           |
| Digger          | $2,500  | 5      | –          | 0    |                                                                                    |
| Heavy Digger    | $6,750  | 2      | –          | 1    |                                                                                    |
| Baby Sandhog    | $10,000 | 10     | –          | 0    | Tunnelling warheads with a charge; attacks from below, under a shield              |
| Sandhog         | $16,750 | 5      | –          | 0    | More warheads                                                                      |
| Heavy Sandhog   | $25,000 | 2      | –          | 1    |                                                                                    |
| Dirt Clod       | $5,000  | 10     | 20         | 0    | Explodes into a sphere of dirt                                                     |
| Dirt Ball       | $5,000  | 5      | 35         | 0    |                                                                                    |
| Ton of Dirt     | $6,750  | 2      | 70         | 1    |                                                                                    |
| Liquid Dirt     | $5,000  | 10     | –          | 2    | Oozes out, fills holes and smooths the terrain                                     |
| Dirt Charge     | $5,000  | 5      | –          | 1    | Throws a wedge of dirt into the air                                                |
| Earth Disrupter | $5,000  | 10     | –          | 0    | Makes suspended dirt fall                                                          |
| Plasma Blast    | $9,000  | 5      | 10–75      | 3    | Energy around the tank; the size by the batteries used; the turret does not matter |
| Laser           | $5,000  | 5      | –          | 2    | A straight beam through dirt and shields; uses batteries                           |

The prices from Baby Missile to Digger were checked on the buying screen **(seen)**; the rest of the weapons are on its second page, which was not looked at.

### Accessories

| Item               | Price   | Bundle | Arms | What it does                                                                                       |
| ------------------ | ------- | ------ | ---- | -------------------------------------------------------------------------------------------------- |
| Heat Guidance      | $10,000 | 6      | 2    | Near an enemy tank the projectile flies straight to it                                             |
| Ballistic Guidance | $10,000 | 2      | 2    | Sets the power to hit the chosen target at the current angle; corrects for wind, not for viscosity |
| Horz Guidance      | $15,000 | 5      | 1    | Flies horizontally to the target once level with it                                                |
| Vert Guidance      | $20,000 | 5      | 1    | Drops straight down once above the target                                                          |
| Lazy Boy           | $20,000 | 2      | 3    | Flies straight to the chosen point, and over what is in the way                                    |
| Parachute          | $10,000 | 8      | 2    | Prevents the damage of a fall                                                                      |
| Battery            | $5,000  | 10     | 2    | +10 energy, or power for the energy weapons                                                        |
| Mag Deflector      | $10,000 | 2      | 2    | Pushes projectiles above the tank upwards; weak                                                    |
| Shield             | $20,000 | 3      | 3    | Absorbs the damage of explosions; a direct hit does not explode                                    |
| Force Shield       | $25,000 | 3      | 3    | Deflects projectiles; lasts longer                                                                 |
| Heavy Shield       | $30,000 | 2      | 4    | Lasts a lot, and does not fail                                                                     |
| Super Mag          | $40,000 | 2      | 4    | A Heavy Shield that also deflects and is immune to lasers                                          |
| Auto Defense       | $1,500  | 1      | 3    | Lets the player set up the defences before each round, for the rest of the game                    |
| Fuel Tank          | $10,000 | 10     | 3    | 10 units of fuel each                                                                              |
| Contact Trigger    | $1,000  | 25     | 3    | The projectile explodes on contact instead of tunnelling; one covers all warheads of a shot        |

All of these prices were checked on the buying screen **(seen)**, and they match the manual except for one: Auto Defense cost $12,161, not $1,500, with ten rounds left and an interest rate of 5 %. The manual says its price is based on the number of rounds left (see "Auto Defense" below).

Guidance does not work with MIRV, Death's Head, Riot Charge, Riot Blast or Plasma Blast. A shield never protects from one's own shot.

## The text font

The original writes everything in the text font of the display card, 8 by 16 pixels a letter in 640x480. SCORCH had it for all of its texts at first, as IBM VGA 8x16 (`client/assets/fonts/ibm-vga-8x16.woff`).

**The font of the pages is a choice of our own** (issue 218): Oxanium, a squared font of our own time, in its medium weight for the text and its bold for what is bold (`client/assets/fonts/oxanium-*.woff2`, the `@font-face` rules of `client/index.css`). It was chosen from eight candidates because its figures are as wide as each other, so that money, angle, power and the timers do not jump as they change, and because it is as wide as IBM VGA (97 % over the texts of the game), so that the layouts measured with the old font hold. A line of text is as high as its letters, as it was with the old font.

**What is written on the playing field is in Oxanium too**, also our own (Jussi's choice in 0.82.0): the names over the tanks, the wind, the power of the teams and what the tanks say (`FIELD_FONT` in `client/components/Field.tsx`), so that the field and the bar around it read as one game. The names and the power are in the bold weight, a pixel smaller (15 px of the field), so that they keep the room they had; the wind keeps its measured size and place.

**What stays in the font of the original:** the arrows and triangles (← → ▲ ▼ ◀ ▶), which Oxanium does not have, on the pages and in the wind.

## Measured

### The settings file

`SCORCH.CFG` is written when Save Changes is chosen in the main menu (the key `c`). It is a text file of `KEY=value` lines with DOS line endings, and the game reads it at start. Editing it is the easy way to set up a measurement: e.g. `MAX_WIND=0`, `TRACE=On` and `GRAPHICS_MODE=640x480`. The default graphics mode is `360x480`; the others are `320x200`, `320x240`, `320x400`, `320x480`, `640x400`, `640x480`, `800x600` and `1024x768`.

In the game, Up and Down change the power by 1 and Page Up and Page Down by 15, Left and Right turn the turret by a degree, and Space fires. The turret turns through 180 degrees: Left turns it anticlockwise, from pointing right (0) over straight up (90) to pointing left, and the status bar shows the angle from the horizon on the side the turret is on. A new tank has a power of 200. With `FIRE_DELAY=0` a shot is over at once, and its trace is drawn as dots.

The scripts of the measurements are in `tools/original`.

### The land

Measured from the first round of games of two players in 640x480 with the clock of DOS set before the game (`CLOCK` in `tools/original/capture.py`), so that every run with the same clock is the same game, and `SKY=Plain` and `MTN_PERCENT=0`: the top of the land was read from each column of a frame before the first shot. Bumpiness and Slope are `LAND1` and `LAND2` in `SCORCH.CFG`: the Landscape menu shows the values written there.

- **Bumpiness, Slope and Flatten Peaks did not change the land.** With one clock the land was the same to the pixel with Bumpiness and Slope at 0 and 0, 20 and 20, 100 and 0, 0 and 100 and 100 and 100, and with Flatten Peaks on; with another clock at 0 and 0, 50 and 50 and 100 and 100, and with Flatten Peaks on. This fits what was seen before: neither Flatten Peaks nor Bumpiness and Slope at 0 gave a level ground (see "Damage").
- **Random Land did change it**, from the left edge on: with the first clock the land was another in most of the field, higher on the left and the same as without it only in places on the right, and with the other clock it was another in the first 84 of the 632 columns and the same in the rest.
- The land of the original is made of straight stretches: from a column to the next it goes up or down by the same number of pixels for a while (often 7 to 26 columns), and then by one more or one less. There are long level stretches and, now and then, a cliff of tens of pixels. Its hills reach from near the bottom of the field to near its top.

So in version 1.5 the three settings seem to do nothing that shows, though the manual tells what they are for, and Random Land draws something that does. SCORCH follows the manual instead (`generateTerrain` in `shared/sim/terrain.ts`). At the defaults (20, 20, off) the land is the one SCORCH has always had: a sum of smooth waves, stretched over most of the height of the field. Our own: Bumpiness makes the narrower waves and the small bumps higher against the widest wave, in proportion, so that at 0 there are only smooth hills; Slope makes the land steeper in proportion, first by making it higher, up to a tenth of the height of the field from its top and as near its bottom as the deepest valleys at the default, and then by making the hills narrower, so that at 0 the land is level; Flatten Peaks cuts the hills down where they rise or fall more than a pixel from a column to the next (`FLAT_STEEPNESS`); and Random Land draws the bumpiness and the slope from 0 to 100 for each round, every value as often, and flattens the peaks of half of the rounds (`drawLand`). The straight stretches of the original's land are not copied.

### The Cavern

Measured from two rounds with `SKY=Cavern` (the clocks of "The land"), and from a round in which the first tank fired a Nuke straight up into the ceiling (`nuke.py` in the scratch of the measurement; tunnelling off, Scale Normal):

- **The land is two lands**: the ground, and a ceiling that hangs from the top of the field and is a land upside down. In both rounds the top of the ground went from row 297 to row 475 of the screen and the lower edge of the ceiling from row 78 to row 256, each from its highest point to its lowest, so each is stretched over a band of its own, as the land of other skies is over the field. In parts of the height of the field the ground is from 0.59 to 0.99 and the edge of the ceiling from 0.09 to 0.5. The two never met: the gap between them was at least 51 rows in one round and 131 in the other. The tanks stand on the ground.
- **The cave** is bands of the colour of the dirt about 7.7 rows high (440 / 57), darkest in the middle of the field and lighter by as much in each band towards the top and the bottom. With brown dirt (#db9271) the bands went from #241810 in the middle, a sixth of the dirt, to #ae7159 six rows over the bottom, four fifths of it; the hue is that of the dirt.
- **A shot that flies into the ceiling explodes on it as on any dirt.** The Nuke went off in the ceiling over its tank and blew a round hole up to the top of the field, which shows the cave. A first shot with less power turned 9 rows under the ceiling and came back down on its own tank.
- Nothing fell after the explosion in the ceiling, but nothing was cut off from it either: the hole reached the top of the field in every column it touched.
- Not measured: whether dirt that is cut off from the ceiling falls, how often Random chooses the Cavern, and whether the wind and the walls act otherwise there.

SCORCH makes the land of a cavern so (`generateCavern` in `shared/sim/terrain.ts`, with `CAVERN_GROUND` and `CAVERN_CEILING`), with the land settings of the room for both lands, and draws the cave in the colours of the bands that were measured (`caveBands` in `client/components/Scenery.ts`), smoothed (see "The skies"). Our own: the dirt that hangs from the top of the field is the ceiling and stays, and what is cut off from it falls as other dirt does (`settle`); a shot that goes up over the top of the field, through a hole or by tunnelling, is gone, as the shots under "A MIRV that hits before it has split" were; the wind and the walls are as under the other skies; and Random draws the Cavern as often as each of the other skies but Black.

### Scanned mountains

Measured from rounds with `MTN_PERCENT=100` and three clocks (`mtn0`, `mtn7` and `mtn13`), and from a round in which the first tank shot into the mountain beside it and the dirt over the crater fell (`mfall.py` in the scratch of the measurement):

- **The land is the outline of a picture**, and the dirt is the picture: a photograph of a mountain face, of rock, ice or snow, in 16 colours of its own with the grain of a photograph put into few colours (22 to 25 colours were counted in each round, with those of the tanks and of the frame). Faces lit from one side stand against faces in shadow; cliffs and gullies run down the mountain.
- **The colours of two pictures**: a greenish ice (the round of `mtn0`, and `mtn13` was much the same) from #082030 in the shadows through blue-greens (#385961, #496171, #698686) to #c7d7be and #dfe7cf on the lit faces; and grey rock under snow (`mtn7`), mostly the dark blue-greys of the rock in shadow (#202838, #303841) and its greys (#515151, #616161), with snow in pale pinkish greys up to #f7e7ef on a few per cent of it, on the crest. Other pictures of the original, on its title screen and in screenshots of others, are of a mountain mostly under snow, of red-brown rock in layers and of grey rock in layers.
- **The outline**: its highest point was at 0.47, 0.53 and 0.6 of the height of the field from the top, and its lowest at 0.91 to 0.95. From a pixel to the next it went up or down by 0 to 3 pixels nine times in ten, with now and then a cliff. A picture narrower than the field was seen mirrored to fill it (`mtn7`).
- **The picture is fixed to the field**: the dirt that fell after the shot showed, at the place where it came to rest, the picture as it is at that place, to the pixel, not the picture of the place it fell from. So the picture shows where there is dirt and is hidden where there is none.
- The sky is drawn as in other rounds.

The pictures themselves (`ROCK*.MTN`, `ICE*.MTN`, `SNOW*.MTN`) are under copyright and are not copied. SCORCH makes a mountain of its own (`generateMountain` in `shared/sim/terrain.ts`): a craggy ridge drawn from the seed of the round, stepped by a pixel of the original, with one to three cliffs, rising from 0.88–0.96 of the height of the field to 0.45–0.6 of it; and it paints the dirt with a picture of rock, ice or snow that is drawn from the seed and fixed to the field as in the original (`mountainTones` in `client/components/mountainPicture.ts`). The picture is a face of a mountain lit from the left or the right: its heights are noise of many sizes made into ridges, taller than wide, so that gullies and cliffs run down it; the rock has layers, and under snow the snowiest two fifths of the face are snow (where it is high, on crests and not steep), between the little snow of `mtn7` and the mountains mostly under snow of other pictures. The face is made at the original's pixels and lit at every pixel of the field, with a fine relief of grains and small knobs of its own lit from the same side, and coloured in smooth tones between the 16 colours of its palette, so that it looks more like a photograph (issue 275, chosen on a trial page as "Smooth" among the 16 colours dithered as the original's pictures are, as SCORCH drew it before, and looks with deeper gullies, cracks, glints on the ice and cast shadows). Under snow the rock takes the darker 11 colours and the snow the lighter 11, and the edge of the snow is a pixel or two soft. The colours of ice and snow are those measured above; those of rock are our own, after the red-brown rock of the original. Our own: the outline, how the picture is made and that it is in smooth tones rather than in 16 colours, the colours of rock, that the three kinds are drawn as often, that a picture is never mirrored, and that a round under the Cavern never has a mountain. Whether the server draws a scanned mountain is decided apart from the sky and the weather (`drawScenery` in `shared/sim/weather.ts`).

### Ballistics

Measured with Trace Paths on and no wind: the trace of each shot was read from a screenshot and a parabola was fitted to it (fourteen shots, at angles of 39, 46 and 70 degrees and powers of 290–560; the fit was within about a pixel).

- A projectile flies a parabola: gravity is the only force when there is no wind and no air viscosity.
- **The speed is proportional to the power**, at every angle that was tried. With the default gravity of 0.2 pixels a step squared, the speed is 0.0200 pixels a step for each unit of power at 640x480, and 0.0110 at 360x480.
- **The speed depends on the graphics mode, the gravity does not.** The speed for a unit of power is the width of the screen divided by 32,000, within the accuracy of the measurement (640 / 32,000 = 0.0200; 360 / 32,000 = 0.0113). So the same power carries a shot further across a wider screen: at full power and 45 degrees, 3.1 widths of the screen at 640x480 but 1.7 at 360x480. The same game is a different game in each graphics mode. Measured again since ("Wind"): this is the speed sideways. Upwards a shot is as fast at 360x480 as at 640x480, so it stays in the air as long and goes as far across the screen there, and what differs between the modes is how hard the wind is against it.
- The angle in the status bar is the angle of the turret from the horizon in degrees, and the pixels are square in the calculation.
- A projectile that leaves the screen at the top or the side is still followed, and comes back (Borders Extend).

SCORCH takes 640x480 as its reference: a pixel of the original is two pixels of the 1280 wide playing field, and a shot at full power and 45 degrees flies 3.125 widths of the field. How long a step of the original takes was not measured, because it depends on the Firing Delay setting and on the speed of the computer; SCORCH chooses it so that a shot across the whole field at 45 degrees is in the air for three seconds (`shared/sim/shots.ts`).

### Wind

Measured with shots straight up (angle 90) at powers of 250–500, Trace Paths on, in two games with winds of 97 and 120 (nine shots; the fit was within a pixel):

- The wind is a constant push sideways on everything in the air: an acceleration, like gravity turned on its side. The trace of a shot straight up is a parabola lying on its side.
- At 640x480 the push is **0.0005 pixels a step squared for each unit of wind**. A wind of 400 pushes sideways as hard as gravity (0.2) pulls down, and the default Max. Wind of 200 half as hard.
- The game shows the wind in the top right corner as an arrow and a number, e.g. `◀ Wind: 97`.
- **The wind of a round is mostly light.** Fourteen new games with the default Max. Wind of 200 had winds of 30, 0, 42, 29, 22, 19, 46, 24, 9, 52, 98, 4, 34 and 8: 30 on average, half of them under 27, the strongest 98, eight to the right and five to the left. So Max. Wind is a ceiling that is rarely near, not the usual strength. SCORCH draws the wind so that it is the rarer the stronger it is, with an average of 0.15 times the strongest allowed (`drawWind` in `shared/sim/field.ts`); the exact rule of the original is not known. (`tools/original/windsample.py`)
- **Most winds are under a quarter of Max. Wind, and about one in eight is much stronger.** Forty more games with the default Max. Wind of 200, in the default graphics mode, each started anew and its wind read from the playing screen (`wnd1.py` and `wcrops.py` in the scratch of the measurement): 30, 27, 140, 17, 15, 46, 49, 31, 49, 30, 136, 42, 5, 140, 37, 22, 20, 45, 2, 20, 128, 1, 66, 18, 38, 11, 42, 47, 17, 6, 22, 21, 28, 27, 46, 45, 13, 21, 8 and 12, 21 of them to the right and 19 to the left. With the fourteen before, of 54 winds 47 were from 0 to 49, about as many at every strength there (a quarter of them under 13, half of them 22 or less, a quarter over 37), and seven were stronger: 52, 66, 98, 128, 136, 140 and 140. All 54: 36 on average, half of them under 28, five of 90 or more (9 in a hundred), four of 120 or more, and none over 140. Ten games with a Max. Wind of 300 had 27, 23, 75, 86, 122, 36, 9, 61, 50 and 44: again most under a quarter of it (75). How the strong ones are drawn was not found: seven are too few to tell.
- **Changing Wind moves the wind a few units after every shot.** In a game with it on, the wind before each of 26 shots was 19, 17, 18, 23, 18, 16, 18, 18, 22, 26, 25, 24, 25, 22, 24, 26, 30, 35, 36, 35, 37, 34, 32, 37, 39 and 38: each change was between -5 and 5, and the wind wandered rather than jumped. SCORCH changes it by a whole number from -5 to 5, any of them as often (`changeWind` in `shared/sim/field.ts`). (`tools/original/cwind.py`)
- **Over a long round Changing Wind can take the wind far.** One round of 70 shots with it on (`wnd2.py` in the scratch of the measurement; both players fired Baby Missiles away from each other): the wind before each shot was 7, 5, 10, 13, 13, 8, 13, 14, 19, 18, 22, 20, 18, 15, 12, 17, 12, 16, 18, 23, 25, 22, 27, 26, 26, 31, 26, 23, 28, 27, 32, 35, 31, 29, 31, 32, 35, 35, 31, 29, 25, 23, 24, 23, 28, 28, 33, 32, 33, 35, 30, 31, 27, 30, 35, 40, 44, 43, 40, 37, 40, 45, 49, 54, 57, 61, 63, 59, 55 and 59, to the left all the time. Every change was from -5 to 5 again, and nothing pulled the wind back to a light one: it went from 7 to 59 in 69 changes. The changes were not all as common: 15 of the 69 made the wind 5 stronger, where each other change came 4 to 6 times (with the 25 changes of the round before: 18 of 94 were 5 stronger, and 51 made the wind stronger against 38 that made it weaker). So in the original the wind of such a round seems to grow more than it falls. Two rounds are too few to say how, and SCORCH has not taken it: there every change is as common, and the wind is 18 away from where it started after 50 shots and 25 after 100, on average.
- **The push is as many pixels in every graphics mode, so the narrower the mode, the stronger the wind.** Measured at 360x480, the default mode, and for comparison the same way at 640x480 (`wnd3.py` and `wpush.py` in the scratch of the measurement): shots straight up with traces on, at powers of 320 and 380, in winds of 23 to 122 that were read from the screen; a flight under the gravity of 0.2 with a steady push sideways was fitted to each trace, within a pixel. At 360x480 the push for each unit of wind was 0.00051, 0.00052, 0.00055, 0.00049, 0.00051, 0.00051, 0.00051 and 0.00050 pixels a step squared in the eight shots that were in the air for 53 to 88 steps, and 0.00054 and 0.00051 in two at powers of 650 and 560 whose tops were above the screen; one short flight in a wind of 23 gave 0.00038. At 640x480 the same method gave 0.00051 in a wind of 36; three flights that the wind moved by 8 to 16 pixels only gave 0.00044, 0.00037 and 0.00046. So the push is 0.0005 pixels a step squared for each unit at 360x480 too.
- **At 360x480 a shot rises as fast as at 640x480, and only sideways is it slower.** The shots straight up rose at 6.36 to 6.37 pixels a step at a power of 320 and at 7.56 to 7.58 at 380 in both modes: 0.0199 for each unit of power. A shot at 38 degrees and a power of 710 at 360x480 went sideways at about 6.1 pixels a step, which is the 0.011 for each unit that was measured before ("Ballistics"), and upwards at about 8.6, which is the 0.020 of 640x480 (it ended on a hill before the top of its flight, so this one fit is rough). So a pixel of 360x480 is counted as a wide one: a shot flies as high and as far across the screen in both modes (the 1.7 widths of the screen that "Ballistics" gives for 360x480 took the shot to be slower upwards too), and stays in the air as long. The wind then moves it by as many pixels on a screen that has 360 of them and not 640. **Against the width of the screen, and against how far a shot flies, the wind is 640 / 360 = 1.8 times as strong at 360x480 as at 640x480**: a wind of 100 in the default mode of the original bends a shot as a wind of 178 does at 640x480, and in SCORCH.

**Strong winds in SCORCH (issue 48).** SCORCH takes the wind of 640x480: its field is that screen twice as large, and the push is scaled with it as the gravity is (`WIND_PER_UNIT` in `shared/sim/shots.ts`). So the wind of SCORCH is the weakest the original has in the modes that were measured, and a little over half of what the default mode has. Its draw gives a wind of 50 or more in 19 rounds of a hundred, of 90 or more in 5, of 120 or more in 2 and of 190 or more in one round of 580 at a Max. Wind of 200 (reckoned from 200,000 rounds drawn as a room draws them). The original had fewer winds from 50 to 89 than that (2 of 54) and more of 120 and over (4 of 54), and none over 140: with 54 winds that says that strong winds are not rarer in the original than in SCORCH, and no more than that. With Changing Wind the wind of SCORCH moves once after a shot, when the air has cleared, and not otherwise (`server/rooms.ts`); a round of a hundred shots reaches 90 at some time in 14 rounds of a hundred and 190 in one of 200. Nothing was found that makes SCORCH draw a strong wind more often than it means to: a wind of 90 is one round in twenty, and one of 190 is rare enough that the game that had it more likely had a higher Max. Wind, which goes up to 500. Nothing in the simulation was changed for the issue: the original is not weaker than SCORCH in its push, in its draw or in how its wind changes, so a milder wind would be a choice of our own.

**How far the wind takes a shot (reckoned, issue 48).** With the measured gravity, speed and push, on level ground, a shot that would come down half the width of the field away with no wind is taken sideways by this part of the width of the field (640x480, and so SCORCH; at 360x480 1.8 times as far):

| Angle | Wind 30 | Wind 90 | Wind 150 | Wind 190 |
| ----- | ------- | ------- | -------- | -------- |
| 45    | 4 %     | 11 %    | 19 %     | 24 %     |
| 60    | 6 %     | 19 %    | 32 %     | 41 %     |
| 75    | 14 %    | 42 %    | 70 %     | 89 %     |

Against a wind of 190 a shot at full power still reaches about two widths of the field (at 32 degrees), so a tank can always be reached; a strong wind makes the high shots of little use and asks for low, hard ones.

**The Max. Wind of a new room is 100 (our own value).** The original has 200, and a round near that strength was found hard to play (issue 48). Since the original is not milder in its push or its draw, SCORCH keeps both as measured and halves only what a new room starts with (`DEFAULT_MAX_WIND` in `shared/protocol.ts`): the winds of a round are then 15 on average and 45 or more in about one round in twenty. The host can still set it from 0 to 500, and 200 plays as the original at 640x480.

### Gravity

Measured with Baby Missiles at an angle of 60 degrees, Trace Paths on and no wind, at Gravities of 0.05, 0.1, 0.5, 1, 2, 5 and 10 (a game at each, with a shot by each player at a power of 150 to 1000; `grav.py` and `gfit.py` in the scratch of the measurement). The pull of a step was fitted to the trace of each shot, with the speed measured before ("Ballistics").

- **The Gravity is the speed a projectile gains downwards each step, in pixels**: 0.2 at the default, as measured before, and as much more or less as the setting says over its whole range.

| Gravity | Pull of a step, fitted |
| ------- | ---------------------- |
| 0.05    | 0.051, 0.052           |
| 0.1     | 0.099                  |
| 0.5     | 0.46, 0.48             |
| 1       | 0.96, 0.98             |
| 2       | 1.91, 1.97             |
| 5       | 4.7                    |
| 10      | 8.8, 9.3               |

- The traces at 2 and less fitted within about a pixel. At 5 and 10 a shot moves tens of pixels in a step and the trace is a few straight lines, so those fits are rough (3 to 7 pixels); nothing in them says the pull is not the setting there too.
- Not measured: whether the tanks and the dirt fall faster with more Gravity. The configuration has a delay of its own for the falling (`FALLING_DELAY`), and in SCORCH the fall of the tanks and of the dirt does not follow the Gravity.
- The manual gives the range as 0.05 to 10. SCORCH offers 0.05, 0.1, 0.2, 0.3, 0.5, 1, 2, 5 and 10: the steps are our own. The bombs of a Funky Bomb are thrown slower in a weak gravity and faster in a strong one, so that they rise as high and come down as far in every gravity, as measured ("The Funky Bomb").

### Play order

Measured with four players and Play Order at Random, each firing Tracers, which hurt nobody, turn after turn: whose turn it was each time was read from the colour of the name in the status bar, and where each tank stood from the screen (five games, six to nine turns in each; `order.py` in the scratch of the measurement).

- **The order stays for the round**: in every game the same four turns came again and again.
- **The turn passes from tank to tank from the left to the right**, and from the last on the right to the first on the left. So it was in all five games.
- **Who goes first is drawn**: the tank that began was the first from the left in two games, the second in one, the third in one and the fourth in one.
- So Random is as the Quick Start of the manual tells it (one is drawn to go first, and the play goes on from the left to the right), not as its list of the options does ("each turn the order is chosen randomly").
- Where the tank of a player stands is drawn for each game: the same player was at a different place from game to game.
- Not measured: Losers-First, Winners-First and Round-Robin, and what the order is in the rounds after the first.

SCORCH (`playOrder` in `shared/sim/order.ts`) does Random as measured. The other three are as the manual tells them: Losers-First is the ranking from the last to the best and Winners-First from the best to the last, and with Round-Robin the turn goes from the left to the right as with Random, but the one who begins is the first player in the first round, the second in the second and so on. The setting is for the classic mode: in the live mode there are no turns.

### Borders Extend

The manual: how far off the screen a projectile is tracked before it counts as a miss; at zero no missile ever returns to the screen, even if the wind would have brought it back.

Measured with Baby Missiles at an angle of 85 degrees and full power, Trace Paths on and no wind, with Borders Extend at 0, 75 and 2000 (a game at each, with a shot by each player; `edge.py` in the scratch of the measurement). Such a shot rises nearly a thousand pixels over the top of the screen.

- **The top of the screen is not such a border.** At every setting, 0 too, all six shots came back down and left their trace to where they landed, some 345 pixels aside of the tank. So the setting is about the sides: what goes over the top is always followed.
- Not measured: the sides themselves, which need a wind that brings a shot back. SCORCH takes the manual at its word there: a projectile is lost when it is further past a side than the setting, and at 0 as soon as it is past one.
- SCORCH has the range of the original, 0 to 10000 pixels of the original, and the lobby steps through 0, 25, 75, 150, 300, 1000 and 10000: the steps are our own.

### Air viscosity

Measured with Baby Missiles at angles of 45 to 75 degrees and powers of 300 to 1000, Trace Paths on and no wind, at Air Viscosities of 1, 2, 3, 5, 10, 15 and 20 (two games at most of the settings, each with a shot by each player; `visc.py` and `vfit.py` in the scratch of the measurement). A model was fitted to the trace of each shot, with the speed and the gravity measured before ("Ballistics") and only the start and the drag free:

- **Each step the speed is multiplied by a part that the viscosity sets**, in both directions, before gravity pulls. Every trace fitted within half a pixel; a drag that grows with the square of the speed fitted much worse. The shot loses its speed to the side and falls almost straight down at a slow speed that it does not pass, a few times slower the thicker the air.
- **The part lost in a step is viscosity / (viscosity + 36)**, i.e. the speed is divided by 1 + viscosity / 36:

| Viscosity | Lost in a step, measured | viscosity / (viscosity + 36) |
| --------- | ------------------------ | ---------------------------- |
| 1         | 0.020, 0.027             | 0.027                        |
| 2         | 0.052                    | 0.053                        |
| 3         | 0.078                    | 0.077                        |
| 5         | 0.124, 0.124, 0.125      | 0.122                        |
| 10        | 0.21 to 0.23             | 0.217                        |
| 15        | 0.294, 0.294             | 0.294                        |
| 20        | 0.364, 0.367             | 0.357                        |

- The 36 is our fit, not a number read from the game. Not measured: whether the drag of a step depends on the graphics mode, as the speed does.
- The manual says that Ballistic Guidance and some of the computer players do not correct for viscous air.

SCORCH does the same (`airKeeps` in `shared/sim/shots.ts`): over each step of its own, a projectile in the air keeps the part of its speed that the steps of the original in that time would leave. It slows down everything that flies by gravity. Ballistic Guidance does not correct for it, as in the original. Of the computer players, the Tosser corrects its aim from where its last shot landed, and so follows the air. The Spoiler and the Cyborg try their shots out in air with no viscosity, and the Shooter and the Poolshark do not count it either: none of them corrects for it, as the manual says of the Spoiler ("The computer players").

### Damage

Measured with Baby Missiles and Tanks Fall off, reading the energy of a tank from the status bar on its turn (Max is ten times the energy).

- **A Baby Missile that comes down on a tank destroys it**, at full energy: a tank that fired straight up at a power of 100 was destroyed by its own shot, and the round ended.
- **A Baby Missile that lands beside a tank takes part of its energy**: two such hits took 21 and 31 of the 100.
- A hit on a mountain 60 pixels or more from the tank took nothing.
- The crater of a Baby Missile at 640x480 is about 180 pixels of dirt when it hits a slope, which fits half a circle of a radius of 10: the blast radius of the equipment list is in pixels of the screen at this graphics mode.

SCORCH does not follow the first of these (`shared/sim/shots.ts`, `shared/weapons.ts`). Its damage falls evenly with the distance from the middle of the tank to nothing a blast radius away, which fits the one hit whose distance is known (see below), and each weapon has a most that it takes at the middle: 50 for a Baby Missile, 75 for a Missile, all 100 for the nukes. So a Baby Missile takes a few hits to destroy a tank, where in the original one that comes down on a tank destroys it. This is a choice for the sake of the game: with the damage of the original the weapon that everyone has no end of decided the rounds.

A later try to get the distance, with shots a degree off straight up (they come down a few pixels from the tank that fires them, with no wind), did not settle it. One clean hit took 37 of the energy with the middle of the crater about 7 pixels from the middle of the tank, which is less than the rule above gives (about 80) and close to a damage that falls evenly with the distance from the middle of the tank (33). Other hits did not fit either rule: the tanks stood on slopes and peaks, the shots fell past them into earlier craters, and Tanks Fall off did not seem to keep a tank from coming down. Level ground would make this measurable, but neither Flatten Peaks nor Bumpiness and Slope at 0 gave any.

### Falling

Measured with Riot Bombs and Heavy Riot Bombs, which take the dirt and do not hurt a tank: a tank fired one straight up at a power of 100, so that it came down on the tank and took the ground from under it. Where the tank was before and after was read from the screen, and its energy from the status bar on its next turn (five games, ten tanks; `tfall.py` in the scratch of the measurement).

- **A fall takes 2 of the energy for each pixel fallen**, with nothing left out for a short fall:

| Fell, pixels | Energy lost |
| ------------ | ----------- |
| 2            | 4           |
| 9            | 18          |
| 13           | 26          |
| 15           | 30          |
| 16           | 32, 32      |
| 32           | 64          |

- The fall of 2 pixels that took 4 shows that the bomb itself took nothing.
- **Tanks Fall off does not keep a tank from falling** in this version of the game (1.5): in two games with `FALLING_TANKS=Off` in the configuration all four tanks came down to the bottom of the crater, 15 or 16 pixels, and lost 2 for each pixel as with it on. The manual says that with it off the tanks do not fall when the ground is shot out from under them.
- Not measured: whether `DAMAGE_TANKS_ON_IMPACT=Off` changes this.

SCORCH takes the same: 2 for each pixel of the original (`FALL_DAMAGE` in `shared/sim/shots.ts`), for a fall with the ground and for one after a step with fuel. A parachute opens when the fall would take more than the safety threshold of the player, 5 by default, which is a fall of 3 pixels of the original or more. As in the original a player sets its parachutes deployed or passive and the threshold from 1 to 100: in SCORCH among the accessories on the phone and in the inventory of the bar, on the player's own turn with classic turns, and deployed or passive also with `p`. What the original does was not measured again for this: the range, the default and the rule are from its manual. SCORCH has no Tanks Fall setting, as the one of the original does nothing.

### Parachutes

Measured from videos of the game in 640x480 (`tools/original/capture.py`): both players bought parachutes and Heavy Riot Bombs, and the first fired one at a power of 5, so that it came down beside the tank and took the ground from under it. The same was done without parachutes. The frames were read one by one (seven runs with a fall, four with parachutes and three without, at `FALLING_DELAY` 10, 100 and 1000).

- **The parachute is seen**: a white (#ffffff) canopy with three lines, 17 pixels wide and 10 high, right above the body of the tank and centred on it. It hides the turret, of which only a few pixels show between the lines. This is all of it, the body of a tank of nine pixels under it (`#` is white):

```
......#####......
...###########...
.###############.
####....#....####
.#......#......#.
..#.....#.....#..
...#....#....#...
....#...#...#....
........#..#.....
........#.#......
```

- It is there at once, whole, in the frame in which the tank starts to fall, and gone in the frame in which the tank has landed: it does not open or fold in steps, and it does not sway.
- The tank stays where it was, in the air, until the blast is over and the dirt has come down; only then it falls, with or without a parachute.
- **A tank falls at a steady speed, and with a parachute at half of it.** At `FALLING_DELAY=1000` a tank fell 8 pixels in 3 frames without a parachute (33 and 40 pixels, in two runs) and 4 pixels in 3 frames with one (28 pixels); at 100, about 16 and 7 pixels a frame. Nothing speeds up on the way down. How fast that is in seconds was not measured: it depends on the setting and on the speed of the computer.
- Not measured: that a parachute takes all the damage of the fall and that one is used up (both are from the manual), the sound, and what is seen when a tank falls on another. In one run a parachute was seen on a tank at the bottom of the field that came down 2 pixels, which by the rule of the manual (a damage of 4 against a threshold of 5) should not open one: this was not looked into.

SCORCH draws a parachute of the same shape, a white canopy with three lines to the top of the tank, but smooth, as its tanks are drawn, and not in the pixels of the original (`drawParachute` in `client/components/Field.tsx`). It is 34 pixels wide and stands 20 over the body of the tank (`PARACHUTE_WIDTH`, `PARACHUTE_HEIGHT`): the 17 by 10 of the original at two pixels of the field for one of the original, as the shields are. A tank of SCORCH is 28 wide, more than the 18 that the 9 of the original would make, so the parachute is as large on the field as in the original and smaller against the tank: a little wider than the tank, where that of the original is nearly twice as wide. The turret is left out while the parachute is there. It is there for the whole fall and gone when the tank is down, with no steps between. The name, the energy bar and the arrow of the turn are lifted over the parachute, which the original does not have to do.

A tank under a parachute comes down at a steady speed and in twice the time of a fall without one (`PARACHUTE_SLOWER` and `fallSeconds` in `shared/sim/shots.ts`), which is the half speed of the original. A fall without a parachute still speeds up on the way down (`FALL_GRAVITY`), which is our own and not as measured here: in the original it is steady too. The server keeps the turn open for as long as the tank is shown coming down, as it does for a fall after a blast.

### Tank icons

Measured in issue 229 from recordings of the player setup and of the first frame of the field, in both graphics modes (640x480, whose pixels are square, and the default 360x480, whose pixels are 1.78 times as wide as high on the screen), with seven players of whom the last was a computer (`tools/original/tankicons.py`). The earlier measurement of the widths, by choosing each icon with the mouse (`tools/original/icons.py`), agrees with these. In the player setup the highlighted letter I steps the icon to the next one, and Tab makes the player a computer.

- **The icons are bitmaps of fixed size**, the same pixels in both graphics modes: on the field of 360x480 they look nearly twice as wide as on that of 640x480. The setup draws each in a black box of 12 by 12 pixels, in the colour of the player, with the barrel at about 60° to the right; the seventh is grayed (a grey box) for a human player in the shareware version and live for a computer.
- **On the field** the tank is the same bitmap with the barrel at the angle of its turret, a line one pixel wide and about 5 to 6 pixels long, and **the icon turns to face the way the barrel points**: with the barrel to the left it is drawn mirrored.
- **The wheels and the treads are grey** on the field, #797979 (121, 121, 121) for every player, while in the setup they are in the colour of the player. Their upper row is a row of wheels with a pixel of nothing between them, through which the sky shows, and the lower row the tread.
- By the manual an icon without wheels or treads is a fixed emplacement, which cannot buy or use fuel. Icons 1 and 2 are the two without grey on the field; the others all have it, icon 6 too.

| Icon (from the left) | Width | Height of the body | Looks (barrel to the right)                                                                 | SCORCH        |
| -------------------- | ----- | ------------------ | ------------------------------------------------------------------------------------------- | ------------- |
| 1                    | 9     | 5                  | A low, solid mound that widens downwards, with a small turret of 3 pixels on top: no wheels | Bunker        |
| 2                    | 9     | 4                  | A turret of 3 pixels on a base, with a leg to each side: no wheels                          | Hovercraft    |
| 3                    | 11    | 3, and 3 of mount  | A long flat hull of one row on 5 wheels, with a sloped gun mount at the back                | Armoured car  |
| 4                    | 9     | 4, and 3 of mount  | A hull of two rows on 4 wheels, with a sloped plate behind the barrel: a new player's icon  | Tank          |
| 5                    | 11    | 5                  | A long flat hull on 5 wheels, with a wide turret of 6 pixels on a neck of 3                 | Heavy tank    |
| 6                    | 7     | 5                  | A small gun: a bar on a post, one grey wheel, and a trail to the back down to the ground    | Half-track    |
| 7 (triple turret)    | 9     | 6                  | A hull that steps up to a turret at the back, on 4 wheels; one barrel, like the others      | Triple turret |

The heights are in pixels of the original, without the barrel; "mount" is what rises over the hull beside the barrel. The tallest is the Tank, 7 rows with its mount.

**Which of our types is which** was checked by the looks, the widths and what each can do, as our names and order are our own. Tank (the icon a new player has), Heavy tank and Armoured car (the two 11 pixels wide, on treads with a turret and on wheels with an open gun) and Triple turret are clear. The other three are the closest of what is left, and do not fit as well:

- The Bunker is icon 1, the solid mound without wheels, but that is 9 pixels wide, against the 7/9 of a tank that our Bunker has (`TANK_WIDTHS`). Icon 6, the only one 7 pixels wide, has a wheel, so in the original it can move.
- The Hovercraft is icon 2, as it has no wheels; but in the original it is a fixed emplacement, and our Hovercraft moves.
- The Half-track is icon 6, the small gun on a wheel, 7 pixels wide against the 9 of our Half-track.

So two of our widths look swapped against the original (the Bunker and the Half-track), and the original has two emplacements where we have one. These are changes of the simulation, to be decided on their own, and the trial page draws each picture in the box we have.

**Against our box.** Our box of a tank, 28 by 12 (`TANK_WIDTH`, `TANK_HEIGHT`), is 9 pixels of the original by 7 at the shape of the pixels of 360x480 (3.1 by 1.7 of ours each): the Tank of the original fits it exactly with its mount. The other icons are lower, so in our box their barrel would turn above them; in the original each barrel starts at the top of its own icon. The barrel of the original is about 5 to 6 pixels long, about half of our `TURRET_LENGTH` against the size of the tank, and it is one line on the triple turret too.

**No wreck.** A destroyed tank of the original has no picture of its own: it flickers in its colour and explodes, and then it is gone (see "Death explosions"). SCORCH draws a dark heap until the tank explodes, which is our own.

**SCORCH draws its tanks after these icons** (issue 229, `TANK_PLANS` and `drawTankBody` in `client/tanks.ts`), chosen from four ways on a trial page: each type in the outline of its icon, with the barrel to the right, filling the box of the type and turning, as the original does, to face the way the barrel points. Our own, and not as in the original:

- The outline is drawn smooth at the resolution of the screen: a stair of single pixels becomes a slope, and the corners of the long sides are rounded a little (`smooth`).
- It is lit from above, in shades of the colour of the player (`tankTones`): a light edge where the outline faces up, a darker one where it faces down, and the wheels and treads, each wheel with a hub, in the dark shade. The barrels are the tubes they were before.
- Where the original does not fit our box, the picture follows the box: the picture of each type is stretched to its height; the gun mount of the Armoured car is moved from the back to the middle and that of the Tank a pixel, so that the barrel turns over them as in the original; the Bunker is squeezed to its 7/9 and the Half-track stretched to its whole width.
- The triple turret keeps its three barrels, as its missiles leave from their tips.
- A destroyed tank is still a dark heap until it explodes.

The captures are not in the repository, as the icons are the original's, and the pictures are not its pixels: they are drawn from the outlines, at another resolution and in other colours.

SCORCH draws the treads and the wheels of a tank in a solid, darker shade of the colour of the tank (`darkPart` in `client/tanks.ts`). The shade (`DARK_PART`, 55 % of the light of the colour) is our own value: the original draws its wheels and treads in one grey for every player (above).

### Moving with fuel

Measured at 640x480 by buying Fuel Tanks in the shop and moving a tank with the Moving Control Panel (the key `f`, then the arrows), reading the fuel from the panel and the place of the tank from the screen after each press. The scripts are in the scratch of the measurement, not in `tools/original`: they are the shop and the in-game drivers of `icons.py` with a step loop added.

- **A purchase of Fuel Tank ($10,000) gives 100 units of fuel**: the ten Fuel Tanks of ten units of the equipment list. The status bar shows the units with a fuel can, and the panel `Fuel: 100`.
- **A press of an arrow moves the tank one pixel.** On level ground and downhill it takes one unit, also when the tank goes three pixels down in the step.
- **Uphill it takes one unit more for each pixel the tank climbs**: steps of three pixels up took four units each, again and again.
- **A step that would climb too high does nothing**: the tank stays, and no fuel is used (in one run the first press against a wall took a unit, the others none). Steps of 9, 38 and 45 pixels up were refused, steps of 3 were climbed: the limit is somewhere from 3 to 8 pixels, not measured more closely.
- **A step down of more than three pixels makes the tank slip**: steps of 4 and 5 pixels down did, steps of 3 did not. The tank slides on down the slope as long as the ground goes down, takes the damage of the fall, and the Moving Control Panel closes. A slide of 177 pixels down destroyed a tank of full energy.
- A tank stands on the highest dirt under its width: it went on level for as long as one column under it was still at its height, past the edge of a ledge.

SCORCH (`shared/sim/move.ts`) takes a step of a pixel of the original (2 of its own), one unit for it and one more for each pixel of the original climbed, refuses a step of more than three pixels of the original up, and makes a tank that goes down more than three slide on and fall, with the fall damage of a fall with the ground and a parachute when one is worth opening. The limit of three up is our own value inside the measured range, the same as that of slipping. As in the original, a tank of SCORCH stands on the highest ground under its width, when it moves and when the ground goes from under it (`standBelow` in `shared/sim/terrain.ts`): it rides over a dip narrower than itself, and falls only when the ground under all of it is gone. A slide happens at once in the simulation; the screen shows the tank sliding along the ground (`SLIDE_SPEED`, our own value) and falling where the ground drops. On uneven ground the screen draws a tank down on the lowest ground under it, at most half its height lower than where it stands (`SINK_MOST`, our own value), so that it does not seem to hover; what hits it is still where it stands. In the original fuel can only be used in the classic mode; SCORCH lets a tank move in the live mode too, at most 20 pixels of the original a second (`MOVE_INTERVAL`, our own value).

### Dirt weapons

Measured at 640x480 with no wind, firing a Ton of Dirt, a Dirt Ball and a Dirt Clod and grabbing the screen about every 50 to 80 ms (`dirt.py` in the scratch of the measurement, built on the shop and in-game drivers of `icons.py`).

- **There is no explosion.** Where the projectile lands, a whole ball of dirt is there in the next frame, in one go: it does not grow, and nothing like fire is drawn. The ball is of a speckled dirt colour.
- **The ball is of the radius of the equipment list**: about 70 pixels for the Ton of Dirt, 35 for the Dirt Ball and 20 for the Dirt Clod.
- **What of the ball has nothing under it falls a moment later, all at once**: for the Ton of Dirt about 150 ms (three frames) after the ball came. The part that rests on dirt stays round, as a dome.
- A tank in the ball is buried, not harmed, and is still drawn over the dirt.

SCORCH draws no explosion for a dirt weapon (`showsExplosion` in `client/components/Field.tsx`), adds the ball at once, and lets what hangs fall `DIRT_HOLD` (150 ms, the measured value) later (`shared/sim/shots.ts`).

### Rollers

Measured at 640x480 with no wind and Firing Delay 400 (to slow the game down), on generated hills (`MTN_PERCENT=0`), grabbing the screen about every 28 ms and finding the roller as the pixels that differ from the frames before it (`dirt.py` and `track.py` in the scratch of the measurement). The steps of the original were counted from the flight of the same shot: a parabola fitted to it, with the gravity of 0.2 pixels a step squared, gave 25.7 steps a second in each of three shots.

- **A roller rolls at an even pace**, from where it lands to where it explodes: it does not speed up down a long slope. Counting a pixel sideways and a pixel down alike, it goes about 1.6 pixels a step on level ground and 1.8 down slopes (gentle and steep); a Heavy Roller goes as fast as a Roller.
- **It rolls downhill from where it lands**, also when it came from the other side, and goes on along level ground the way it was going.
- **It never rolls up**: it explodes where the ground ahead of it rises, even by a pixel. So it explodes at the foot of a slope, not on the far side of a valley.
- It explodes when it reaches a tank, as the manual says.

SCORCH rolls a roller at 1.7 pixels of the original a step (`ROLLER_SPEED`), a pixel down taking as long as one sideways, downhill from where it lands and on along level ground, and explodes it where the ground ahead rises above the lowest it has been on by more than one of its own pixels (half a pixel of the original, which its ground is drawn in). How long it rolls at most (`ROLLER_TIME`, 20 s) is our own value: only level ground between walls that throw it back could keep it rolling for ever.

### Napalm

Measured in the same way as the rollers (Firing Delay 400, about 26 steps a second, frames every 30 ms), with Napalm on two steep slopes and Hot Napalm once, finding the fire as the red and yellow pixels that were not there before it landed (`fire.py` in the scratch of the measurement).

- **Napalm spills all at once.** In the first frame after it lands, about 30 ms, it already lies all the way down the slope and in the hollow at its foot: a thin yellow film on the slope and a pool below. It does not flow down visibly.
- **The flames rise in about 0.15 to 0.25 s** over all of it, and then stand still.
- **They go out at once about 0.9 s after it landed** (0.95 and 0.83 s for Napalm, about 0.9 s for Hot Napalm), and leave the dirt they burned on blackened.

- **How much there is**: in the two shots of Napalm, its pool and film covered 281 and 122 pixels of the original once it had spilled (counted by its colour in the frame with the most fire).
- **What it takes from a tank it lands on**: with a Lazy Boy steering it onto the tank of the other player (`nap.py`, read from the most power of that tank on its turn), Napalm took 39 of the energy of a tank on a slope and destroyed a tank in a hollow, twice; Hot Napalm took 98 from a tank on the top of a hill and 99 from another.
- The flames stand about 13 to 21 pixels of the original over a pool, and lower over the film on a slope.

SCORCH has as much Napalm as the middle of the measured amounts: 800 of its pixels, 200 of the original (`amount` in `shared/weapons.ts`). Hot Napalm has 1,300, as much more than Napalm as before; how much there is of it was not measured. What they take from a tank is less than in the original (at most 60 and 100, by how deep they lie on it), and stays so: the measurement only shows that the original is not milder. SCORCH spills all of its Napalm in one step and burns it for 0.9 s (`BURN_TIME` in `shared/sim/shots.ts`), as the original. How the fire looks is our own (issue 244, chosen on a trial page among four looks as "Embers"; `client/components/flames.ts`): the burning liquid is drawn as deep as it lies, with a bright top, and over it stand two rows of tongues of flame, white-hot at the foot and red and see-through at the tips, that flicker, lean and now and then lick upwards. The flames rise in the first 0.2 s, as measured, stand over the liquid about 10 + 5·√depth pixels of SCORCH (`lowFlame`): about 9 pixels of the original over a film and 15 to 18 over a deep pool, within the 13 to 21 that were measured, up to about 20 as they flicker. Where the original's flames stand still and go out at once, ours flicker, die down and cool to dull red from 0.54 s on (`fireStrength`), and are out at 0.9 s. Sparks fly up from the fire, it throws a soft glow on the dirt and the air, and dark smoke rises from it and drifts on for 0.9 s after it is out (`LINGER`): the turn does not wait for the smoke. Hot Napalm stands as high, and burns yellow and white with a faint blue foot. With less motion asked for (`prefers-reduced-motion`) the tongues only breathe, and there are no sparks and no smoke. All of it follows from the fire as the server tells it and the time since, so it is the same on every screen. Before this, the flames stood from the dirt under the pool about twice as high as the original's over a pool (34 pixels of the original at the middle of a crater, up to 40; Hot Napalm 51, up to 59), measured with the game's own spilling.

**The blackened dirt**, measured with Napalm fired twice in the same game (`CLOCK` in `tools/original/capture.py`), once onto a steep slope and once into a hollow, by the pixels of the dirt that had changed once the fire was out:

- The dirt is darkened in five shades of its own colour: five sixths of it, four sixths and so on down to a sixth, about as many pixels of each. They are mixed at random, pixel by pixel, with some of the pixels left as they were: a speckle.
- It is a band along the ground the Napalm lay on: on a steep slope the whole side of the slope, a few pixels into the dirt, and at the bottom of the hollow, under the pool, only a thin line, mostly a pixel. Most of the pixels at the surface are darkened, and fewer deeper in: of the pixels just under the surface about four of five, 10 pixels down (on the slope, straight down) about two of five, and few past 15.
- There are gaps in the band on the slope, where the film of fire had gaps.
- Not measured: what becomes of a mark when the dirt it is in falls or is blown away, and how Hot Napalm differs.

SCORCH blackens every pixel of dirt within 3 pixels of the original of the Napalm (`SCORCH_REACH` in `shared/sim/terrain.ts`, 6 of its pixels), also beside it, so the side of a slope beside a pool is burnt down from its top, and keeps the marks in the field (`burnt`, changed by `scorch`). They are drawn in the five shades that were measured, or left as they were (`burntShade` in `client/components/Field.tsx`, which gives each pixel the same look on every device). How they are mixed is our own (issue 275): the dirt is charred in patches at the pixels of the field, not speckled a pixel of the original at a time; as measured, nearly all of it is darkened at the surface and less deeper in, about half at the depth of a mark (`SCORCH_REACH`), and it is darkest at the surface and lighter deeper in. Also our own: the band is even along the ground, with no gaps, and as deep everywhere; the marks are made when the Napalm spills, so they are seen under the flames, where in the original they are seen when the flames are gone; and a mark goes with the dirt it is in, falling with it and blown away with it.

### Diggers

Measured in the same way as the rollers (Firing Delay 400, frames every 30 ms), with one Baby Digger, one Digger and one Heavy Digger, counting the pixels of dirt that became sky (`dug.py` in the scratch of the measurement).

- **A digger eats twisting tunnels**, not straight ones: narrow passages, a pixel or two wide, that wander this way and that and branch, so that what is dug looks like a cave. They spread mostly the way the digger came, over about 100 pixels (Baby Digger and Digger) to 150 (Heavy Digger).
- **It is quick**: all of the tunnels are there in about a tenth of a second, in three or four frames.
- **About 0.1 s later the dirt above the tunnels falls**, all at once.
- The dirt dug out was about 1,700 pixels for the Baby Digger, 3,100 for the Digger and 3,700 for the Heavy Digger.
- How many heads dig, and how each of them turns, cannot be told from the frames.

SCORCH sends heads into the dirt the way the digger came, a pixel of the original at a step in one of eight ways, each turning by an eighth of a turn to the left or to the right at a step by chance (`walkShot` and `DIG_TURN` in `shared/sim/shots.ts`), and eats a tunnel two pixels of the original wide (the `radius` of the digger) where they go. All of it takes `DIG_TIME` (0.1 s), and the dirt above falls `DIG_HOLD` (0.1 s) later, as measured. How many heads (1, 5 and 7) and how many steps each takes (800, 380 and 380) are our own values, chosen so that about as much dirt is dug out as in the original, over about as wide an area.

### Sandhogs

Measured in the same way as the diggers (Firing Delay 400, frames every 30 ms, `hog.py` in the scratch of the measurement), with two Baby Sandhogs, two Sandhogs and two Heavy Sandhogs; one of the Sandhogs came down beside its own tank and destroyed it, and was not counted.

- **Several heads dig at once**, from where the sandhog came down. They set off downwards, straight down or down to a side.
- **The tunnels are straight pieces**, from about 10 to 50 pixels long, in the eight directions of the compass, that turn by an eighth or a quarter of a turn. They cross each other and spread over 300 to 400 pixels across and down to about 300 pixels deep. A tunnel is a line a pixel wide with small knots along it, so that it looks dotted.
- **The tunnels keep under the ground**: none comes out into the air.
- **Charges go off along the tunnels**, small round explosions about as large as the radius of the weapon in the list, drawn as dotted circles: about 10 of a Baby Sandhog, 14 of a Sandhog and 22 to 28 of a Heavy Sandhog.
- **It is quick**: a Baby Sandhog and a Sandhog are done in about 0.2 s, a Heavy Sandhog in about 0.45 s. The dirt above falls all at once 0.2 to 0.3 s later.
- The dirt dug out was about 7,300 pixels for a Baby Sandhog and for a Sandhog, and 14,000 to 16,500 for a Heavy Sandhog.
- How many heads dig and where exactly each charge goes off cannot be told from the frames.

SCORCH sends heads into the dirt as with a digger (`walkShot` in `shared/sim/shots.ts`), a pixel of the original at a step, which go straight for 10 to 50 steps (`SANDHOG_RUN`) and then turn by an eighth or a quarter of a turn by chance. A head that would come out of the ground turns back down into it; through tunnels and caves it goes on. Each head sets off its charges at even distances along its tunnel, the last at its end, and one that reaches a tank goes off there. A charge is an explosion of the radius of the weapon, which a shield does not stop, as before. The heads dig `SANDHOG_PACE` (25) pixels of the original a step, so that a Baby Sandhog and a Sandhog are done in about 0.27 s and a Heavy Sandhog in about 0.4 s, and the dirt falls `SANDHOG_HOLD` (0.25 s) later. Our own values, chosen to match the counts above: the number of heads (5, 7 and 8), the length of each tunnel (400, 400 and 600 steps) and the charges of each head (2, 2 and 3). The tunnels are two pixels of the original wide and solid, and the charges solid circles: SCORCH does not draw them dotted. A sandhog that comes down on a tank goes off there as one charge, as before.

### The playing screen

Measured from screenshots of the original in 640x480 with the status bar on, each sky set in the settings (`SKY`) and five rounds of Random (`colors.py`, `more.py`, `sun.py` and `stars.py` in the scratch of the measurement). The field is 635 by 440 pixels, framed in light grey (#cbcbcb), and the status bar is above it.

- **The status bar** is a grey face (#b6b6b6) with a light edge (#dfdfdf, 2 pixels) at the top and a dark one (#3c3c3c, 2 pixels) at the bottom, with black text in two rows. The first row: `Power: 200 Angle: 40`, the tank of the player in its colour, and the icon and the name of the weapon with how many are left. The second row: `Max: 1000` (ten times the energy), then the batteries, the parachutes, the shield and its strength in per cent, the guidance, the contact trigger and the fuel, each with its icon; what the tank does not have is in a lighter grey.
- **Nothing is written over the tanks**: no names and no energy. Whose turn it is shows only in the status bar.
- **The wind** is written in the top right corner of the field in light blue (#a2a2ff), as `◀ Wind: 45` or `Wind: 45 ▶` with the arrow on the side it blows to, and `No Wind` when there is none. The dark edge around it, as around the names, is our own: the light blue of the original is lost on a light sky (#255).
- **The dirt is of one flat colour** for a round, drawn by chance: #d7d7be (pale), #9a6545 (brown), #51fb51 (green), #248e24 (dark green), #db9271 (salmon) or #92db71 (light green) were seen in about 30 rounds.
- **Scanned mountains** (`Percent Scanned Mountains`, 20 by default; it was 0 in the rounds above) take the place of the random land in some rounds: a photograph of a rocky or snowy mountain range (`ROCK*.MTN`, `ICE*.MTN`, `SNOW*.MTN`, 16-colour pictures), whose outline is the ground and whose picture is the dirt.
- **The skies**:
  - Plain: one dark blue, #24247d.
  - Shaded: pure blue (#0000ff) at the top, 4 lighter in red and green every 15.5 rows, to about #7575ff at the bottom.
  - Stars: #141428 with points of every grey from #1c1c1c to about #d0d0d0, 35 in a thousand pixels at the top and fewer down to about 9 at the bottom.
  - Stormy: blue from #20209a at the top, 4 darker every 49 rows, to #000079 at the bottom, under a band of cloud from black at the top edge, 8 lighter every 2 rows, down to its edge, which is a gentle wave 17 to 28 rows down with a crest or a hollow every 35 to 50 pixels (read from two screenshots; SCORCH draws a cloud of its own instead: see below).
  - Sunset: bands about 15.7 rows high, from #2c2c8a at the top through #7575ff (row 126), #ff5151 (row 282) and #ff962c (row 345) downwards, down to yellow at the bottom. Some sunsets have a yellow (#ffff00) sun of about 215 pixels' radius whose middle is at the middle of the bottom edge, and some do not: in screenshots of other rounds the bands go on to the bottom where the sun would be.
  - Cavern has a ceiling of dirt over a dark sky in the hue of the dirt, which changes how the field is made. Black is black, and Random never chose it.
- **Lightning** was measured in a game of two players under the Stormy sky with Hostile Environment on, recorded for four minutes at about 36 frames a second (`ltg.py` and `ltgz.py` in the scratch of the measurement). The sky is `SKY=Storm` in `SCORCH.CFG`: with `SKY=Stormy` the game drew another sky (a Sunset in the run that was tried). Seven strikes were caught:
  - The bolt is yellow, #ffff28 in every strike, and a pixel wide, with no glow.
  - It starts at the top edge of the field, in the cloud, as one line that keeps to one side for 10 to 45 rows, a pixel aside every 2 to 7 rows, and then turns. Lower down it frays into strands, two to four at a row and up to six in one strike, that run within about 25 pixels of each other, cross, and meet where it strikes. In the one bolt that was caught whole, 426 rows long, the strands began 0.4 of the way down.
  - It is drawn from the top down and erased from the top down, and it is short-lived: six of the strikes were in one frame only and one in two, which is under a tenth of a second at the speed of the emulator (DOSBox-X at 30000 cycles).
  - In five of the strikes the sky and the cloud were lighter for one or two frames as the bolt went: the top of the sky #6161db for #20209a and the top of the cloud #515151 for black, and less further down (#3030aa for #10108a at row 200). In the other two, of which only the top of the bolt was caught, no flash was seen.
  - Not measured: what a strike does to a tank or to the dirt, and what decides when and where it strikes.

SCORCH draws Plain, Shaded, Stars, Stormy and Sunset this way (`client/components/Scenery.ts`), drawn by chance for each round as before. The bands of the sunset under row 345 were read from a screenshot of another round, scaled, and go on the same way as ours. Half of our sunsets have the sun (`SUN_CHANCE`, our own value). The dirt colour is drawn from the seed of the round among the six (`dirtColor`): the five terrain palettes that the server draws (`earth`, `sand`, `grass`, `rock`, `snow`) are from before the colours were measured, and are not used for the colour, so that the protocol does not change. The look of the dirt is our own (issue 275, chosen on a trial page as "Grains and stones" among the dirt as it was, shading alone, and a stronger look), but its colours are the original's: the measured colour of the round, the other dirt colour that goes with it (the greens with each other: #51fb51 with #92db71, #248e24 and #92db71 with #51fb51; and #9a6545 with #db9271, #db9271 with #d7d7be, #d7d7be with #9a6545) and five and four sixths of the colour, the first two shades that Napalm darkens dirt to (see "Napalm"). The picture is at the pixels of the field, not of the original (`client/components/dirtTexture.ts`). Its colour wanders a little, at most about 7 %, over larger and smaller patches and from pixel to pixel, so that it is not flat. The pale, the brown, the salmon and the light green have single grains at random: 5 in a hundred of five sixths of the colour, 2 of the other colour and 1 of four sixths, and small stones, about one in three squares of 14 pixels, round, of the other colour or of five sixths of the colour, lit on the side of the light and with a soft dark rim where they sit. The greens were chosen on a second trial page, beside grass of short dark blades with stones, which looked like rain and pasted dots, and a dense lawn (`grassPixels`): the dark green (#248e24) is a short lawn with tufts of longer, bent blades fanning out of one root over a little shadow, each blade dark at its root and lit at its tip, some a little yellower and some bluer; the green (#51fb51) is moss of small round cushions close together, each lit from the upper left, with a few bright tips. Both are lighter and darker in large patches over a darker ground of their colour, in shades of their own colour only (lit towards white, darkened towards black), and moved so that their mean is the measured colour; the bright green cannot be lit much further, so its moss is as a whole a little darker. No stones lie on them. Before, the dirt was the measured colour with single pixels of the original in the same few colours. Shading was tried too (light from the sky's side on the slopes, a darker band under the surface, soft shadows in hollows), and left out: it looked like a bevel along the edge. The picture is drawn inside the outline of the dirt, so its edge stays sharp. The pattern comes from the place on the field and the seed of the round, so it is the same on every screen and does not move when the dirt is carved or falls. The top of the dirt is also our own: the original's is a staircase of whole pixels, and SCORCH slopes it from a column to the next by up to half a pixel of the original on each side (`SURFACE_SMOOTHING` in `client/components/Field.tsx`), softened where it goes between pixels. The steps of the skies are smoothed by choice, also our own (issue 234, chosen by comparing each sky as the original draws it beside smooth ways): the original draws Shaded, Sunset, Stormy and the Cavern in bands of whole colours, and SCORCH draws each as a smooth gradient through the same colours, the colour of each band at the middle of the band and the first and the last colour at the top and the bottom (`bandStops` in `client/components/Scenery.ts`). Between them the gradient is a curve that goes through every stop, never past one, and turns without a corner (`smoothStops`, a monotone cubic): where the bands are evenly spaced it is a straight line, as the bands are. The measured colours stay at their stops, and the tests pin them there. In the Cavern the curve is left the two bands beside the darkest one in the middle (`caveStops`), so that the cave turns from darkening to lightening over twice the height and no seam shows where it turns; those two bands are drawn up to 2 levels of a colour from what was measured. The gradients are not dithered: the browser already dithers a gradient on a canvas, and no banding was seen at 4K. The sun of a Sunset is in the place and of the size of the original's, but it looks real (see "The bodies of the sky" below). The sky is drawn once for a round and the size of the screen, to a layer of its own (`skyLayer` in `client/components/Field.tsx`), and not again when the dirt changes. Scanned mountains are drawn as under "Scanned mountains". The Cavern is drawn in the measured colours, smoothed as above (see "The Cavern"). The tanks keep their names and energy bars, which the original does not have, so that it can be seen at a glance whose tank is whose and how much energy the others have. The status bar of the online view and of single player has the look and the order of the first row, on one row where there is room; its buttons, which the original does not have, are grey buttons of the same face.

The bodies of the sky are our own (issues 276, 277 and 281, chosen among looks tried on pages of their own in PR 287 and, for the aurora, PR 291; `client/components/skyBodies.ts` and `aurora.ts`). They are only drawn: nothing in the game changes, and every screen draws the same from the seed of the round and the clock.

- **The sun** of a Sunset is where the original has it and as large, and in as many sunsets as before (`SUN_CHANCE`), but not the flat #ffff00 of the original: a white-gold core that darkens and reddens to orange at its edge, as a star does (limb darkening), with a thin warm rim. It is drawn into the sky layer.
- **The moon** is in some Stars rounds (`MOON_CHANCE`, 0.4, our own value), at a place from the seed, high enough that no land reaches it and left of the wind (13 to 23 hundredths of the height down, 12 to 64 hundredths of the width across), 15 rows of the original in radius. It is drawn from nothing, pixel by pixel (`moonPixels`): dark seas and bright highlands, craters whose rims cast shadows near the line between day and night but none at full moon, two young craters with bright rays, lit almost evenly to its edge as the moon is (after Lommel and Seeliger), and the faint earthshine on the night side of a crescent. Its face is the same in every round, as the real moon's is. Its phase is that of the real moon at noon (UTC) of the day (`moonPhaseOn`), never thinner than a tenth lit: so it stays the same through a game, every screen draws the same, and it changes from day to day. Around it a tight halo, and the stars near it dimmed, as in a bright sky. It is drawn into the sky layer.
- **Shooting stars** cross the Stars sky now and then (`meteorsAt`): in slots of 8 seconds of the clock, three in ten have them, so about one in 27 seconds; half of those are one, the others two to five that fly together from the same point of the sky, a second or so apart at most. Each takes 0.55 to 1.3 seconds and is 5 to 38 hundredths of the width long, mostly short. They start high (3 to 21 hundredths of the height down), fall at a slant and burn out above the highest land, so they never cross the tanks: a thin white streak with a tail that fades behind it, a glowing blue-white head and a faint warm glow along the tail. They are drawn on every frame. With `prefers-reduced-motion` none fly.
- **The aurora** is in two Stars rounds in ten (`AURORA_CHANCE`, our own value, fewer than have a moon; a round can have both), drawn after photographs of it. Two of the eight looks that were tried are in the game, from the seed (`auroraOf`): in two of three rounds with an aurora a broad soft arc across the whole sky, whitish green at its base, with fainter green-blue rays rising from part of it; in the others green curtains with pink and red between and over them. Its bands hang high in the sky, down to 60 hundredths of the height of the field, and wave and fold slowly; rays in them brighten and fade, waves of light run along them every few seconds and parts flare up now and then, and the whole of it breathes. A band is brightest at its base and fades up into the dark and softly out under its base, so there is no edge between it and the stars, and the stars show through it, as it is added to the light of the sky. The land is in front of it: it is cut along the surface of the dirt as it is drawn, so it comes down to the land with neither a gap nor a step. It is drawn on every frame into a small picture of 200 by 96 that is spread over the sky, so it is soft and cheap. It also lights the whole sky faintly green, most near the land, drawn into the sky layer. With `prefers-reduced-motion` it moves eight times slower (`SOFT_AURORA`).

The weather of the Stormy sky is our own (issue 243, chosen among other looks tried on a page of their own in PR 254, how it moves in issues 272 and 273, chosen the same way in PR 280, and the wet ground in issue 274, chosen in PR 283); only the blue of the sky and the light a strike adds to it are measured. All of it is only drawn: where, when and how hard lightning strikes is decided by the rules as before, and the protocol did not change.

- **The cloud** (`client/components/stormCloud.ts`) is made from the seed of the round, so it is the same on every screen: billows of many sizes that bulge from great ones, joined smoothly and roughened by noise, lit from below as a cloud over a storm is, darkest at the top. It is deeper than the measured band (it ends about 30 to 70 rows of the original down, for 17 to 28) and its edge is billows, not the measured wave. It is painted once for a round and the size of the screen. The original's cloud stands still; ours drifts slowly to the side the wind blows (`driftSpeed` in `client/components/storm.ts`): 2 rows of the original a second for a wind of 100 in a wind of up to 50, rising smoothly to 5 for a wind of 100 in a wind of 100 and more, and no faster than in a wind of 250, so that it crosses a large field in about five minutes in a light wind and in about two in a strong one. It wraps round, so the sky never empties: its billows, its top and its texture repeat across the width of the field, and its right edge goes on into its left without a seam. While the wind stays the same the cloud is where the seed and the clock put it, so every screen sees it in the same place; when the wind changes between shots, it eases to its new speed in a second or two (`followStorm`), so a screen that comes in after such a change may see it a little further along.
- **Flashes inside the cloud** light one of four places of it now and then, drifting with it, a pulse or two that fade in a third of a second, a few times a minute and never more than three times in a second (`cloudFlash` in `client/components/storm.ts`). They come from the clock and the seed, so every screen sees them at once.
- **Rain** is thin, faint streaks from under the cloud to the dirt, never into it, that slant with the wind and fall straight down with no wind (`rainLean`: 1/250 sideways for a row down for each point of wind, about 22 degrees in a wind of 100, and 0.7 at most, about 35 degrees); when the wind changes, the slant follows it in about half a second. It comes and goes in showers about a third of the time (`rainLevel`), and each shower is light, medium or heavy by chance (`showerStrength`, 50, 35 and 15 in a hundred), easing from one to the next. Light rain is a drizzle of a few short drops; medium rain adds as many again of longer, faster and a little clearer ones, and heavy rain twice as many again of the longest and clearest (`DROPS`), still faint enough not to hide the tanks and the shots. Each kind of drop keeps its speed, so no drop jumps when a shower grows or eases. It is drawn under the tanks and the shots, and is made from the clock and the seed, so nothing of it is kept.
- **The wet ground** (issue 274, `client/components/wetGround.ts`, chosen in PR 283 among eight looks on a trial page: darker bands, a sheen, the sky in it, a soaked fade and puddles beside the specks) is wholly our own: the original's dirt does not change in the rain. Drops tint pixels of the original on the top of the dirt bluish here and there, and each speck fades away slowly, to about a third in 12 seconds (`SPECK_FADE`), and is no longer drawn after about 40. Drops land on each pixel of the original of the top 0.008 times a second in full light rain and 0.05 times in full heavy rain (`SPECKS_LIGHT`, `SPECKS_HEAVY`), times how much it rains, so about a tenth of the surface is speckled in a light shower, nearly half in a heavy one, and none falls between the showers. A fresh speck is the blue (70, 110, 255) laid over the dirt at 95 in a hundred, and it fades in twelve shades. Where and when drops land comes from the seed of the round and the clock in ticks of a quarter of a second, so every screen sees the same specks, and one that comes in late sees those of the last 48 seconds. A speck keeps its column and is drawn on the top of the dirt there as it is now, so it follows craters, falling dirt and digging. Nothing moves, so it is the same with `prefers-reduced-motion`. It is drawn into a copy of the background, to which the new specks are added each tick and one of eight strips across the field is drawn anew to fade its specks, so a speck fades in steps of two seconds and no frame draws them all. Nothing in the simulation changes: no water collects, and the tanks, the shots and the dirt behave as before.
- **The bolt** (`drawBolt`) is a forked, jagged channel from the top of the field to where it strikes, with 7 to 11 branches that leave it downwards and end in the air, some forking again, in a near white core with a pale blue glow, not the measured yellow pixel. It is made from the place of the strike, so it is the same on every screen. A faint leader creeps down in 0.1 s, then a bright return stroke and one or two more flicker. It is still shown for `LIGHTNING_TIME`, 0.45 seconds as before, so that it can be seen where it struck.
- **The light of a strike** is the measured one: the sky lighter by 0x41 at the top and by 0x20 at row 200 of 440 (`STRIKE_LIGHT`), little further down, and the cloud lit where the bolt leaves it. It comes with the return stroke and flickers with it.
- With `prefers-reduced-motion` the cloud drifts at 0.4 of its speed (`SOFT_DRIFT`); the flashes are a dim, slow glow, half as often; the rain is half as dense and slower; the bolt does not flicker; and a strike lights the sky a fifth as much (`SOFT_LIGHT`), as the flash of a nuke is.

### The shop and its icons

Read from screenshots of the shop in 640x480, with a million of cash so that everything is offered (`shopi.py`, `shopi2.py` and `icons.py` in the scratch of the measurement).

- **The shop has two pages**, under the headings Weapons and Miscellaneous; Tab changes the page. A page shows 21 rows. The weapons are 32, so they have a second screen, which Page Down shows; Down and Up move the arrow only among the rows that are shown, and go around at the ends.
- **A row is a sunken box**, 20 pixels from one to the next, on the grey face (182, 182, 182): how many the player has, the icon, the name, and the price of a bundle written as `$10000/3`, with no comma. An arrow at the left edge points at the chosen row.
- **An icon is drawn in a cell of 15 by 13 pixels** between the count and the name. The largest are 11 by 11. Most are black; the nukes have red tips, the napalms are yellow and red, the rollers shades of grey, the riot weapons a dull red (162, 60, 60), the diggers, the sandhogs and the dirt weapons brown (154, 101, 69), the shields white and the ones that deflect purple (255, 93, 255).
- The order of the weapons: Baby Missile, Missile, Baby Nuke, Nuke, Leap Frog, Funky Bomb, MIRV, Death's Head, Napalm, Hot Napalm, Tracer, Smoke Tracer, Baby Roller, Roller, Heavy Roller, Riot Charge, Riot Blast, Riot Bomb, Heavy Riot Bomb, Baby Digger, Digger, Heavy Digger, Baby Sandhog, Sandhog, Heavy Sandhog, Dirt Clod, Dirt Ball, Ton of Dirt, Liquid Dirt, Dirt Charge, Plasma Blast, Laser. The Earth Disrupter was not among them, so it has no icon here.
- Not looked at: what the buttons Update and Inventory do, and selling.

SCORCH has the icons as they are there (`client/icons.ts`, 47 of them, each with its place in the cell so that they line up as in the original), and draws them in the shop, in the list of the weapons and on the button that opens it. The rows of the shop are in the form of the original, with a Sell and a Buy button on each for a finger, which the original has not. The order of the items in SCORCH is its own, from before the order of the original was read.

### Traces

Measured with Trace Paths on and no wind, a Digger and a Napalm fired at 60 degrees with a power of 300 (`trw.py` in the scratch of the measurement), and from the traces of the other measurements.

- **A trace is a dot in the colour of the tank for each step of the flight**: a line a pixel wide where the shot is slow, and dots apart where it is fast.
- **The trace ends where the shot lands.** The tunnels of a Digger and the fire of a Napalm leave no trace: only the flight to the ground does.
- A roller leaves no trace as it rolls. This is not measured here: it is as the owner of the project remembers the original, and it agrees with the trace ending where the shot lands.
- **The bombs that a Funky Bomb throws** leave traces of their own, measured with a Funky Bomb at 60 degrees and a power of 500: lines a pixel wide in a pale blue (`#7979ff`), whoever fired. They stay in the air while the other bombs still fly and while the explosions pulse, and they are gone, all of them, when the next player aims; the red trace of the shot itself is still there then. Just when they are taken away was not caught: SCORCH takes them away when the last explosion is over.
- **The explosions of a Funky Bomb** are solid balls with bands 4 pixels wide, through which waves of colour run outwards: each wave rises from black to its full colour in steps of a fifth (20, 40, 60, 80 and 100 per cent) and falls back the same way, with the full colour and the black two bands wide. The next wave is of another hue: the one ball that was followed went through orange (`#ff8228`), magenta (`#ff00ff`), red (`#ff3030`) and pink (`#ff0079`), and the balls beside it were at other places of the waves at the same time. A pure red (`#ff0000`) was seen in other balls too. How fast the waves run was not measured.
- The trail of a Smoke Tracer is drawn as any other trace: a line a pixel of the original wide, in the colour of the tank. That the original draws it a pixel wide is as the owner of the project remembers it (issue 258), and agrees with the other traces; neither its width nor its colour was measured, so the colour of the tank is our own.
- The warheads that a MIRV or a Death's Head throws on when it hits before it has split leave traces in the colour of the tank ("A MIRV that hits before it has split").

SCORCH is told where a projectile is every three steps of its flight, so it draws the trace as a thin line through those places (`traceLook` in `client/components/Field.tsx`). The server tells what has landed and digs, rolls, spills or pours with `landed`, and its path is not traced. The bombs of a Funky Bomb have their pale blue traces, which stay until the last of their explosions is over (`sweepPartTraces`), or until the last ball starts (`dropPartTraces`), as measured. The balls of the bombs do not blow away the traces of the bombs, which reach where the bombs came down, and the explosions pulse in the measured colours (`FUNKY_COLORS`), four hues in turn, at a pace of our own.

### Walls

Measured with Trace Paths on and no wind, a shot at power 900–1000 for each wall at a time, steep enough to reach the top or a side of the screen (`wall.py` and `dots.py` in the scratch of the measurement). The dots of the trace are a step of the flight apart, so the speed before and after a bounce can be read from their spacing. The setting is `ELASTIC` in the settings file, with the values None, Concrete, Padded, Rubber, Spring, Wrap-around, Random and Erratic.

- **The edge of the field is drawn in the colour of the walls**, as the manual says, in these shades: None grey (203, 203, 203), Concrete white, Padded green (93, 255, 93), Rubber (255, 93, 255), which the manual calls red, Spring cyan (93, 255, 255) and Wrap-around yellow (255, 255, 93). The line is a pixel wide, on the left, the right and the top.
- **Concrete stops a shot**: the trace ends at the wall.
- **Rubber throws a shot back as fast as it came**: across the wall the speed turns back, along it nothing changes (15.8 pixels a step sideways before and after a side; 18 up and 18 down at the top).
- **Padded throws it back at half the speed**: across the wall the speed halves, along it nothing changes (11 pixels a step sideways before a side and 5.5 after; 16 up before the top and 8 down after, in two shots).
- **Spring throws it back faster**: across the wall a third faster (14 pixels a step sideways before a side and 18.5 after), but along the wall the shot was slower after it (12 up before, 8 after); at the top too it came down faster than it went up, and slower along. The rule could not be told from the few shots that reached a wall cleanly.
- Random and Erratic were not measured: the manual says that Random picks one of the walls at the start of each round and Erratic before each shot.

SCORCH has all the walls (`walls` in the settings). Concrete makes a projectile go off where it reaches a side or the top; what rolls or tunnels goes off there as it is, and a roller goes off at the edge. Rubber, Padded and Spring turn back the speed across the wall, times 1, 0.5 and 1.3 (`WALL_BOUNCE` in `shared/sim/shots.ts`), and leave the speed along it as it is: that Spring slows a shot along the wall is not done. A roller turns back at the edge of each of them. Random and Erratic draw any of the six walls, as often each, from the random generator of the round: Random at the start of each round, Erratic also whenever the air has cleared after a shot. The edge of the field is drawn in the measured colours. Its line is 2 pixels of the canvas, half of it outside the field, up to the height of Full HD; on a larger canvas it grows in whole steps with the height, 4 pixels at 4K and 8 at 8K, so that it is as easy to see there (our own value).

### Guidance

The manual (`SCORCH.DOC`, "Guidance Systems"): a guidance system is chosen for the next shot on the Tank Control Panel or with `g`, and the choice goes back to none after the shot, so that one is not used up by mistake. All but Heat Guidance need a target: after the shot is fired a box "Choose Target" asks for it, a number key for a tank (counted from the left) or a click anywhere on the field, and a tank chosen by its number is aimed at the middle of its base. A weapon that a guidance system cannot steer (MIRV, Death's Head, Riot Charge, Riot Blast, Plasma Blast) is fired without it, and it is not used up.

Measured with Trace Paths on and no wind, two human players who both bought the same guidance system, one shot each run (`guide.py`, `path.py` and `trace.py` in the scratch of the measurement). The terrain was random each time.

- **The box "Choose Target"** is at the top of the field after the space bar, and the shot leaves when the number is pressed.
- **Heat Guidance**: the arc of the shot bends into a straight line to the tank of the other player when the shot comes near it: in one shot the line began about 45 pixels from the tank, in another a shot that came down 53 pixels from the middle of the tank was not steered and landed beside it.
- **Horz Guidance**: a shot that came down past its target, on the far side of it, turned at the height of the target and flew level back to it, as fast as it was falling (about 40 pixels a frame of the screenshots), and the target was destroyed. The line was level within a few pixels.
- **Vert Guidance**: a shot that flew over its target turned straight down at the x of the target and hit it, at a steady speed (42 pixels a frame).
- **Lazy Boy**: the whole way was drawn at once, in less than one frame (about 35 ms): it flies a straight line to the target from the start, and where a hill is in the way it climbs its side, hugging the dirt, and goes on in a straight line from the top. The target was destroyed in all four shots, also from behind a hill much higher than both tanks.
- **Ballistic Guidance**: in all four shots the shooter's own tank was destroyed at once; each time a hill higher than the tanks was between them. The manual says that when the angle or the most power makes the shot impossible, it "will become confused and fire at whatever power it feels like". Why it did so in these shots was not found out.

SCORCH has all five (`shared/accessories.ts`; the steering in `shared/sim/shots.ts`). The player chooses the guidance system beside the weapon, and the target by tapping the name of an opponent (a list in the bar of an online game), before firing; G goes through them as in the original. Where the player has the field on the page, in an online game and in single player, the target can also be any point of the field, as in the original: a click or a tap on the field chooses that point (see "A point as the target" below). The choice goes back to none after each shot, and the guidance system is used up only by a weapon it can steer. Heat Guidance steers to the nearest tank of another player that the shot comes within 50 pixels of the original (`HEAT_RANGE`, between the two measurements); Horz Guidance when the shot comes level with the middle of the target, the way to the target; Vert Guidance when it is over the target, only from above. From then on the shot flies straight to the middle of the tank at the speed it had, at least `GUIDED_LEAST` (our own value), without gravity or wind. The Lazy Boy flies at `LAZY_SPEED` (our own value, so that it can be seen on its way), climbs up what is in its way and goes off on what is right under it. Ballistic Guidance sets the power that hits the middle of the target at the angle of the turret, with gravity and the wind and through anything in the way, and everyone sees the power it chose; when no power up to the most the tank has does it, the shot goes as the player aimed it, which is our own choice. Our own rules: a guided shot that a Force Shield throws back or a Mag Deflector or Super Mag pushes loses its guidance, a shot whose target is destroyed flies on as any other (Heat Guidance looks for another tank), and the bombs of a Funky Bomb and the leaps of a Leap Frog are not guided.

**A point as the target.** In the original the target can be chosen with a click anywhere on the field (the manual, above). As the issue of this feature tells of the original (GitHub issue 93), the guidance system then does its best to make the weapon explode there, a Lazy Boy "explodes exactly where you click", and a right click takes the nearest tank. Nothing of this was measured: all of what follows but the Lazy Boy going off exactly at the point is our own.

- **Choosing it.** While a guidance system that needs a target is chosen, a click or a tap on the field chooses the point under it, in whole pixels of the field, before the shot and not after it; another click moves it. The point is marked on the field with a cross in a ring, which only the player sees, and the list of the targets tells it ("Point 640, 200"). A name in the list takes the target back to a tank, and the first line of the list, "None", to no target; choosing no guidance system or another one forgets it, as does the shot. The right click of the original is not done: a tank is chosen by its name.
- **On the phone of a hotseat game** only a tank can be the target: the phone does not show the field, and no view was built for pointing at it there.
- **Steering to it.** Each guidance system steers to the point as it does to the middle of a tank: Horz Guidance when the shot comes level with the point, Vert Guidance when it is over the point, only from above, and the Lazy Boy from the start, over what is in the way; Ballistic Guidance sets the power whose flight passes the point as near as it has to pass the middle of a tank of the usual width. A point is never gone, as a tank can be. Heat Guidance has no target and no point.
- **At the point** the projectile goes off, as on anything it lands on, also in the air: a step of the flight that would take it past the point ends at the point. That is so with every guidance system that steers, not only the Lazy Boy. A weapon that does its work on or in the ground (a roller, a digger, a sandhog, liquid dirt, napalm) does not go off in the air: it is let go at the point, without its guidance, and comes down from there.
- **A point under the ground** is not reached: the projectile goes off on the dirt over it, where a Lazy Boy comes along the ground and digs in when the point is nearly straight under it.

### The sizes of the explosions

Measured from 14 rounds with a weapon fired at power 100 at each Scale (`expl.py`, `xsize.py` and `xsheet.py` in the scratch of the measurement), recorded at about 30 frames a second; the radius was read from the width of the drawn ball and of the crater, in pixels of the screen at 640x480.

- **At Normal the explosions are of the radius of the list of the manual.** A Missile digs a crater 41 pixels wide (radius 20), a Baby Nuke a ball and a crater of radius about 40, a Nuke about 74, each warhead of a Death's Head about 36. The ball that is drawn is as large as the crater it leaves.
- **Medium makes them twice as large, and Large three times**: a Missile 40 at Medium and about 58 at Large, a Baby Nuke about 79 and 118, a Nuke about 222 at Large, which nearly fills the screen. That is why a Death's Head fired up at Large blows away nearly everything.
- **The bombs of a Funky Bomb** are of different sizes, radii from about 12 to 24 at Normal. In the round measured they did not fly far: they fell within about 30 pixels of where it hit, into the hole it made. How far they fly is measured since ("The Funky Bomb").
- **How long**: the plasma ball of a Nuke grows for about 1.2 seconds, stays until about 2.7 s and is gone at about 3.1 s; that of a Baby Nuke is gone at about 2.4 s.
- At Medium and Large the nukes were drawn as balls shading from red to black, like the other explosions, and not as plasma. Read from the recordings of a Baby Nuke at Medium and at Large and of a Nuke at Large (`xball.py` in the scratch of the measurement): the ball is rings of pure red in twenty shades, from black to #ff0000 (#000000, #0c0000, #180000, #240000, #340000, #410000, #4d0000, #5d0000, #690000, #750000, #860000, #920000, #9e0000, #ae0000, #ba0000, #c70000, #d70000, #e30000, #ef0000, #ff0000). A ring is about a twentieth of the radius of the full ball wide, and as wide while the ball grows: 4 pixels in a Baby Nuke at Medium, 6 at Large, and 11 to 14 in a Nuke at Large. From ring to ring the shades rise to the full red and fall back to black, each of the two 2 rings wide, and they run outwards through the ball: in the Baby Nuke at Medium the bright middle came back after about 0.6 seconds. The ball is solid until it is gone, which was after about 1 second for the Baby Nuke at Medium. A Missile at Medium was drawn the same way, in rings 2 to 3 pixels wide. The Plasma Blast was not measured at Medium and Large.
- A Death's Head that hit a hill on its way up still split: its nine warheads went off in a cluster there. Measured since ("A MIRV that hits before it has split").

SCORCH has the Scale setting (`scale`: Normal, Medium, Large) and makes every explosion, its crater and how far it hurts, 1, 2 or 3 times the radius of the weapon (`SCALE_FACTORS` in `shared/sim/shots.ts`); the charges reach as much further. The bombs of a Funky Bomb are of radii 12 to 24 (six tenths to a fifth more of the 20 of the weapon). A Baby Nuke and a Nuke are a ball of plasma only at Normal: at Medium and Large they are a solid ball of bands, a twentieth of the radius wide, which run outwards at the pace that was measured, 15 ms a band (`RED_PACE` in `client/components/blasts.ts`). The Plasma Blast stays plasma at every Scale. How they are drawn is in "The look of the explosions" below. Not changed: how long the explosions last. The Leap Frog and the rollers could not be measured: their shots missed.

### The flash of a nuke

Measured for issue 237 with `tools/original/nukeflash.py`: a tank dropped the weapon beside itself, recorded at 70 frames a second, and the colour of the sky far from the hit was read in every frame from a second before the hit to 16 seconds after it. Twenty runs: a Baby Nuke and a Nuke at Normal, Medium and Large under the Plain sky, a Nuke at Normal under Shaded, Sunset, Stars, Stormy and Cavern and at Large under Shaded, a Death's Head under Plain, and under the Black sky a Missile at Normal and Medium, a Baby Nuke, a Nuke at Normal, Medium and Large and a Death's Head.

- **The original does not flash when a nuke goes off.** Under Plain, Shaded, Sunset, Stars, Stormy and Cavern, at every Scale that was tried, the sky and the dirt away from the ball did not change in any frame: no whitening, no lighter sky (as lightning gives it, "Lightning" under "The playing screen"), no light on the ground or the tanks. The ball itself starts small and red, with no white core.
- **The Black sky turns red at the first explosion of a round, and stays red.** In the frame in which the ball appears, the black sky becomes the bands of the Shaded sky in red: #ff0000 at the top and 4 more of green and blue in each band of 15.5 rows, #ff0404, #ff0808 … #ff7575 at the bottom. It was still red 16 seconds later, when the recordings ended; the dirt stayed black. It is so with a Missile as well as with the nukes, at Normal and at Medium, so it is not a flash of a nuke: it looks like the colours of the explosion being set into the colours of the sky, which the Black sky leaves black.
- **A Death's Head under the Black sky makes it flicker**: as its warheads go off, the sky changes between black and red 17 times in 0.86 seconds, about ten flashes a second over the whole sky, before it stays red.

SCORCH flashes for a Baby Nuke and a Nuke, which is our own (`client/components/nukeFlash.ts`, chosen among four looks tried on a page of their own in PR 240): the sky lights up from the top down, as the lightning of the original lights it, and the ground and the tanks near the blast catch the light, drawn under the tanks, the ball and the names. Our own in it: a single pulse that rises in 45 ms and is gone in 0.7 s, mostly in a third of a second, a Baby Nuke at six tenths of the light of a Nuke; the nukes that go off within 0.4 s of the first are one flash, and none comes again for 3 seconds, so a chain of nukes is one flash; a fifth as bright with `prefers-reduced-motion`. The Black sky stays black, as before: its turning red is not copied.

### The look of the explosions

What was measured of how the explosions of the original look is in "The sizes of the explosions", "The flash of a nuke", "The Funky Bomb" and "Death explosions": balls of rings of twenty reds from black to red that run outwards, a red and black plasma whose colours run, with no white core, that breaks up into shreds at its end, and the Funky Bomb's waves of four hues. The original draws them in solid rings of the colours of its palette.

SCORCH draws them in that style, smooth and lit (`client/components/blasts.ts`, chosen among three to five looks of each kind tried on a page of their own in PR 260, issue 257). What is our own:

- **Smooth.** The rings are blended from one to the next instead of stepped. The edge is soft only outside the ball: it is solid out to the edge of its crater, which the game cuts in columns a unit wide and so reaches up to 2 units past the radius (`CRATER_EDGE`), and a pixel of the screen more, so that no thin ring of the sky in the crater shows around it. The plasma is drawn from a finer picture (128 pixels across instead of the 96 large pixels of before) and smoothed.
- **A plain explosion** (a Baby Missile, a Missile, the warheads of a MIRV and of a Death's Head, the rollers, the Leap Frog, the sandhogs, a tank that goes up as a Missile) is the original's ball of the twenty measured reds, running outwards at the measured pace, with bands a twentieth of its radius wide, as a nuke's are at Medium. That a Missile at Normal is drawn so was not measured: only a Missile at Medium was. It has a faint red light around it, and fades in the last eighth of its time, where the original's stays solid until it is gone. Before this, SCORCH drew it as a ball of white, yellow and orange of its own.
- **A Baby Nuke, a Nuke, the Plasma Blast and the last ball of a Funky Bomb** are the plasma, hotter than the original's: its brightest veins run to orange, still with no white. When it goes off, a thin ring of the shock runs out to about its radius in 0.42 s (`SHOCK_TIME`), a red light lies around it on the field, and at its end it breaks into shreds in 0.35 s (`SHRED_TIME`), the edge first, as about 0.3 s was measured for the last ball of a Funky Bomb. Dark smoke rises from it after the ball is gone and thins over 2 seconds (`SMOKE_LINGER`). At Medium and Large a Baby Nuke and a Nuke are rings, as measured, but in the colours of fire from black through red and orange to a dull yellow, where the original's are pure red. The flash of a nuke ("The flash of a nuke") is as it was.
- **The balls of a Funky Bomb** are the measured waves of its four hues, blended, with a soft light in their colour; each ball is at a place of its own in the waves, as measured. The pace of the waves (60 ms a band) is our own, as before.
- **Not changed:** the radius of each ball, how long it is seen (`explosionTime`) and when it is at its largest (`EXPLOSION_GROWTH`), so the craters, the damage and when the next turn starts are as before. The smoke is drawn only from the explosions the screen already knows, and keeps no turn waiting. Everything comes from what the server tells of each explosion and the time since the screen learned of it, so every screen draws the same; the protocol did not change. The riot weapons, the diggers, the charges and the Earth Disrupter keep the look they had.
- **Less motion** (`prefers-reduced-motion`): no shock ring, the colours run six times slower (`CALM`), and the smoke thins where it is without climbing.
- **Frame rate**, measured with the game's own field in headless Chromium without a GPU with a MIRV, a Funky Bomb and four tanks that blow up one after another (a Missile, a Baby Nuke, a Funky Bomb and a Nuke): 60 frames a second at 4K (3840x2160) in all three, and on a phone-sized canvas (2532x1170) with the processor slowed four times 60 with the MIRV and the Funky Bomb and 59 with the chain, 6 frames of 532 over 20 ms where the look of before had 2 to 3. The light is laid over and not added (`lighter`), which costs too much at 4K where it is large.

### The Funky Bomb

Measured from about 20 Funky Bombs in 16 games at 640x480 with no wind, the default gravity and Trace Paths on, fired at 45 to 85 degrees and powers from 200 to 900 onto generated hills and onto level ground (`wfire.py`, `wpulse.py`, `wfit.py` and `wpfit.py` in the scratch of the measurement). The bombs were found by their pale blue traces. In seven of the games the emulator was stopped and let go in slices of a millisecond with a frame grabbed at each, which shows the bombs one at a time; in the others the traces were read from the frames together.

- **What happens, in order**: a ball of a radius of about 20 where it hits; then the bombs, thrown one after another from that place, each going off where it comes down (one thrown into a cliff goes off there); and, when their balls are gone, **a last large ball of red and black plasma at the place of the hit, of a radius of 40** (40.0 in each of the 19 that were measured).
- **How many bombs**: 6, 7, 5, 6, 7, 9 or 10, 7, 5, 10, 8 and 5 in the eleven that were counted. That is the five to ten of the manual.
- **All the bombs of one Funky Bomb rise as high, and how high depends only on how high on the screen it went off**: the lower, the higher they are thrown. The row of the screen where it hit and the rise of its bombs, in pixels (the field is the rows 138 to 578): 207 and 6, 304 and 31, 315 and 35, 319 and 36, 326 and 39, 329 and 40, 357 and 52, 378 and 62, 397 and 71, 422 and 84, 450 and 100, 462 and 107, 496 and 128, 497 and 129, 499 and 130, 531 and 151, 554 and 166, 576 and 182. With the gravity of 0.2 pixels a step squared that is a speed upwards of 0.0184 pixels a step for each row below row 113, within about 2 per cent: 8.55 pixels a step at the bottom of the field. Two bombs that hit at the same row with different powers threw as high: the speed of the shot does not matter.
- **Sideways each bomb has a speed of its own**, to the left or to the right with no order, up to 1.0 pixel a step (the fastest seen was 1.01). Of 66 bombs 23, 14, 16 and 13 were in the four quarters of that range, the slowest first: about as many at every speed, with a few more of the slow ones.
- So over level ground at the bottom of the field a bomb comes down up to about 85 pixels away, and high on a hill the bombs fall back into the hole. That is what the one round of "The sizes of the explosions" showed: its bomb went off high on a hill.
- **The last ball is an explosion of its size: it digs a crater of a radius of 40.** Read from the frames of eleven of those Funky Bombs (`fb1.py` in the scratch of the measurement): the dirt in the last frame before the ball and in the first frame after it were compared. In each of the eleven no dirt was left within 40 pixels of its middle. In the seven where the last frame before the ball was clear of the balls of the bombs, 322 to 1302 pixels of dirt were inside the ball and went with it, nearly all of it further than 20 pixels from the middle, where the first ball had not reached; in the three of them where no dirt fell afterwards, nothing further than 40.4 pixels from the middle had changed. The dirt above the crater falls when the ball is gone.
- **How long the last ball is seen**: about 2.1 seconds (1.9 to 2.35 in seven). It grows for about half a second, and at the end it breaks up into shreds in about 0.3 seconds. It starts as soon as the balls of the bombs are gone; the traces of the bombs go just before it.
- **What the last ball takes from a tank could not be told apart from the rest.** Tried in ten more games (`fdmg.py` and `fb2.py` in the scratch of the measurement): a tank dropped a Funky Bomb beside itself, with the aim worked out from the screen, and its energy was read from the status bar on its next turn. Eight tanks in all were inside the last ball, 10, 16, 20, 21, 23, 28, 30 and 35 pixels from its middle, and every one of them was destroyed, also the one 35 pixels away that stood at the bottom of the field and could not fall. But each time the first ball or the balls of the bombs had reached the tank too, or it had fallen 40 pixels with the crater, so nothing says how much of it the last ball did. Three tanks 100 pixels and more from the last ball lost nothing. A clean case needs a tank that the last ball reaches and no bomb does, on ground that the crater does not take; the bombs come down all around the hit, and no such case came.
- A Gravity of 2, 5 and 10 was tried in those games to make the bombs fall back where they were thrown from. They did not: they still came down tens of pixels from the hit, so they seem to be thrown the harder the stronger the gravity is. Not measured further.
- **The bombs are thrown one at a time, and each is up and down as fast as the machine can count it.** Measured from the sound, which the emulator records in the time of the game ("Sounds"; the frames of a moving screen are grabbed late, so the times above that were taken from frames are somewhat long). A bomb in flight is a burst of very fast clicks of the PC speaker and a ball is a run of tones, so the sound tells when each bomb leaves and lands. In every Funky Bomb that was heard a bomb left only when the ball of the one before it had grown: never two in the air. How long a bomb is in the air depends on the speed of the machine, which an ordinary shot does not (it takes 10.5 ms a step at 8,000 and 30,000 cycles of the emulator and about 13 ms at 3,000): at 3,000 cycles 15 to 112 ms (65 to 112 ms for a rise of 150 pixels, 15 to 54 ms for a rise of 43), at 8,000 cycles 5 to 7 ms, with a few of 20 to 34 ms, and at 30,000 cycles 1.4 to 2.3 ms. At 3,000 cycles that is 10 to 20 times as fast as an ordinary shot, step for step, and more on a faster machine.
- **From one bomb to the next**: 90 to 360 ms at 3,000 cycles (seven Funky Bombs of 7 to 10 bombs; the first bomb left about 0.2 seconds after the hit), 45 to 140 ms at 8,000 cycles (three), and 8 to 34 ms at 30,000 cycles (two; there the bursts are too short to be counted surely, and one recording had 13 of them). The ball of each bomb grows in that time, also as fast as the machine can, and the bombs are of different sizes, so the gaps look like chance. Whether there is a wait chosen by chance besides was not found: the gaps are explained without one.
- **After the last bomb** nothing is heard for 1.2 to 1.4 seconds at 8,000 and 30,000 cycles (1.3 to 2.3 at 3,000), while the balls are taken away, and then the last ball is heard for 2.0 seconds (1.98 to 2.00 in eight, at every speed: this one is timed by the clock).
- Not measured: how the size of each bomb is chosen.

**Measured again, with many more bombs**, because the bombs of SCORCH looked too much alike: about 430 Funky Bombs with 2,790 bombs whose traces could be read, in the default graphics mode 360x480 (290 Funky Bombs, 1,770 bombs), at 640x480 (123 and 890) and at 320x200 (17 and 130), with the emulator at 3,000 cycles (`fk.py`, `fkread2.py`, `fkfinal.py`, `fkw.py` and `fkwalls2.py` in the scratch of the measurement). The screen was read about every 8 ms, and the moment each pixel turned pale blue was kept, so the trace of each bomb is the pixels that came in one burst. Winds from none to the strongest, gravities of 0.05, 0.2, 0.5 and 1, the walls None, Wrap-around, Rubber, Concrete and Spring, and the Scale Normal and Large were tried. A pixel is a pixel of the mode: at 360x480 one is 1.78 times as wide on the screen as at 640x480.

- **No bomb rose higher than the others of its Funky Bomb**: not one of the 2,790. About 83 per cent rose as high as the most of theirs, within a pixel; the others were lower, because they ran into the ground on their way up or because their trace ran along that of an earlier bomb and showed only a part. The rise follows the row of the screen as above, in both modes of 480 rows and in every gravity: 182 pixels from row 576 in each, and fitted speeds of 0.0182 to 0.0189 pixels a step for each row below row 106 to 118. Different Funky Bombs do rise differently, from 3 to 182 pixels, by how low they go off.
- **Sideways the most is a pixel of the mode a step in both modes of 480 rows.** Of the bombs whose whole arc was seen away from the sides of the screen, the fastest went at 1.04 pixels a step at 640x480 (288 bombs) and, of 700 at 360x480, all but five at 1.05 or less; those five were read as 1.08 to 1.41 on rises of 25 to 34 pixels, where a pixel of error is several per cent and the place of the hit was not sure. In the four quarters of the range, the slowest first: 200, 205, 174 and 121 at 360x480, and 95, 59, 81 and 53 at 640x480. To the left 498 and to the right 472.
- **So the bombs come down in as many pixels in both modes, and that is 1.78 times as large a part of the screen in the default mode**: the furthest that the trace of any bomb came from the hit was 82 pixels at 360x480, which is 23 per cent of the width of the screen, and 79 pixels at 640x480, 12 per cent (half of the bombs within 22 pixels, nine in ten within 57). The explosions are drawn by the size of the screen and not by pixels (a ball is as many rows tall in both modes, and at 360x480 about half as many pixels wide), so in the default mode the bombs come down nearly twice as far apart against the balls.
- **No bomb flew far.** In about 1,130 whole arcs away from the sides none went further than the pixel a step gives, and of the 2,200 bombs of the two modes whose place of the hit was sure none left a trace further than 82 pixels from it. If a rare far throw exists, it is rarer than about one bomb in 400 (three in the 1,130, the most that seeing none allows with a certainty of 95 per cent): fewer than one Funky Bomb in 50 would have one.
- **At 320x200** the bombs of a Funky Bomb at the bottom of the field rise 62 of the 200 rows, and sideways the fastest of 47 went at 1.6 pixels of that mode a step; the furthest trace ended 73 pixels from the hit, 23 per cent of the width. Not looked at further.
- **The wind does not push the bombs.** Of 388 bombs in winds from none to 128 (and a few in winds of 268 to 424), the 23 that an ordinary shot would have been pushed 50 to 120 pixels in the time they were in the air were off by a mean of 0.4 pixels from the symmetric arc (one of them read as 40, where the place of the hit was misread; the others from -6 to 3), and the 82 of the class of 20 to 50 pixels by a mean of -1.2. In a wind of 128 the bombs of a Funky Bomb with a rise of 169 came down 0 and 1 pixel from where they would with no wind, where a shot would have been pushed 108.
- **In every gravity the bombs rise as high and come down as far**: at a gravity of 0.05 (23 Funky Bombs), 0.5 (20) and 1 (20) the rise from a row was the same as at 0.2 (182 pixels from row 576 at 0.5 and at 1; 150 from row 530 at 0.05), and the fastest bomb sideways came down 1.04, 0.87 and 0.96 times as far as a pixel a step takes one at 0.2. So both speeds are in proportion to the square root of the gravity: at 1 the fastest sideways was 2.14 pixels a step, at 0.05 it was 0.52.
- **No bomb leaves the screen: beside a side they are thrown slower.** No trace of any bomb went past a side of the field, with any of the walls. A bomb that would pass the side is held back: its speed sideways is no more than what takes it to the side (to one pixel from it at 640x480, two at 360x480) in the time it takes to rise and then fall all the way to the bottom of the field. So from a hit at the bottom its top is half way to the side, and from a hit higher up it turns back well before the side. The tops that this rule gives fit those seen within a pixel or two in the Funky Bombs beside a side that were worked out (tops of 10.5, 17.5, 12.2, 20.6 and 19.3 by the rule and 11.0, 17.5, 12.5, 19.5 and 18.5 seen), and all the bombs of one Funky Bomb that are held back fly the same path. From a hit two to four pixels from the side the bombs toward it go straight up and down. Seen so with the walls None, Wrap-around and Rubber, and in one Funky Bomb with Concrete; with Spring and Padded no Funky Bomb went off near enough to a side.
- **The Scale** makes the balls larger and not the throws: with Large the six Funky Bombs that were read rose and spread as the others.
- Five to ten bombs as before. The reader counts fewer when two traces run together, so what it counted (3 to 10, most often 5 to 7) says only that there were never more than ten.

SCORCH throws them so (`funkyBombs`, `funkyCount`, `funkyUp` and `FUNKY_ASIDE` in `shared/sim/shots.ts`): five to ten bombs, each count as likely, all of them upwards at the measured speed for the height at which it went off, and sideways at any speed up to a pixel of the original a step, taken as a pixel of the default mode 360x480 (`FUNKY_MODE`): the field of SCORCH otherwise follows the 640 pixels of the mode in which most was measured, and there the same pixels are 1.78 times narrower against the screen and the explosions. Which of the two is followed is a choice of our own, and one number: with `FUNKY_MODE` at 1 the bombs come down as at 640x480. Both speeds follow the square root of the gravity, the wind does not push the bombs (`steer`), and a bomb beside a side of the field is thrown slower by the rule of the original, so none flies out (`FUNKY_INSIDE`); that rule is used with every kind of wall, also the two with which it was not seen. The height is counted from the bottom of the field: the field of SCORCH is lower than that of the original, so the speed never falls to nothing on it, and it is never less than 2 pixels of the original a step (`FUNKY_UP_LEAST`), which is our own value. The bombs are thrown one at a time, as measured: the first when the first ball has grown, and each of the others when the ball of the one before it has grown (or when that bomb has flown out of the field), so the gap from one to the next is the flight of a bomb and the growing of its ball, about 0.2 to 0.3 seconds. A bomb in the air flies the same path as any projectile, 24 times as fast (`FUNKY_PACE`, `funkyFlight`): 0.06 to 0.12 seconds, about what the original took at 3,000 cycles. That number is our own, as the original has none: there the time is that of the machine. Because a bomb is told at a few places on its way or at none, its trace is drawn as the way the simulation flies it, from where it was thrown, through the places it was told at, to where it went off (`funkyArc` in `client/components/Field.tsx`): only the speed sideways is not known, and it is the one that takes the bomb through those places. A bomb that hits the dirt over where it was thrown does so on its way up, often before it is ever told, and its trace is drawn when it goes off; with Tunneling the trace goes on into the dirt the bomb dug into, and a bomb that had to dig its way out of the dirt is followed from where it came out. What is chosen by chance is decided by where the bomb hit, so that the same shot always does the same. **The last large ball** is in (`FUNKY_LAST`, `isFunkyLast`): when the bombs have all gone off and their balls are gone, one more explosion goes off where the Funky Bomb hit, of twice the radius of the weapon (40 pixels of the original at Normal), with a crater of its size, as measured. As the crater shows that it is an explosion as the others, it takes from a tank what the other explosions of SCORCH take ("Damage"): the most of the weapon at the middle (75), evenly less to nothing at its edge, so a tank within 40 pixels of the original of the hit is hurt once more. That is a rule of our own, since what it takes in the original was not told apart, and it makes the Funky Bomb stronger than it was in SCORCH. It is drawn as a ball of plasma, as that of a Baby Nuke (`blastKind` in `client/components/blasts.ts`). Our own: it is shown for as long as the plasma of a Baby Nuke of its size is in SCORCH (1.6 seconds, where 2.1 was measured: SCORCH has not taken the times of the other explosions either); at the Scales Medium and Large, where it was not measured, it is as much larger as the other explosions and is drawn as the nukes are there; and a tank that goes up as a Funky Bomb ("Death explosions") has the last ball too, which was not looked for in the original.

### A MIRV that hits before it has split

The manual says of the MIRV: "If the warhead hits something before reaching apogee, it will not explode." Version 1.5 does otherwise. Measured from seven shots at 640x480 with no wind, three with a MIRV and four with a Death's Head, fired low (10 to 25 degrees, powers 500 to 900) into generated hills, so that the shot met a slope before the top of its flight (`wfire.py`, `wpulse.py` and `wmfit.py` in the scratch of the measurement):

- **It goes off where it hits as one warhead of its full size** (a radius of 20, or 35 for a Death's Head), **and the others fly on from there**: four of a MIRV, eight of a Death's Head. They go the way the shot was going, through the hole, under gravity, spread evenly in their speed sideways, and leave traces in the colour of the tank. Each goes off at its full size where it meets dirt.
- **Where they end up depends on the ground.** On a solid slope they went off in a cluster within 15 to 40 pixels of the hit. Where the first holes opened the way, the next warheads went through them and the explosions bored on in a chain the way the shot was going (two shots of a Death's Head). A Death's Head that only grazed a ridge threw its warheads over it, and they came down 150 to 250 pixels away in the valley behind.
- **They are thrown much slower than the shot came**, which was at 10 to 18 pixels a step. The speed sideways of the middle of them was about 0, 0.4, 1.6, 1.6, 3.8, 6.3 and 6.7 pixels a step in the seven shots, and what decides it was not found. The outermost went about 1.4 pixels a step faster and slower than the middle: the four of a MIRV 0.7 to 0.9 apart, the eight of a Death's Head 0.35 to 0.5 apart. The fits are rough, to about 0.3 pixels a step.
- A Death's Head fired at a power of 100 split in the ordinary way at the low top of its flight, just over its own tank, and the nine went off within about 40 pixels of each other. The Death's Head of "The sizes of the explosions" that "still split" on a hill may have been either.
- Under the Cavern sky a MIRV, a Death's Head and a Missile that flew into the ceiling of dirt were each gone with no explosion (one shot of each), so those shots tell nothing of the MIRV. A Nuke that was measured since went off on the ceiling as on any dirt (see "The Cavern"): those three may have tunnelled through it, or gone out through a hole, over the top of the field.
- Not measured: how the warheads spread when a MIRV splits at the top of its flight, and what a MIRV does when it hits a tank or a wall before it has split.

SCORCH does the same (`shared/sim/shots.ts`): a MIRV or a Death's Head that hits the ground or a tank before it has split goes off there as one warhead and throws the others on, out through its own explosion, the way it was going, the outermost 1.4 pixels of the original a step faster and slower sideways than the middle (`MIRV_THROWN_FAN`). Our own: they go on at the speed of the shot but at most 2.5 pixels of the original a step (`MIRV_THROWN_SPEED`), which is within what was measured; at a Concrete wall the MIRV goes off as one warhead; and it does the same on a tank as on the ground. A crater of SCORCH opens when its ball is at its largest, after the others have landed, so they go off in a cluster at the edge of the first one and do not bore on in a chain. How the warheads spread at the top of the flight is still our own value (`MIRV_SPREAD`, 0.75 pixels of the original a step between two of them).

### Death explosions

Measured from 27 rounds of two players in which a tank destroyed itself with a Missile fired at power 0 (`death.py` in the scratch of the measurement), recorded at about 30 frames a second from the moment of the hit; 21 of them showed the death clearly.

- **A destroyed tank does not explode at once.** Its turret spins and the tank flickers in its colour for about 1.2 seconds (1.2 to 1.35 s in the recordings), and then it explodes where it is. The round is over only after that.
- **It explodes in one of several ways, by chance.** Seen in the 21 deaths:
  - 5 times a red and black ball of plasma that grows, as that of a Baby Nuke (radius about 40 pixels of the original) 3 times, and larger, as that of a Nuke, twice;
  - 2 times a Funky Bomb: its bombs fly out of the tank in blue arcs and explode in rings of colour around it;
  - 3 times a beam of light, about 8 pixels wide, light blue and white and flickering, from the top of the field down through the tank, that burns a narrow shaft through the dirt to the bottom of the field with red sparks at its sides; it was still there when the recordings ended, after 1.9 seconds;
  - 2 times flames of Napalm at the tank, which leave a speckled patch of burnt dirt;
  - 2 times a burst of orange sparks that fly up and to the sides and burn rays of holes into the dirt, which then falls;
  - once a ball of speckled dirt;
  - once a plain crater of about the size of a Missile's;
  - 5 times nothing that could be seen: the tank was gone.
- The settings of the original have nothing for it.

What it does to the other tanks could not be seen in rounds of two players where the other tank was far away. SCORCH makes each way do what the weapon it looks like does (`DEATH_KINDS` in `shared/sim/shots.ts`), in the name of the player who destroyed the tank: a Baby Nuke, a Nuke, a Funky Bomb, Napalm and a Missile hurt the tanks they reach as those weapons do, so that a tank that is destroyed by one explodes in turn; the beam hurts the tanks it goes through as a Laser does, and burns the shaft; the sparks and the dirt hurt no one. Each way is drawn as often as it was seen, by chance but the same on every screen. A tank that is destroyed while a Funky Bomb is still going on waits for all of it, its bombs, its last ball and what they blow up, before its 1.2 seconds start (`stepShots`): our own rule, as the original was not looked at for it, so that the explosions of the tank and the last ball do not go off at once. The beam is shown for 2 seconds, our own value. As in the original, where the round is over only after the explosion, the next turn starts only when it is over: the beam and the flames of Napalm, whose ends the simulation does not otherwise see, keep the air from clearing for as long as they are shown (`seenFor` in `shared/sim/shots.ts`). The spinning turret is not shown: the tank is a wreck until it explodes. A tank that falls to pieces when it moves explodes in the same way.

### Auto Defense

The manual (`SCORCH.DOC`, "Auto Defense"): it lets a player enable any defence system of the tank each round before combat begins, that is, use the defensive functions of the Tank Control Panel; buying it once gives this for the rest of the game, so its cost is based on the number of rounds left. In the simultaneous mode it is the only way to have a shield.

Measured from the shop of the original, with a game of two players and $1,000,000 at the start, reading the price of Auto Defense before the first round (`autodef.py` in the scratch of the measurement):

| Rounds | Interest | Price   |
| ------ | -------- | ------- |
| 1      | 5 %      | $1,500  |
| 2      | 5 %      | $2,928  |
| 3      | 20 %     | $3,791  |
| 5      | 5 %      | $6,818  |
| 10     | 5 %      | $12,161 |
| 10     | 30 %     | $6,028  |
| 20     | 5 %      | $19,627 |
| 10     | 0 %      | $1,500  |

All but the last are $1,500 for each round that is left, each round after the first counted at what it is worth now with the interest, rounded down: $1,500 × (1 + 1/1.05 + 1/1.05² + …) for 5 %. With no interest the price is $1,500, not $15,000, however many rounds are left.

SCORCH asks the same (`autoDefensePrice` in `shared/economy.ts`), by the rounds of the game that are left when the shop is open, and buys it back at four fifths of what it costs then; Greedy scoring counts it at that too. As the manual says, SCORCH gives the owners a turn before combat begins, the Auto Defense turn at the start of each round: the field is shown with the tanks where they are, and each owner uses the defences of the tank then as on its own turn (a shield, lowering it, a battery, the parachutes and their threshold). The rest is our own, as every player has a device of its own: the owners act all at the same time, not one after another, as the shared keyboard of the original would need; a shield that one raises shows on the field at once, so the others can answer it; each owner says when it is done, and the turn ends when all are, or after 20 seconds (`DEFENSE_TIME`, our own value); only an owner who has a shield is in it, and one who has put up its last shield is done; a computer that owns it puts up its strongest shield at once, so the turn waits only for the humans; and the inventory of an owner opens by itself when the turn starts. A battery does nothing there, as a tank has all of its energy at the start of a round. Before the Auto Defense turn, the owner chose a shield in the shop, and one of it went up by itself.

In the original the keyboard is shared, and the inventory and the Tank Control Panel open only for the tank whose turn it is, so a shield or a battery is used on the player's own turn. SCORCH does the same in the classic mode: a shield cannot be put up just before the shot of another lands, which is what Auto Defense is for. In the live mode, which has no turns, they are used at any time.

### Tunneling

Measured with Baby Missiles fired nearly straight up, so that they came down in the dirt beside the tank, with Tunneling on and off and the shot slowed down with `FIRE_DELAY`, from the frames of the flight (`tunnel.py` and `depth.py` in the scratch of the measurement). The depth is where the middle of the crater is below the surface where the projectile went in, in pixels of the original:

| Power | Tunneling | Depth             |
| ----- | --------- | ----------------- |
| 320   | off       | 0, at the surface |
| 320   | on        | 6                 |
| 340   | on        | about 9           |
| 380   | on        | 12                |
| 600   | on        | 10                |
| 750   | on        | about 10          |
| 900   | on        | about 12          |

- **With Tunneling on a projectile goes on into the dirt** for a few frames before it explodes; with it off it explodes in the first frame it touches the dirt.
- **The depth is much the same however fast it comes**: about 10 pixels, at 2 to 3 pixels a step in the dirt, where in the air it went 5 to 15 pixels a step.
- Not measured: whether a slower shot burrows less (the shot at 320 went 6 pixels), what a projectile that comes out of a thin pile does, and which weapons burrow.

SCORCH does the same (`TUNNEL_DEPTH` and `TUNNEL_SPEED` in `shared/sim/shots.ts`): a projectile that lands in the dirt goes on into it the way it was going at 2.5 pixels of the original a step, and explodes once it has gone through 10 pixels of the original of dirt, or where it meets a tank or the bottom. Our own rules: one that comes out of the other side of a thin pile flies on as fast as it came; those that burrow are the Missiles, the Nukes, the MIRVs, the Leap Frog, the Funky Bomb and the Riot Bombs, which explode where they land, and not the weapons that do something else there (rollers, diggers, sandhogs, the dirt weapons, napalm); a projectile that a guidance system steers at a speed of its own explodes where it lands. Tunneling is on by default, as in the original.

**The Contact Trigger** makes the projectiles of a shot explode where they land, as with Tunneling off. In SCORCH it is armed for one shot, on the controller or with the minus key, and a shot uses one up only when it would burrow.

### Shields

Measured at 640x480 from two games, with each shield put up in turn on a tank on its own turn (`s` and `e` with the status bar on; `shield.py` and `shm.py` in the scratch of the measurement). The tank was 9 pixels wide.

| Shield        | Looks                                                              | Colour          |
| ------------- | ------------------------------------------------------------------ | --------------- |
| Mag Deflector | Two bars over the tank, no ring                                    | (255, 255, 93)  |
| Shield        | A ring 1 pixel thick, of a radius of 15                            | (255, 255, 255) |
| Force Shield  | The same ring                                                      | (255, 93, 255)  |
| Heavy Shield  | A ring 2 pixels thick: the ring of a Shield and the pixels outside | (255, 255, 255) |
| Super Mag     | The same thick ring                                                | (255, 215, 134) |

- **A ring is a whole circle with nothing inside it**: the sky shows through unchanged. Its middle is the middle of the bottom row of the tank, and it is 31 pixels across (the thick one 33). Its top row is 7 pixels long.
- **It is not seen over the dirt**: where the circle goes into the ground or a cliff beside the tank, only the part in the sky is there.
- **The bars of a Mag Deflector** are as wide as the tank: each is a row of pixels with its two ends a pixel lower, the upper one 5 pixels over the top of the tank and the lower one 2.
- Choosing no shield and engaging it takes the shield down. SCORCH has a button for it beside the accessories ("Lower shield", the message `lower`), when the player may use its accessories. That the shield that was taken down is not given back is our own choice: what the original does with it was not measured.
- **A projectile that hits a shield directly does not explode, and the shield loses a little**, as the manual says. Measured with a tank that had put its shield up and the other player steering a shot onto it with a Lazy Boy (`shlazy.py` in the scratch of the measurement), reading the status bar of the tank on its next turn, which shows the shield in per cent:

| Shield       | Hit by       | Shield after | Energy after |
| ------------ | ------------ | ------------ | ------------ |
| Shield       | Baby Missile | 90 %         | 100          |
| Shield       | Missile      | 90 %         | 100          |
| Shield       | Baby Nuke    | 90 %         | 100          |
| Shield       | Nuke         | 90 %, 90 %   | 100          |
| Heavy Shield | Baby Missile | 93 %         | 100          |
| Heavy Shield | Missile      | 93 %         | 100          |
| Heavy Shield | Nuke         | 93 %         | 100          |

- So the hit takes the same from the shield whatever the weapon: a tenth of a Shield and 7 hundredths of a Heavy Shield. No crater was left and the tank stayed where it was.
- In one more game the tank stood at the bottom of a narrow pit, where most of its ring was in the dirt: there the Nuke went off and destroyed the tank. It met the dirt before the shield.
- A tank that fired a Baby Missile straight up with its own Shield up was destroyed when it came down: what a shield does to the shot of its own tank was not settled by that one game.
- SCORCH stops what comes into the air under a shield, from outside its ring or up out of the dirt under it (`stepShots` in `shared/sim/shots.ts`). So a bomb that a Funky Bomb, a MIRV or a Leap Frog throws from where it went off beside a tank, or that comes up out of the dirt under the ring, is stopped as any other projectile. What is in that air already goes on. Our own rule: none of it was looked at in the original.
- **The ring of a Shield is ground to a roller**, as the manual says ("If a roller hits a shield, it will just roll off!"). Measured from videos of the game in 640x480 (`tools/original/capture.py`, the same game three times with the clock of DOS set, see "Running the original"): both tanks put their Shields up, and one fired a Baby Roller at the other at 80 degrees with a power of 699, 683 and 676, so that it came down 16 pixels uphill of the tank, on the top of its ring and on the far side of the ring. The frames were read one by one.

| Where the Baby Roller came down       | What it did                                                                                                                    | Shield after | Energy after |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------ | ------------ |
| On the slope, 16 pixels from the tank | Rolled 9 pixels down the slope to the ring and went off there, 15 pixels from the middle of the tank                           | 0 %          | 80           |
| On the top of the ring                | Rolled 9 pixels along the ring, towards the slope, and went off where the ring meets the ground, 16 pixels from the middle     | 0 %          | 82           |
| On the ring, 6 pixels past its top    | Rolled along the ring to its side, fell 26 pixels straight down to the ground, rolled 11 pixels on downhill and went off there | 100 %        | 100          |

- So a roller that comes down on the ring is not gone as another projectile is, and takes nothing from the shield: it follows the ring down as it follows a slope, a pixel or two a frame, falls to the ground from its side and rolls on. One that rolls to the ring along the ground does not reach the tank: the ring rises ahead of it there, which is a valley to a roller, and it goes off at the ring. An explosion of a Baby Roller that close broke the whole Shield and took a fifth of the energy of the tank, which then fell into the crater; how much of that was the fall was not told apart.
- Not measured: a roller on a Heavy Shield, and what the Force Shield, the Mag Deflector and the Super Mag do, to a roller or otherwise.
- Not measured here: the colours of a worn shield (SCORCH darkens the colour with the wear, `shieldShade`).

SCORCH draws them of the same shapes, sizes and colours (`shieldLook`, `shieldRing` and `deflectorBars` in `client/components/Field.tsx`), with nothing inside the ring and only where there is no dirt, but smooth, as its tanks are drawn, and not in the pixels of the original: our own. The line of a ring is as thick as a pixel of the original, 2 pixels of the field, or two of them for a thick ring, which grows outwards as the original grows it. The ring is drawn around a point 9 pixels over the bottom of the tank, a little over the middle of its body so that the tank sits low in it (`RING_MIDDLE`), not around the middle of its bottom as the simulation has it, and smaller, with its inside two pixels clear of the tip of the turret standing up (`RING_INSIDE`, 24.5 pixels from its middle against the 30 of `SHIELD_RADIUS`): the turret of a tank of SCORCH is longer against the shield than in the original and reached through a ring drawn where the simulation has it, and a ring large enough to clear it from there looked too large. So the top of the drawn ring is about where the shield of the simulation is, and its sides are several pixels inside it. That is only a look: what the shield stops does not change. The name and the energy bar over the tank are lifted over the ring, as clear of it as they are of the turret (`labelLift`). The bars of a Mag Deflector are lines of the same thickness, with their ends a pixel of the original lower, drawn 3 pixels higher than the pixels of the original would put them, so that they stand clear of the tank. The ring is also where a projectile meets the shield in the simulation: `SHIELD_RADIUS` is 30 pixels of the field, the 15 of the original, around the middle of the bottom of the tank (`shieldMiddle` in `shared/sim/field.ts`). Our own: a tank of SCORCH is larger against the field than that of the original (14 of its pixels wide, not 9), so the ring is nearer to the tank than in the original. A projectile of another tank that meets the ring of a Shield or a Heavy Shield in the sky is gone without exploding, and the shield loses the measured part of its full strength (`shieldHitCost` in `shared/sim/shots.ts`); where the ring is in the dirt, the dirt stops the projectile first and it goes off there. The shot of the tank itself goes through its shield, as before: our own.

### Scoring (first finding)

With the Standard scoring and no cash at start, the rankings after a round that a tank ended by destroying itself were: the survivor one win and $5,000, the one that destroyed itself no wins and $-1,500. So surviving a round is worth money, destroying oneself costs, and the money of a player can be negative.

A second try, with three and four players, got nothing: the keys of the script closed the rankings before the screenshot. The rankings stay on the screen until a key is pressed, so a measurement must stop pressing keys when the status bar cannot be read any more.

The same result came again in two more games of two players: $5,000 and one win for the survivor, $-1,500 for the one who destroyed itself. What a player gets for destroying another tank could not be measured then, as the aimed shots it needs kept ending in mountains; with the Lazy Boy it could (see "Scoring" below).

### Scoring

The manual (`SCORCH.DOC`, the Economics menu): Basic scoring "gives you points only for killing tanks and surviving a round", Standard "gives you less points for actually killing a tank, but gives you points every time you damage a tank or shield", and Greedy works as Standard, but the rankings at the end of each round are by the net worth of the tank: the cash and "the depreciated value of all weapons, etc." in stock.

Measured with no wind and Trace Paths off, each player having bought Lazy Boys, which hit their target every time: a round ended with a known shot, and the rankings that follow it were read (`score.py`, `rank3.py` and `rank4.py` in the scratch of the measurement). The rankings have a row for each player: its place, its name, the rounds it has won and an amount of money.

- **The amount in the rankings is the points of the game, not the cash.** A player who started with $20,000 and bought nothing was ranked with $0, and the one who had spent all its $20,000 on Lazy Boys with $6,000 after a kill, which was then its cash in the shop. So the points scored are paid as money, but the rankings show only what was scored, not what was given at the start, the interest or what was bought.
- **Standard**, two players: a kill of a whole tank and surviving paid $8,500 (twice), surviving alone $5,000 (three times before, when the other destroyed itself). With three players, surviving was $5,000 again, and a kill and destroying oneself afterwards $2,000. So the survivor gets $5,000 however many played, and a whole tank destroyed is worth $3,500 with its damage. How that is shared between the damage and the kill is not measured: it needs a hit that does not destroy a tank, and in the original a Baby Missile that hits destroys it.
- **Basic**: a kill is $4,000 (with two, three and four players; two kills $8,000), destroying oneself $-1,500, and surviving $2,000 with two players, $3,000 with three and $4,000 with four: $1,000 for each tank of the round.
- **Greedy**, two players: the one who had one Lazy Boy of two left after a kill was ranked with $16,500, its $8,500 and $8,000 for the Lazy Boy, and the other, with two Lazy Boys and no cash, with $16,000. So an item counts at four fifths of its price (a Lazy Boy is $20,000 for two), and the Baby Missiles, of which there is no end, count nothing.
- **The rankings go by the rounds won**, not by the amount: in a round of four players with Basic scoring, the survivor with one win and $4,000 was first and the one who destroyed two tanks and then itself second, with no win and $6,500. With Greedy scoring the manual says they go by the net worth; that was not seen to differ from the rounds won in the measured rounds.

SCORCH has the three (`scoring` in the settings, `shared/economy.ts`), and pays the points as money, as the original. Standard and Greedy: $5,000 for surviving, $20 for each point of energy taken from another tank or its shield and $1,500 more for destroying it, which makes the measured $3,500 for a whole tank (the share between the two is our own), and $15 off for each point taken from one's own tank, which makes the measured $1,500 for a whole tank. Basic: $4,000 for a kill, $1,500 off for destroying one's own tank, and $1,000 for each tank the round started with for surviving; nothing for damage. The standings show the points of each player and are ordered by the rounds won; with Greedy scoring they show the net worth, the money and four fifths of the price of everything the player has (what our shop pays for it), and are ordered by it, as the manual says. The winner of the game is the first of the standings, if no one is as high. In the shop the screen shows the money of each player instead, which is what can be spent. Players with as many wins are in the order they joined: how the original orders them is not measured.

### Sounds

The original makes its sounds with the PC speaker: a square wave of one pitch at a time. Measured for the flight tones, the Funky Bomb and the nuclear weapons only, at 640x480 with `SOUND=On`, by letting the emulator record what the game plays (`dx-capture /a` of dosbox-x, a WAV file in the time of the game; `wsnd3.py`, `snflight.py`, `snbombs.py` and `snballs.py` in the scratch of the measurement) and reading the pitch from the time between the edges of the wave. A recording through the sound driver of the host lost pieces and was not used for times. The frames grabbed beside the sound showed which weapon was fired and where it went.

- **Flight Sounds** is `FLY_SOUND` in the settings file, and its values are `Off`, `Pos` and `Vel`: by the manual the pitch follows the height or the speed. Both were measured. With `Off` a flight is silent but for a click as the shot is fired.
- **The flight tone at `Pos` follows how high the shot is above where it left**: 1,010 Hz as it leaves (1,005 to 1,025 in 20 shots fired from rows 174 to 561 of the screen, so the height of the tank does not matter), and 7.94 Hz more for each pixel it rises (7.9 to 8.4 in 21 shots, the widest for short flights that rose little, from the pitch at the top against the rise read from the trace; the highest was 2,777 Hz, 221 pixels up). It comes down the same way, to 1,010 Hz at the height it left from, and goes on down as evenly below it: 564 Hz at 55 pixels below, and in a longer fall on along the same curve in time to about 80 Hz, which by that line is 117 pixels below (the height was not read from a frame there). After that, where the line would cross nothing, the speaker jumps between 650 and 1,300 Hz until the shot lands (two shots that fell 190 pixels and more).
- **The flight tone at `Vel` follows the whole speed of the shot**: 1,010 Hz where it stands still, and 74 Hz more for each pixel a step that it moves (`snvel.sh` and `snvelfit.py` in the scratch of the measurement; Missiles with no wind). Straight up at powers 300 and 700 the tone fell evenly to 1,009 and 1,011 Hz at the top and rose again as evenly as the shot fell; lines through the two halves reach 1,456 and 2,076 Hz where the shot left, 74 and 76 Hz for each pixel a step of its speed, which was 6 and 14. At 60 degrees and power 500 the tone fell only to 1,373 Hz at the top, where the shot still moved 5 pixels a step sideways: 73 Hz for each. So it is the whole speed, and not only how fast the shot rises or falls. A shot at 45 degrees and power 800 that hit the land after 0.12 seconds was heard at 2,184 Hz, where 74 Hz a pixel gives 2,194. Of the ten shots fired five gave no tone to read (the second shot of a game was silent in four runs, and one hit the land at once); the highest speed heard was 16 pixels a step.
- **When a Missile goes off** the tone stays at its last pitch for about 0.15 seconds, and nothing else is heard: a Missile has no sound of an explosion.
- **A Baby Nuke and a Nuke growl**: when the tone ends, the speaker goes back and forth between 200 Hz and 100 Hz (a period of 133 Hz between them), in stretches that grow from a hundredth of a second to 70 ms in the first second. A Baby Nuke was heard for 1.97 seconds and a Nuke for 2.5 (one shot of each).
- **The first ball of a Funky Bomb, and the ball of each of its bombs**, is a run of pitches with no order, from 150 to 3,000 Hz (half of them between 1,100 and 2,400), each held a little longer than the one before: 2 to 4 ms at first and 15 to 40 ms at the end at 3,000 cycles of the emulator, for the 80 to 340 ms that the ball grows. On a faster machine the ball grows faster and has fewer pitches (4 to 14 of them at 8,000 cycles).
- **A bomb of a Funky Bomb in flight** is a burst of very fast clicks: the pitch shoots up from about 1,500 Hz past what can be heard (the recording shows 20 kHz and more, which is as far as it can show) and comes down again as the bomb lands, with a dip on the way for about every 30 pixels that the bomb rises: two sweeps in 27 ms for a rise of 43 pixels, five in 82 ms for a rise of 150. It looks like the flight tone counted for a bomb that moves many pixels between two sounds, but that was not shown. It is as long as the flight of the bomb ("The Funky Bomb").
- **The bursts and the balls of a Funky Bomb are heard with `FLY_SOUND=Off` too** (one Funky Bomb): they are sounds of the weapon and not of Flight Sounds.
- **The last ball of a Funky Bomb** growls as a Baby Nuke does, for 2.0 seconds.
- Not measured: the sounds of the other weapons, of firing, of a tank that falls or is destroyed, of the shields and of the dirt.

SCORCH makes its sounds in the browser (`client/sound/effects.ts`, PLAN.md 3.7), and those not named here are all its own. After the measurements:

- **The flight tone** (`flightPitch` and `leftFrom` in `client/sound/events.ts`) is a square wave of 1,010 Hz where the shot left, the top of the tank that fired it, and 7.94 Hz higher for each pixel of the original that the highest projectile is above that, as much lower below. Our own: it stays at 75 Hz for a shot far below and at 6,000 Hz for one far above, where the original jumps or was not measured; it is a setting of the device, off until it is turned on.
- **The flight tone by the speed** (`speedPitch` in `events.ts`), as `Vel` of the original: 1,010 Hz and 74 Hz higher for each pixel of the original a step that the fastest projectile moves, by its whole speed. The speed is read from where the projectile is told to be, 50 ms apart, so a shot is heard from its second telling on. Our own: the same limits of 75 and 6,000 Hz; a move of more than 40 pixels of the original a step, which is a shot through a wall to the other side, is not taken as a speed; and in a single player round that is hurried, when only computers are left, the shots move four times as far between tellings and their tone is higher by as much. The switch of the flight sounds steps through off, by the height and by the speed (Off, Pos and Vel).
- **The volume** (`client/sound/mixer.ts`, issue 270) is our own: the original has the Sound switch only, and the loudness of a PC speaker is not set by the game. Its four steps (Quiet −6 dB, Desktop 0, TV +10 dB, Loud +15 dB), the louder default when casting to a TV and the limiter at −2 dBFS are ours, chosen from what was measured of the game's own sounds and not of the original (PLAN.md 3.7).
- **The music** (`client/sound/music.ts`, PLAN.md 3.7) is all our own, and so is when it plays, which was not measured from the original: among it, that the music of the end of a game (a victory, a defeat or a draw) is played once and the title music then fades in (issue 246).
- **A bomb of a Funky Bomb** chirps as it is thrown, for as long as it flies, with a sweep for each 30 pixels of the original it rises (`chirp` in `events.ts` and in `effects.ts`). The pitches of the sweep are our own, from 1,500 to 9,000 Hz: the original goes above what can be heard. As in the original it belongs to the effects, and is heard with the flight tone off.
- **A ball of a Funky Bomb** is heard as pitches with no order from 150 to 3,000 Hz, each held longer than the one before, from 4 to 26 ms, while the ball grows (`funkyBall`). **The last ball** has the sound that a Baby Nuke has in SCORCH, for as long as that ball is shown, which is 1.6 seconds and not 2.0: in the original it growls as a Baby Nuke does, and so it does here, with the growl of our own.
- Our own still: the explosions of the other weapons have a sound, where a Missile of the original has none (a crack, a body of noise, a rumble over a deep tone, debris and a short tail of echoes, larger the larger the explosion), and the growl of a Baby Nuke and a Nuke is the older one of SCORCH, lower than the measured one, with a crack before it and a roar, embers and a tail under it. A shot and a heavy missile are fired with a crack, a thump and a whoosh, with a tail; these are our own too.

## To be measured

The manual does not give these, and the simulation needs them. They are measured by running the game, and the results are added to this file.

**Before phase 1**

- The damage of an explosion by the distance from the tank, for each weapon of phase 1. The energy before and after a hit can be read; what is missing is a good enough place for the explosion. The dotted trace ends several pixels short, and a circle fitted to the crater is thrown off by the traces drawn over the dirt. Next: traces off, and the circle fitted only to the dirt that went.
- How the weapons of phase 4 behave. SCORCH has its own values for all of this: how far and how high a Leap Frog leaps, how wide the wedges of the Riot Charge and the Riot Blast are (30 and 40 degrees to each side), and how the nine warheads of a Death's Head spread; how strong the charges of the Sandhogs are; and how far a Dirt Charge throws its dirt, with Extra Dirt and without; how much there is of Liquid Dirt and of Napalm, how runny they are and how hot Napalm is; how many batteries the Plasma Blast and the Laser use and how they are chosen (by the power of the shot), how much they do with each, and that a Plasma Blast leaves the dirt as it is. How many bombs a Funky Bomb throws and how far is measured since ("The Funky Bomb"): the radius of 80 that the manual gives it is about how far they come down at the most, and its explosions are measured too (see "The sizes of the explosions").
- Fall damage by height: measured since, 2 for each pixel ("Falling"), and SCORCH takes the same (`FALL_DAMAGE`).
- The points of the Standard scoring for damage that does not destroy a tank (see "Scoring": a whole tank is worth $3,500). This also decides the default of Cash at Start in PLAN.md.
- How interest is paid (on what amount, at which moment, how it is rounded).
- The selling price of an item by quantity. The shop of the original could not be driven from a script: it has the buttons Update, Inventory and Done, the Inventory button opens a list of what the player has, but buying and selling take the mouse, which did not reach the game under Xvfb. SCORCH buys items back at four fifths of their price (`SELL_RATE`), as its own value.
- Whether the Baby Missile should run out. The shop of the original shows a new player with 99 Baby Missiles and sells more at $400 for 10; in SCORCH there is no end of them.
- How fast dirt falls. (The shape of the terrain at different values of Bumpiness and Slope is measured since: see "The land".)
- How exactly the MIRV behaves. SCORCH has it and the riot bombs by the descriptions of the manual, with values of our own where the manual has none: how far the warheads of a MIRV spread (`MIRV_SPREAD`), how much a buried tank is hurt when it fires, and whether a riot bomb really does no damage at all.

**Before phase 4**

- How long each shield lasts, and how the shields deflect. SCORCH has the Shield and the Heavy Shield with strengths of its own (100 and 200 of damage), and they only take damage. The Force Shield (150) also throws back the projectiles of others, at a cost of 30 to itself for each: how the original deflects, and how much it costs the shield, is not measured. The Mag Deflector (50) and the Super Mag (200) push the projectiles above the tank upwards and onwards, and the Super Mag stops lasers: how hard and how far they push, and what it costs them, are SCORCH's own values. A projectile of another tank that flies into a Shield or a Heavy Shield does not explode, as measured ("Shields"): the shield loses a tenth or 7 hundredths of its full strength. A roller of another tank rolls on the ring of a Shield or a Heavy Shield as on the ground (`rollerGround` in `shared/sim/shots.ts`), as measured for the Shield: it rolls off one it comes down on and takes nothing from it, and goes off at the ring when it rolls to it along the ground. That the Heavy Shield does the same is taken from the manual; a roller does not roll on the shields that deflect or lift, which are not measured, and it rolls through the shield of the tank that fired it, as its other shots fly through it: both our own. How much the explosion at the ring takes is as before, by the strengths of SCORCH's own shields. An explosion that goes off inside the ring all the same (in the dirt under it, or of a roller of the tank itself) is taken by the shield as one on the top of the tank (`damageOnShield`).
- The steepest step that a tank climbs with fuel: from 3 to 8 pixels at 640x480 (see "Moving with fuel").
- The damage of Napalm by the depth of the pool (see "Napalm" for what it took from a tank it landed on), and of the energy weapons by the batteries used.

**Before phase 5**

- How fast and how far the prices of the Free Market move. Not measured: SCORCH has the Free Market with rules of its own (see "Buying and selling"), to be put right when the original is measured.
- How the points are shared in each of the team modes. SCORCH has the teams with choices of its own (see "The teams" under "Play options"): none of them is measured.
- What each sky does when the environment is hostile.
