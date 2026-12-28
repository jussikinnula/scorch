# The protocol

How the clients and the server talk to each other. The types of the messages and the limits are in [`shared/protocol.ts`](../shared/protocol.ts), which both sides import; this document tells how they are used and why.

Status: implemented, protocol version 54 (`PROTOCOL_VERSION`): hotseat and online rooms, spectators, the lobby, playing again, returning after a lost connection, the playing field, the three ways of taking turns, the whole arsenal and the accessories, the shop, teams and the speech bubbles. The single player game uses no connection: it runs the rules of the server in the browser. What is still only planned is under "Later". Notes such as "added in version 21" tell when a part of the protocol came.

## Principles

- **One WebSocket per device**, at `/ws`. Everything goes through it: there is no HTTP API besides the health check (`/health`, which also tells how many clients, players and games there are) and `/robots.txt`. A connection to another path, or from an origin that is not in `ALLOWED_ORIGINS`, is refused with HTTP 403.
- **JSON messages with a `type`.** They are small and easy to read while the game is being built. A binary format for the snapshots of a round is a later optimisation, if it is needed.
- **The server owns the state.** A client sends what the player wants to do, the server decides what happens and tells everyone.
- **Nothing a client sends is trusted.** Every message is checked with `isClientMessage` before it is looked at. A message from a client is at most 1024 bytes; a longer one closes the connection (the close code 1009, Message Too Big).
- **The state of a room is sent whole**, not as changes. It is small (at most ten players) and changes rarely, and a whole state cannot get out of step.
- **Only those who show the playing field get the messages about it.** A controller shows no field, so it is not sent the terrain or the aims of the others.

## Who is who

| Role       | Device            | Opens                                        | Sees                               |
| ---------- | ----------------- | -------------------------------------------- | ---------------------------------- |
| Screen     | A TV, a laptop    | `#/screen/<room>`                            | The playing field, the QR code     |
| Controller | A phone, a tablet | `#/join/<token>`, then `#/controller/<room>` | The controls of its own tank       |
| Player     | Any (online)      | `#/play/<room>`                              | The playing field and the controls |
| Spectator  | Any, often a TV   | `#/watch/<code>`                             | The playing field, nothing to do   |

A connection has at most one role in one room at a time. The screen is the host of a hotseat room: it starts the game, changes the settings and removes players.

### Rooms, tokens and keys

| What       | Looks like            | Who knows it             | What it is for                                                      |
| ---------- | --------------------- | ------------------------ | ------------------------------------------------------------------- |
| Room id    | 8 characters          | Everyone in the room     | Names the room. Knowing it does not let anyone in.                  |
| Join code  | 6 characters          | Whoever sees the QR code | Lets a controller join. Does not change while the room is there.    |
| Host key   | 22 characters, random | The screen               | Lets the screen return to its room after a reload.                  |
| Player key | 22 characters, random | One controller           | Lets a controller return to its player after losing the connection. |

The keys are secrets: they are sent once, to the device they belong to, and never to anyone else. The device stores them in `localStorage` by the id of the room.

**The join code.** Every room, hotseat and online, has a random code of six characters (`JOIN_CODE_LENGTH`), which the server sends to the screen and to the players of an online room. It is in the link and the QR code (`#/join/<code>`), and it can also be read aloud and typed on the front page ("Join with a code"), so it does not change while the room is there. Its characters leave out those that are easy to mix up (i, l, o, 0 and 1), and the server takes it in upper or lower case; it is shown in upper case and in two halves, e.g. `ABC DEF`. Joining needs nothing else, and nobody approves it. In the messages it is still called `token`.

Six characters are 887 million codes, and a private online room is behind its code alone, so codes cannot be tried freely: an address that has given `MAX_WRONG_CODES` (5) codes that are not of a room in `WRONG_CODES_PERIOD` (10 minutes) is answered `too-many-codes` to every `join`, `rejoin` and `watch`, also with a right code, until the oldest of those tries is ten minutes old. A game in the browser alone has no address, and nothing is counted there.

## Connecting

```
client                              server
  │ ── /ws?protocol=54 ───────────────▶ │
  │ ◀──────── hello { protocol } ────── │
  │ ── ping ──────────────────────────▶ │   every 25 s
  │ ◀──────────────────────── pong ──── │
```

If no `pong` comes in 10 seconds, the client closes the connection and connects again after 1, 2, 5 and 10 seconds, and then every 15 seconds (`client/api/connection.ts`). The server also pings every connection at the level of the WebSocket every 30 seconds, and closes one that does not answer.

**When the server is updated.** The rooms are in the memory of the server alone, so a new deploy ends every game in progress. When Render stops the old server (with SIGTERM), it closes every connection with the code 1012, "Service Restart" of RFC 6455 (`RESTART_CLOSE_CODE`), before it exits. The client connects again, to the new server, and its room is not there (`no-room`): having been closed with 1012, it says "The server was updated, and this game could not be kept." instead of only that the game has ended. The server does not wait for the games to end: they last much longer than Render waits.

The close code is not a message, and the version was not raised for it: a client that does not know it sees a lost connection as before, and a client that knows it does not need a server that sends it.

### Join codes

Protocol 18 makes the code of every room six characters long and keeps it for the life of the room,
so that it can be typed and read aloud (see "The join code" above). The `token` message no longer
has `expiresIn`, and an address that tries too many wrong codes is answered `too-many-codes`.

### Tank types

Protocol 19 adds the type of the tank (`TankType`): `join` and an online `create` take `tank`, and
each player of the room state has one. Without it the tank is a plain `tank`. A tank on the field has
its `width` by its type, which is where it is hit. A client may choose any
type but `triple`, which only the computer players of a game in the browser have: it fires three
Missiles or Baby Missiles at a time.

### Fuel and moving

Protocol 20 adds `move { direction }`, with which a player moves the tank a step to the left (-1) or to the right (1) with its fuel (see "Moving with fuel" below).

### Round scenery and weather

Protocol 17 adds the authoritative round scenery to `field`: the sky, terrain palette and seed for
procedural details. The server draws both palettes independently at the beginning of each round.
The terrain palette is no longer used by the client: it draws the dirt colour from the seed, among
the six flat colours of the original. The palette is kept so that the messages stay the same.
Version 52 adds `scenery.form` (issue 467): the form of the land of the round, one of `classic`, `gentle`, `rolling`,
`ridges`, `canyon`, `mesas` and `dunes` (`LAND_FORMS`), drawn by the server from the seed (`drawForm` in
`shared/sim/landForms.ts`). The land itself is in the `terrain` as before; those who show the field draw the dirt
colour from the seed among the colours that suit the form (`FORM_DIRTS` in `client/components/Scenery.ts`), so that
every screen has the same. Not there with a scanned mountain; without it the land is `classic`.
On a storm sky it rolls for a lightning strike at the start of each Classic turn, before each time the
shots of the Synchronous mode are set, or once at the start of a Live round. The `beam` message uses `weapon: "lightning"` for its visual. A hit removes
up to eight energy, leaving at least one, without awarding damage money or changing the terrain.
The affected player receives `energy` and field viewers receive updated tanks in `terrain`.

### The version of the protocol

A client and a server talk only if they have the same version of the protocol (`PROTOCOL_VERSION`). The two are deployed separately, and the previews of pull requests use the production server, so they do meet each other in different versions.

- The client tells its version in the address it connects to: `/ws?protocol=<PROTOCOL_VERSION>`, e.g. `/ws?protocol=54`.
- The server tells its version in the greeting: `hello { protocol }`.
- **The server** greets a client of another version (or one that does not tell its version), so that the client learns the version of the server, and answers its pings. Everything else it sends is refused with the error `wrong-version`, and nothing is done. The version is checked before the message, so this is the answer even to what is not a message of the server's version at all; then the error has no `re`.
- **The client** sends nothing before the greeting, and nothing at all if the version of the greeting is not its own. To the views this is the same as having no connection. The page tells which way it is: if the server is older, it is being updated, and the game goes on by itself when the server comes back with the right version; if the server is newer, the page is an old one and offers to reload itself.

**The version is raised by one whenever the protocol changes**: a message, a field, a limit, or what a message means. A test (`shared/protocol.test.ts`) keeps a fingerprint of the messages, the limits and the checks of each version, and fails when they change without the version being raised. It cannot see a change that is only in what the server does with a message: for those the version is raised by hand.

A client reconnects by itself when the connection is lost (`client/api/connection.ts`). After each `hello` it tells the server again who it is, with `host` or `resume`.

## A hotseat room

### The screen creates the room

```
screen                              server
  │ ── create { mode: "hotseat" } ───▶ │
  │ ◀── created { room, hostKey } ──── │
  │ ◀── room { state } ─────────────── │
  │ ◀── token { token } ────────────── │
```

The screen stores the host key, moves to `#/screen/<room>` and draws the QR code of `<address of the site>#/join/<token>`.

When the screen is opened again at `#/screen/<room>` (a reload, a lost connection), it sends `host { room, hostKey }` and gets the same answers, and the `field` when a game is on. When the room is gone the answer is the error `no-room`, and without the right key `no-session`; in both cases the screen offers to create a new room.

### A controller joins

```
controller                          server                          screen
  │ ── join { token, name } ─────────▶ │
  │ ◀── joined { room, id, playerKey } │
  │ ◀── room { state } ─────────────── │ ── room { state } ───────────▶ │
```

- The name is 1–16 characters. If it is taken in the room, the server adds a number to it ("Sprig 2") instead of refusing.
- `id` is the number of the player in the room: the lowest number from 0 that no player of the room has, so a new player takes the colour of one who left. It picks the colour of the tank from a fixed palette, as in the original.
- The controller stores the player key and moves to `#/controller/<room>`, so that a reload of the page does not depend on a token that has gone stale.
- Every player has a team (`players[].team`, 0 or 1), which means something only when the room is set to teams (see "Teams"). `join` can tell it (`team`, optional): the player is put in that team while it has less than half of the places of the room, and in the other one after that. Without it the player is put in the smaller of the two teams, in 0 when they are as large.

When the controller is opened again, or its connection returns, it sends `resume { room, playerKey }` and gets `joined` and `room` again. If the room is gone the answer is `no-room`; if the key is not of a player of the room (e.g. the player was removed), `no-session`. In both cases the controller asks the player to scan the QR code.

**A device is one player.** The server knows a device by its player key, and what the player chose before the game (the name, the tank and the team) is kept on the server with the player, not on the device. A device that opens the address of the QR code first asks whether it already is a player of that room: `rejoin { token, playerKey }`, with the key it got last. If it is, the answer is `joined` for the player it is, and the device is not asked for a name; if not, the error `no-session`, and the device shows the form for joining as a new player. So the same device cannot be in a game twice or under another name. A player who wants to change something leaves the game and joins again.

**Nobody new joins once the game has started.** A `join` after that is refused with `wrong-phase`, during a round and in the shop between two rounds alike, and the screen does not show the QR code then. The one exception is the time to play again after a hotseat game (see "Playing again"), when new players join the next game. Those who are players return with `resume` or `rejoin` at any time. The front page of the site offers a device a way back to the game it was last in, for when its page was closed.

If a second connection takes over a screen or a player with the right key, the first one gets the error `replaced` and is closed. That is what happens when the same phone opens the page in two tabs.

### The lobby

The state of the room (`RoomState`) is sent to everyone in the room whenever it changes: someone joins, leaves, loses or regains the connection, the settings change, or the phase changes.

| From       | Message                 | When          | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------- | ----------------------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Screen     | `lobby`                 | When finished | Back to the lobby for a new game, with everyone still in the room.                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Screen     | `settings { settings }` | In the lobby  | Changes the settings: the maximum number of players (2–10, 8 by default; not below the number already in the room), the size of the field, the rounds, the turns, the strongest wind, the cash at the start, the interest, the arms level, whether every shot leaves a trace, whether the wind changes, the land (its bumpiness and slope, Flatten Peaks, Random Land and how often there is a scanned mountain), how often dirt stays in the air, the walls, the size of the explosions, the scoring and the teams. |
| Screen     | `kick { id }`           | Any time      | Removes the player; its key stops working. The controller of the player gets the error `no-session`.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Screen     | `start`                 | In the lobby  | Starts the game, if there are at least two players.                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Controller | `leave`                 | Any time      | The player leaves for good. There is no answer; a connection that is not a player is refused with `not-allowed`.                                                                                                                                                                                                                                                                                                                                                                                                     |
| Controller | `again`                 | When finished | In a hotseat room, while the time to choose runs: the player plays the next game (see "Playing again"). Refused with `wrong-phase` otherwise, and with `not-allowed` from one who is not a player or who has left.                                                                                                                                                                                                                                                                                                   |
| Controller | `team { team }`         | In the lobby  | The player chooses its team, 0 or 1 (see "Teams"). The state of the room tells it to everyone. Refused with `wrong-phase` once the game has started, and with `not-allowed` from one who is not a player or when the teams would not be even after it.                                                                                                                                                                                                                                                               |

The game also starts by itself when the room becomes full.

### Playing again

When a hotseat game has finished, its players choose on their phones whether to play the next game (issue 263; version 49 of the protocol). Version 50 adds `joined` and `full` to `again`, for new players who join during the time (see "Joining the next game").

- **The time to choose** is `AGAIN_TIME`, 30 seconds from the moment the final results are shown. The state of the room tells it while it runs: `again { time, chosen, joined, full }`, how long is left in milliseconds and the ids of those who have chosen, in the order they chose. It is null in every other phase, and always in an online room, whose host takes the room back to the lobby (`lobby`, then `start`) as before. The screen, a TV it is cast to and the phones all count down the time of the server, so they agree.
- **A player chooses** with `again`. There is no undoing it: a player who does not want to play leaves (`leave`), or lets the time run out.
- **The next game starts** when the time is out, or at once when everyone who is still in the room has chosen. A player whose phone is away is waited for until the time is out; one who leaves (`leave`, or `kick` from the screen) is not, and its result stays on the screen until then, as after any game. The next game is a new game with the settings of the last one: everyone has the money of the start and no weapons, and no wins or points. The room, its code, its screen and the keys of those who chose stay the same, so nobody joins again, and a cast TV goes on without a break.
- **Those who did not choose** are taken from the room when the next game starts. A phone that is connected gets the error `left-out`, and its key stops working.
- **With fewer than two who chose**, the room goes back to its lobby with them, where others can join with the QR code as before; with nobody, the lobby is empty.
- **The screen's `lobby`** still works while the time runs: it stops the time, and everyone who is still in the room goes to the lobby, whether they chose or not.

### Joining the next game

During the same time new players can join the next game, from the QR code and the join code that the screen (and a TV it is cast to, and the cast remote) shows on the results (issue 264; version 50 of the protocol).

- **A `join`** is accepted while `again` runs, as in the lobby: the player gets a name and a number, so a colour, that no one in the room has, and is answered `joined`. The new player counts as one who chose (it is in `again.chosen`), and is also in `again.joined`: it has no result in the game that finished, so the screen and the phones leave it out of the standings and of who won. Its phone tells that it is in the next game, and when it starts.
- **The time to choose does not start again** when someone joins, and the next game starts at once when everyone in the room has chosen, also when the room could take more. A new player starts the next game as everyone does: the money of the start, no weapons, no wins or points.
- **The room is full** when the players who are still in it (not those who left the game that finished, whose result is only kept until the next) are as many as the maximum: `again.full` tells it, the screen shows "The next game is full." instead of the QR code, and a `join` is refused with `room-full`. A new player who leaves before the next game is taken from the room at once, and its place is free again.
- **After the time**, the next game has started, and a `join` is refused with `wrong-phase` as during any game; with fewer than two who chose, the room is in its lobby and a `join` is accepted there. The page of joining tells both plainly, with a link back to the front page.

### Losing a connection

- **A controller**: the player stays in the room with `connected: false`, and the tank stays on the field. `resume` brings the player back. The others see the player as disconnected, not as gone: only the screen removing the player, or the player leaving, takes the player out of the game.
- **The screen**: the room stays, with `screen: false`. The controllers show that the screen is away. `host` brings it back. A room without a screen is removed after five minutes, and with it the keys of its players. The controllers that are connected get the error `no-room`.

**A device that returns is told everything it needs.** After `host` or `resume` the server sends the whole of what that role shows, not only what has changed since: a device that returns may have missed anything, or may be a page that was just reloaded and knows nothing. That is the state of the room, for the screen also the join token and the playing field as it is now with the aims of all the tanks, for a controller the aim of its own tank, how long it still reloads, its energy and its weapons, and for an online player also the code of the room and the `field`. Every such addition gets a test that returns in the middle of it (see PLAN.md, Testing).

## An online room

Everyone plays on a device of their own, which shows both the playing field and the controls. There is no screen. The design and what is still to come are in [ONLINE.md](ONLINE.md).

```
player                                server
  │ ── create { mode: "online", name, public, settings } ─▶ │
  │ ◀── joined { room, id: 0, playerKey } ─────── │
  │ ◀── room { state: { mode: "online", host: 0, public } } │
  │ ◀── token { token } ───────────────────────── │
```

- **A game that is over stays as it ended.** A player who leaves after the last round is still among the players of the room, with `connected: false`, so that the result everyone sees does not change; it is taken from the room when the room goes back to the lobby, and it cannot return as that player. An online room is gone when all of its players have left. When the original creator explicitly leaves after finishing, the room still counts toward the global and total per-address room limits, but it no longer uses the creator’s online-specific room allowance.
- **The one who creates the room is its first player and its host.** The host plays as everyone else does; being the host matters for setting the game up: `start`, `kick` and `lobby` are the host's, and anyone else gets `not-allowed`. The state of the room tells who the host is (`host`, the id of the player; null in a hotseat room). The host cannot `kick` itself: it leaves with `leave`, as anyone.
- **Muting** (issue 417). The host can mute a player for everyone in the room with `mute { id, muted: true }`, and unmute it with `muted: false`. A muted player still plays: its aim, its shots, its money and its score are as before. But its `say` is refused with `muted` and goes to nobody, and in the state of the room it has `muted: true` and the name `Player <id + 1>` (`mutedName`), also in the list of public games if it becomes the host: a name says as much as a speech bubble can. Its real name is not sent while it is muted. The host cannot mute itself, and `mute` from anyone else, or in a hotseat room, is refused with `not-allowed`. A mute lasts as long as the room. A player can also mute another on its own device only: that is the page's alone, and the server is not told. Added in version 53.
- **The settings are fixed.** They are given in `create` and stay as they are: those who see the room in the list choose it by them. A `settings` message is refused with `not-allowed` in an online room, also from its host. The front page is where they are chosen.
- **The lobby is open for five minutes** (`LOBBY_TIME`). The state of the room tells how long is left (`startsIn`, in milliseconds; null outside the lobby and in a hotseat room), and so does each room of the list. When the time is out, the game starts by itself with those who are there; if they are fewer than two, the room is closed, and its player is told `no-room`. The host can start the game sooner, and a room that is full starts at once. After a game, a new lobby has a new five minutes. **Play again** uses the existing `lobby` message and follows it with `start` when enough players remain. A full room starts automatically. The same room, token, host, settings, and remaining player sessions carry over.
- **The link.** The address `#/join/<code>` is the link to the room, and the code can also be typed. Every player of the room is told the code, at first and on return.
- **Joining** is the same `join { token, name }` as in hotseat, and only in the lobby. The page of a player is `#/play/<room>`. A player chooses its team with `team`, as in hotseat.
- **The word filter** (issue 492). In a public room, a name or a speech bubble with a word of the list of `shared/wordFilter.ts` (`hasRefusedWord`) is refused, not changed: `create` with `public: true` and `join` to a public room with `bad-name`, and `say` with `bad-text`. The error does not tell which word it was. The page asks the same function before it sends, so the server refuses only what a page of its own would not have sent. A private room, a hotseat room and single player are not filtered. Added in version 54; `bad-name` was kept for this before, and never sent.
- **The list of public games.** `list` is answered with `rooms { rooms }`: the public rooms that are in the lobby and not full, each with its `room`, `token`, the name of its `host`, the number of its `players`, its `settings`, and `startsIn`, how long its lobby is still open. Those with the most players come first, as they are the nearest to starting, and the older of two with as many. A room that is full has started, and is not in the list. The page of the online games (`#/online`) can show only the games of one way of taking turns, and asks for the list every five seconds while it is shown. A private room is never in the list.
- **Every player shows the field.** What goes to the screen of a hotseat room (`field`, `shots`, `explode`, `terrain`, the `aim` of the others, `say`) goes to every connected player of an online room. A player's own `aim` is not sent back to it. A player who returns gets the whole `field` as it is, with what a controller gets.
- **When the host goes.** A host that leaves is replaced at once, and one that loses its connection after ten seconds (`HOST_GRACE`) unless it has come back: the player who has been in the room the longest becomes the host, one who is connected if there is one. A host that has only lost its connection, when no other player is connected, stays the host. The one who was the host stays a player.
- **When players go.** The game goes on to its end with those who are left, also with one. When the last player leaves, the room is removed. A room that nobody is connected to is kept for five minutes, as a hotseat room without its screen.

## Spectators

Someone can watch a game without playing in it (issue 419; version 51 of the protocol): on a TV, a projector or another computer that is joined to an online game its players started on their phones, or beside the screen of a hotseat game. The page is `#/watch/<code>`, with the join code of the room.

```
spectator                           server                          everyone in the room
  │ ── watch { token } ─────────────▶ │
  │ ◀── watching { room } ─────────── │
  │ ◀── room { state } ────────────── │ ── room { state } ────────────▶ │   spectators: 1
  │ ◀── field { field } ───────────── │   when a game is on
```

- **The code is the permission.** Watching takes the same code as joining, in any phase and in a room of either mode. Whoever has the code can already join the room before its game, so watching with it shows nothing that the room keeps from those who know the code. A private room stays private: it is never in the list, also not while its game is on. A code that is not of a room is answered `bad-token` and counted among the wrong codes of the address, as for `join`.
- **What a spectator is sent** is what the screen of a hotseat room is sent: the state of the room whenever it changes, the field at the start of each round and when it starts watching, and everything that happens on the field (`shots`, `explode`, `terrain`, `aim`, `say`, `beam`, `burn`, `roundOver`). That is also what every player of an online room is sent. It is not sent the code, the host key or any player key, nor what only a player is told (`weapons`, `energy`, `reload`, its own `aim`). The page knows the code from its address, and shows the QR code of joining in the lobby.
- **A spectator cannot do anything in the game.** It is not a player and not the host: every message of a player or of the host (`aim`, `fire`, `buy`, `say`, `start`, `kick`, `settings`, `massKill` and the rest) is refused with `not-allowed`, also those of the host of a hotseat room, whose screen has no player either. Messages that give a connection a role (`join`, `create`, `host`, `resume`, `rejoin`) work as for any connection, and the spectator then stops watching. It takes no place of a player, is not a tank, starts no full room, and nobody waits for it: not a turn, not the shop, not the time to play again.
- **The players are told** how many watch: `spectators` of the state of the room (optional in the type: a state without it has none).
- **There is no key.** After a reload or a lost connection the page sends `watch` again with the code. Watching again on the same connection is still one spectator. A spectator that loses its connection is gone at once; nothing waits for it.
- **`leave`** stops watching, with no answer. The page sends it when it is left for another page, as the connection is that of the whole app.
- **A connection has one role.** A player or a screen that sends `watch` stops being it, as after a lost connection, and becomes a spectator.
- **Spectators do not keep a room.** A hotseat room without its screen, and an online room that none of its players is connected to, is removed as before; its spectators are then told `no-room`.
- **A room has at most `MAX_SPECTATORS` (10) spectators**, a value of our own; one more is answered `room-full`. In a round of two tanks of the live mode that fire every three seconds, a spectator was sent about 3 kB a second, 13 kB of it the field at first (measured on the development server, December 2026). The spectators of a room cost the server what as many players of an online room do: each message is sent to each of them.
- **No delay.** What a spectator sees is what every player of an online room sees, at the same time, so there is nothing to hide from it.

## Playing

### The field

The server sends the playing field to those who show it (the screen, or every player of an online room) at the start of each round, when one of them returns in the middle of it, and when the tanks on it change (a player leaves or is removed):

```
field { field: { width, height, terrain, tanks } }
```

- The field is `width` × `height` pixels as the `field` tells, the origin in the top left corner: 1280 × 720 unless the room is set to another size (`settings.fieldSize`, below).
- `terrain` is the dirt column by column: each column is a list of pairs of y coordinates, dirt from the first (inclusive) to the second (exclusive). This is the format of the bitmap terrain of PLAN.md: a column has one pair or more, as tunnels, dirt in the air and the ceiling of the Cavern make more. The terrain of a round is about 12 kB as JSON.
- `tanks` has the place and the aim of each tank. The server places the tanks evenly across the field.

The terrain is sent, not generated on each client from a seed, so that the clients do not have to calculate it exactly alike.

### Turning the turret

```
controller                          server                          screen
  │ ── aim { angle?, power? } ───────▶ │ ── aim { id, angle, power } ─▶ │
```

- The angle is a whole number of degrees: 0 points right, 90 straight up and 180 left. The original shows 0–90 and a direction; one number from 0 to 180 is the same thing and simpler to send.
- The power is a whole number from 0 to 1000. The maximum of a tank is ten times its energy, and the server clamps the power to it.
- A message has the angle, the power or both; what is left out stays as it was.
- The controller shows its own aim at once and does not wait for the server. It sends at most one `aim` every 50 ms (`AIM_INTERVAL`), always the latest value, so dragging a dial does not flood the connection.
- The server stores the aim and passes it on to those who show the field, not back to the controller.
- The server sends an `aim` to a controller only when the controller cannot know the aim of its tank: at the start of each round, when the controller returns with `resume` or `rejoin`, and when Ballistic Guidance sets the power (see "Guidance"). A controller never gets the aims of the other tanks.
- An `aim` outside a round (before the game, in the shop, after it) is refused with `wrong-phase`.

This is the first input that has to feel immediate, so it is the test of the whole chain: phone → server in Frankfurt → TV. The goal is that the turret on the TV follows the thumb with no delay that the player notices (under about 100 ms).

### Firing

```
controller                          server                          screen
  │ ── fire ─────────────────────────▶ │
  │ ◀── weapons { selected, counts } ─ │
  │ ◀── reload { time: 3000 } ──────── │ ── shots { shots } ──────────▶ │   every 50 ms
  │                                    │ ── explode { x, y, radius, weapon } ▶ │
  │                                    │ ── terrain { changes, tanks }▶ │
  │                                    │ ── shots { shots: [] } ──────▶ │
```

- `fire` has nothing in it but a guidance system (see "Guidance" below) and a Contact Trigger (see "Accessories"): the tank fires with the aim and the weapon the server has. The controller sends an aim it has not sent yet just before the `fire`.
- **Reloading.** After a shot the tank reloads, the longer the bigger the weapon was (`reload` in `shared/weapons.ts`: three seconds for a Baby Missile, twenty for a Nuke). The server tells the player how long with `reload { time }`, and refuses a `fire` during it with the error `reloading`. Turning the turret works meanwhile. This is the live mode; the classic mode has turns instead (see below).
- **The flight is calculated on the server** (`shared/sim/shots.ts`), 60 steps a second. Every 50 ms (`SHOTS_INTERVAL`) the screen is sent the places of all the projectiles in the air, as whole pixels of the field. A projectile can be outside the field, above it or past its sides. When the last one is gone, an empty list is sent once, and then nothing until the next shot.
- **The screen draws a projectile between two places it was told**, on the way from the earlier to the later one, so the flight is smooth although the places come twenty times a second. A projectile that is not in a list any more is gone.
- **A projectile outside the field**, above it or past a side, is shown as a white dot on the edge of the field, as in the original.
- **Traces.** The screen draws the path of a Tracer as a thin line that stays for the rest of the round, through the places it is told in `shots`: they are a few steps of the flight apart, so dots at them would not make the line that the dots of the original, a step apart, do. With `settings.traces` on (Trace Paths of the original) it does so for every projectile. A shot of `shots` with `landed: true` has come down and does its work on or in the ground (the heads of the tunnels of a digger or a sandhog, a roller that rolls, what spills or pours): it is shown, but its path is not traced, as the trace of a shot ends where it lands in the original. Added in version 32 of the protocol. A screen that returns in the middle of a round has lost the traces drawn so far.
- **An explosion** is told once, when it happens: where, how large, and of which weapon. The weapon picks the look (fire, a ball of dirt, the flash of a riot bomb) and later the sound. Each projectile in `shots` also has the id of its weapon. A bomb that a weapon threw from where it went off (a Funky Bomb) has `part`, its number from 0, both in `shots` and in the `explode` of its explosion: it is shown in a colour of its own, with a trace from where the weapon went off.
- **The changes to the dirt** of one tick of the server come together in one `terrain`. What digs changes the dirt a little at every tick.
- **A change to the terrain** is told as what was done to it, not as a new terrain: `carve` (the dirt inside a circle is destroyed), `fill` (a ball of dirt is made) and `settle` (the dirt that has nothing under it falls). The screen makes the same changes to its own copy with the code of `shared/sim/terrain.ts`, which uses only whole numbers and gives the same result everywhere. With the changes come the tanks as they are after them, because a tank comes down with the ground under it. The server moves such a tank straight to where it lands; the screen shows it falling there. The fall takes energy from the tank by its height (`FALL_DAMAGE` in `shared/sim/shots.ts`), which counts as damage by the shot that took the ground.
- **The dirt that Napalm blackened** is `burnt` of the field, in the form of the terrain: for each column the pairs of y between which the dirt is burnt. A field has none until the first Napalm burns. It comes as the change `scorch { x, depths }`, told with the tanks after the Napalm has spilled, with the same columns and depths as the message `burn`: every pixel of dirt within `SCORCH_REACH` of the Napalm is burnt. The marks are changed with the dirt they are in: `carve` takes them away with it, and `settle` moves them down with it. A screen that returns gets them with the field. Added in version 42 of the protocol.
- A screen that returns gets the whole `field` as it is now, craters and all, and the projectiles that are in the air in the next `shots`. A controller that returns gets a `reload` with the time that is left.

### Wind

- The host sets the strongest wind of the room in the lobby: `settings.maxWind`, 0–500, 100 by default (the original has 200; see `ORIGINAL.md`, "Wind"), which a server uses when a new room is created without settings. 0 is no wind. The default was 200 until version 44 of the protocol.
- Each round has a wind of its own, to either side, at most the strongest allowed and mostly much less, as in the original: on average 0.15 times the strongest. It is a whole number with a sign: positive blows to the right.
- The wind is in the state of the room (`wind`), because everyone aims by it: the screen shows it in a corner and a phone above the energy of the tank. It is also in the `field`. Outside a round it is 0.
- With `settings.changingWind` on (Changing Wind of the original, off by default), the wind moves by -5 to 5 whenever the air has cleared after a shot: after every turn in the classic mode, after every volley in the synchronous mode, and in the live mode whenever nothing is flying. The new wind comes in the state of the room.
- The wind pushes everything in the air sideways, as measured from the original (`WIND_PER_UNIT` in `shared/sim/shots.ts`): a wind of 400 pushes as hard as gravity pulls.

### Settings of the field

- `settings.suspendDirt` (Suspend Dirt of the original, 0–100, 0 by default) is the chance in per cent that the dirt an explosion leaves with nothing under it stays hanging in the air. The server decides it for each explosion: when the dirt falls, the `terrain` message ends with `settle`, and when it hangs there is no `settle` in it. Those who show the field only make the changes they are told. A tank falls to the dirt below it; dirt that hangs above it is not ground. At 0 all dirt always falls.
- `settings.walls` tells what the edges of the field do to a projectile (Effect of Walls of the original): `none` (the default, as in the original), `concrete`, `padded`, `rubber`, `spring`, `wraparound`, `random` or `erratic`. The walls in effect, which are never `random` or `erratic`, are in the `field` and in the state of the room (`walls`, `none` outside a round), and everyone draws the edge of the field in their colour, as the original does. The concrete, padded, spring, random and erratic walls and the `walls` of the state were added in version 22 of the protocol.
  - **None**: a projectile flies out. Past a side it is followed for a while and then gone; above the field it comes back down.
  - **Concrete**: a projectile goes off where it reaches a side or the top of the field. A roller, a digger and a sandhog go off there as they are. A roller goes off at the edge.
  - **Padded**: the sides and the top throw a projectile back slower than it came. A roller turns back at the edge.
  - **Rubber**: the sides and the top of the field throw a projectile back as fast as it came. A roller turns back at the edge.
  - **Spring**: the sides and the top throw a projectile back faster than it came. A roller turns back at the edge.
  - **Wraparound**: what leaves from one side comes in from the other, at the same height and speed. The top is open. A roller rolls on from the other side.
  - **Random**: walls are drawn at the start of each round, any of the six as often. **Erratic**: walls are drawn at the start of each round and again whenever the air has cleared after a shot, as the original does before each shot; the new walls come in the state of the room. They are drawn from the random generator of the round, so the server decides them for everyone.
  - How fast Padded and Spring walls throw a projectile back is in `WALL_BOUNCE` (`shared/sim/shots.ts`, measured from the original: docs/ORIGINAL.md, "Walls").
- `settings.fieldSize` is the size of the playing field: `small` (640 × 360), `medium` (960 × 540), `large` (1280 × 720, the default) or `huge` (1600 × 900), which is half, three quarters, one and one and a quarter of the large field in both directions (`FIELD_SCALES` in `shared/sim/field.ts`). The field of a round is made for the size, and its `width` and `height` tell it: those who show the field draw it by them and scale it to their screen. Nothing else follows the size: the tanks, the explosions, the speeds and the wind are the same in pixels on every field. Added in version 43 of the protocol.
- `settings.scale` is the size of the explosions (Scale of the original): `normal` (the default), `medium` or `large`, which make every explosion twice or three times as large, crater and all. It is also in the `field`, and the radius of each `explode` is the one it has at that size. Added in version 21 of the protocol.
- `settings.tunnelling` (Tunneling of the original, on by default) makes a projectile that lands in the dirt burrow into it before it explodes, as measured from the original: a Missile, a Nuke, a MIRV, a Leap Frog, a Funky Bomb and the Riot Bombs. It is also in the `field` (`tunnelling`; off when it is not told), and those who show the field simulate the flight with it. Added in version 26 of the protocol.
- `settings.sky` (Sky of the original, `random` by default) is the sky of every round: `random` draws one of the skies for each round, never `black`, which is only ever chosen. Under `cavern` (added in version 46 of the protocol, and drawn by `random` too) the field has a ceiling: each column of its `terrain` starts with the dirt that hangs from the top, `[0, ceiling, ground, height]`. Those who show the field know it from `scenery.sky`: the dirt that hangs from the top stays when the dirt settles, and what is under it falls (`settle` in `shared/sim/terrain.ts`), and a projectile that goes up over the top of the field is gone. `settings.hostile` (Hostile Environment, on by default): off, the lightning of a storm strikes as before, with the same `beam`, but takes no energy. `settings.bombIcon` (Bomb Icon, `big` by default) is how a projectile is drawn in flight: `invisible`, `small` or `big`. It is also in the `field` (`bombIcon`; big when it is not told), for those who show the field. `settings.uselessItems` (Useless Items, off by default): off, the shop hides the items that the other settings make useless (`isUseless` in `shared/economy.ts`); the server still sells them to one who asks. Added in version 33 of the protocol.
- `settings.bumpiness` and `settings.slope` (Bumpiness and Slope of the original, whole numbers from 0 to 100, 20 by default), `settings.flattenPeaks` (Flatten Peaks, off by default) and `settings.randomLand` (Random Land, off by default) are what the land of a round is made from (`generateTerrain` in `shared/sim/terrain.ts`): the more bumpiness, the more small hills and bumps; the more slope, the steeper the hills; with Flatten Peaks the land rises or falls at most a pixel from a column to the next. With Random Land the server draws the three for each round, and what they are set to is not used. The land is in the `terrain` of the `field` as before, so those who show the field need nothing new. Added in version 45 of the protocol.
- `settings.scannedMountains` (Percent Scanned Mountains of the original, a whole number from 0 to 100, 20 by default) is how many rounds in a hundred have a scanned mountain in place of the random land. The `scenery` of such a round has `mountain`: `rock`, `ice` or `snow`, the kind of the picture that those who show the field paint the dirt with, fixed to the field and drawn from `scenery.seed` (`mountainTones` in `client/components/mountainPicture.ts`); the land is in the `terrain` as before. Never under the Cavern. Added in version 47 of the protocol.
- `settings.extraDirt` (Extra Dirt of the original, off by default) makes a Dirt Charge throw its dirt half as far again (`EXTRA_DIRT` in `shared/sim/shots.ts`, a value of our own). It is also in the `field` (`extraDirt`; off when it is not told), and the simulation reads it from there. `settings.talkingTanks` (Talking Tanks of the original: `off`, `computers` or `all`; off by default) and `settings.talkProbability` (Talk Probability, a whole number from 0 to 100, 100 by default) make the tanks say lines by themselves: see "Speech bubbles". Added in version 37 of the protocol.
- `settings.viscosity` (Air Viscosity of the original, 0–20, 0 by default) slows down everything that flies, as measured from the original: each step of the original the speed is divided by 1 + viscosity / 36. It is also in the `field` (`viscosity`; 0 when it is not told), and those who show the field simulate the flight with it. Added in version 27 of the protocol.
- `settings.gravity` (Gravity of the original, 0.2 by default) is how hard gravity pulls what flies, as the number of the original: one of 0.05, 0.1, 0.2, 0.3, 0.5, 1, 2, 5 and 10 (`GRAVITIES`). It is also in the `field` (`gravity`; 0.2 when it is not told), and those who show the field simulate the flight with it. Added in version 28 of the protocol.
- `settings.borders` (Borders Extend of the original, 0–10000, 75 by default) is how far past the sides of the field a projectile is followed before it counts as a miss, in pixels of the original. It is also in the `field` (`borders`; 75 when it is not told), and those who show the field simulate the flight with it. Added in version 29 of the protocol.

### Weapons

```
controller                          server
  │ ◀── weapons { selected, counts } ─ │   at the start of a round, after a shot, on return
  │ ── weapon { weapon: "missile" } ─▶ │
  │ ◀── weapons { selected, counts } ─ │
```

- The weapons are data that both sides have: `shared/weapons.ts`. The messages carry only their ids.
- **What a player has** is told only to that player: `weapons { selected, counts }`. `counts` has how many the player has of each weapon, by its id. A weapon there is no end of (the Baby Missile) is not in it, nor one the player has none of.
- **Choosing**: `weapon { weapon }` sets what the tank fires next. It is always answered with `weapons`; a weapon that does not exist or that the player has none of is also refused with the error `no-weapon`. A weapon can be chosen at any time during a round, also while the tank reloads and on someone else's turn; outside a round it is refused with `wrong-phase`.
- **Firing** takes one from the count. When it was the last one, the tank goes back to the Baby Missile.
- A player starts a game with no weapons but the Baby Missile. The rest are bought in the shop (see below). What is left is kept from round to round.
- What the weapons do (`shared/sim/shots.ts`):
  - Baby Missile, Missile, Baby Nuke, Nuke: an explosion of the radius of the weapon, which destroys dirt and damages tanks.
  - MIRV: at the top of its flight it becomes five warheads that spread sideways, each of which explodes like a Missile. One that hits something before that explodes there as one warhead and throws the others on from there, the way it was going.
  - Death's Head: a MIRV of nine larger warheads.
  - Leap Frog: explodes three times, each time larger. After the first two it leaps on the way it was going; from a tank it leaps straight up and comes down on it again, so that a shield does not save the tank.
  - Funky Bomb: explodes where it hits and throws five to ten bombs up and around itself, each of which explodes where it comes down. The bombs have `part`. They are thrown one at a time, each when the explosion of the one before it has grown, and a bomb is in the air for about a tenth of a second, so it is in one or two `shots` messages only. Where they go looks like chance but is decided by where the bomb hit, so that the same shot always does the same. When the explosions of its bombs are over, a last one goes off where it hit, twice as large as the first: it is told as an `explode` of the weapon without `part`, as the first is, and is known by its radius (`isFunkyLast` in `shared/sim/shots.ts`). It is shown as a ball of plasma. No message changed for it.
  - Dirt Clod, Dirt Ball, Ton of Dirt: a ball of dirt (`fill`), which then falls. A tank under it is buried but not harmed; when it fires, its shot goes off at the turret and hurts it.
  - Riot Bomb, Heavy Riot Bomb: destroys dirt, does not damage tanks.
  - Baby Digger, Digger, Heavy Digger: where it lands it tunnels on into the dirt the way it was going, as one, three or five tunnels that fan out. Each tunnel is dug by a head that is in `shots` like any projectile and eats the dirt as it goes, a hundred pixels a second; the dirt above the tunnels comes down when all of them are done. It does nothing to a tank, and one that comes down on a tank fizzles.
  - Baby Sandhog, Sandhog, Heavy Sandhog: where it lands it tunnels sideways under the ground the way it was going. It has three, five or seven charges, which go off one after another: the first tunnel dives a little and ends in an explosion, the next charge digs on level from there to its own explosion, and so on. One head is in `shots` all the while. A tunnel that reaches a tank ends there in an explosion, and the charges that are left are lost; so are they at the edge of the field. A shield does not stop these explosions: they come from below. One that comes down on a tank explodes as a single charge.
  - Liquid Dirt: where it lands it oozes out for a second or so. It flows downhill, fills the holes it reaches, lies nearly level and becomes ground. It comes as `terrain` changes of the kind `pour { x, amount }`: those who show the field let it flow with the same code as the server (`flow` in `shared/sim/terrain.ts`), so only where and how much is told. It is in `shots`, at the place it landed, while it pours.
  - Napalm, Hot Napalm: where it lands it spills out for a second or two and flows over the ground as a liquid does, runnier than liquid dirt, burning where it lies. It sticks: a thin film of it stays on every column it flows over, so a slope burns too, and the rest runs on into the hollows. It takes energy from a tank by how deep it lies on it or right beside it, where its flames reach the tank: a tank in a hollow that it runs into is hurt the most, and one on a ledge over a pool of it burns too. When it has burned, the tanks are told with a `terrain` that has no changes. The dirt does not burn. The server tells where it lies with `burn { id, x, depths, weapon }`: the depth in pixels on each column from `x` to the right. While it spreads this is told a few times a second with the same `id`, each time all of it, and it is shown as flames until a few seconds after the last telling. It is in `shots`, at the place it landed, while it spills. The damage is done when all of it is out, and a shield takes it like that of an explosion.
  - Plasma Blast: not a projectile. A burst of energy around the tank that fires it, shown as an `explode` at the tank. It goes through the dirt and leaves it as it is, and takes energy from the other tanks it reaches, the more the nearer they are; the tank itself is not hurt, and the turret does not matter. A shield takes it like an explosion.
  - Laser: not a projectile. A straight beam from the end of the turret to the edge of the field, through the dirt. It takes the same energy from every other tank on its way, and a shield does not stop it. The server tells it with `beam { x1, y1, x2, y2, weapon }`, and it is shown for a moment.
  - A destroyed tank explodes about 1.2 seconds later, with the messages of the weapon it explodes as (`explode`, `burn`, `terrain`, `shots` for the bombs of a Funky Bomb). The beam that a tank can go up in is `beam` with `weapon: "death-beam"`, from the top of the field to the bottom, and it is shown for 2 seconds. Nothing is told while the tank waits to explode, and the messages are as before.
  - The two energy weapons use Batteries: the power of the shot chooses how many, one for every 200 of power and five at the most, of those the player has. With none a Plasma Blast is 10 pixels of the original wide and with five 75; both weapons do two fifths of their most with none and all of it with five. The batteries are used up with the shot, and the `weapons` that follows tells what is left.
  - Earth Disrupter: where it lands, all the dirt that hangs in the air falls, everywhere on the field (`terrain` with only `settle`). It destroys nothing. It matters in a game with `suspendDirt` above 0.
  - Dirt Charge: as a Riot Charge, but it throws a wedge of dirt where the turret points instead of destroying one. The dirt then falls. With `extraDirt` in the `field` the wedge reaches half as far again.
  - Riot Charge, Riot Blast: not a projectile. It destroys a wedge of dirt from the end of the turret, the way the turret points, for digging oneself out. It is in `shots` for one telling, at the turret, and the change comes as `terrain` at once; the power of the shot does not matter.
  - Tracer, Smoke Tracer: flies and does nothing. Both leave a trace on the field for the round, a thin line in the colour of the tank, as any other trace.
  - Baby Roller, Roller, Heavy Roller: where it lands it starts to roll like a ball, faster downhill and slower uphill, and explodes when it reaches a tank or stops in a valley (or after six seconds). One that comes down on a tank explodes at once. A rolling projectile is in `shots` like one in the air.

### Money and the shop

```
controller                          server                          everyone
  │                                    │ ── room { phase: "shop", shop: { time, ready } } ─▶
  │ ◀── weapons { selected, counts } ─ │
  │ ── buy { weapon: "missile" } ────▶ │
  │ ◀── weapons { selected, counts } ─ │ ── room { players[].money } ─▶
  │ ── ready ────────────────────────▶ │ ── room { shop: { ready } } ──▶
  │                                    │ ── room { phase: "playing" } ─▶   when everyone is ready
```

- **Money** is in the state of the room (`players[].money`), for everyone to see. It can be below zero. A game starts with `settings.cash` for each player (Cash at Start, 0 by default as in the original, up to 1,000,000).
- **What a round pays** depends on `settings.scoring` (Scoring Mode of the original: `basic`, `standard`, the default, or `greedy`; `shared/economy.ts`, docs/ORIGINAL.md, "Scoring"). Standard and Greedy: 5,000 to the player whose tank is the last one left, 20 for each point of energy taken from the tank or the shield of another and 1,500 more for destroying it, and 15 off for each point of energy a player takes from its own tank. Basic: 4,000 for destroying the tank of another, 1,500 off for destroying one's own, and 1,000 for each tank of the round to the last one left; nothing for damage. The state of the room is sent when a shot pays.
- **The score** of each player is in the state of the room (`players[].score`): what the rankings of the original show. With Basic and Standard scoring it is the points scored in the game, the money earned with shots and by surviving, and not the cash at the start, the interest or what was bought or sold; with Greedy scoring it is the net worth, the money and four fifths of the price of everything the player has. The standings are ordered by the rounds won, and with Greedy scoring by the score. `settings.scoring` and `players[].score` were added in version 24 of the protocol.
- **Interest**: between two rounds, money that was not spent grows by `settings.interest` per cent (Interest Rate, 0–30, 5 by default as in the original). A debt does not grow.
- **Arms level**: `settings.armsLevel` (0–4, 4 by default as in the original). The shop sells only the weapons of that level or lower; a `buy` of another is refused with `no-weapon`.
- **The shop** opens before a round when at least one player can afford something: before the first round only if the game starts with cash. The phase of the room is `shop`, and `shop` in its state tells how long the shop is still open (`time`, at most 60 seconds) and who are ready.
- `buy { weapon }` buys one bundle of a weapon at its price (`shared/weapons.ts`). A bundle that would take the player past 99 is sold in part: as many as still fit, each for a fifth more than in a whole bundle, rounded to the nearest dollar (`buyOffer` in `shared/economy.ts`; with 94 of an item sold 10 for $10,000, 5 for $6,000, as in the manual of the original). It is answered with `weapons`, and the new money comes in the state of the room. It is refused with `no-weapon` (no such weapon, or one that is not sold: the Baby Missile), `no-money`, or `too-many` (the player has all 99 of it). Selling a part is from version 34 of the protocol: before it such a purchase was refused with `too-many`.
- **The interest earned** by each player since the start of the game is in the state of the room (`players[].interest`), for the shop to show beside the rounds left, as Update does on the buying screen of the original. Added in version 34 of the protocol.
- `sell { weapon }` sells a bundle of a weapon back, or what the player has left of one, at four fifths of its price (`SELL_RATE` in `shared/economy.ts`, our own value). It is answered with `weapons`, and refused with `no-weapon` when the player has none of it. When the weapon the tank had chosen is sold out, the tank goes back to the Baby Missile.
- **Free Market**: with `settings.freeMarket` (Free Market of the original, off by default) the prices follow the demand (`shared/market.ts`, rules of our own). The `shop` of the state of the room then has `prices`: the price of the day of a bundle of each item the market moves, in dollars, by the id of the item. Every item that is sold is there but Auto Defense, whose price goes by the rounds left. `buy` and `sell` go by these prices in place of the list prices, with the same rules for a part of a bundle and for selling at four fifths, and so does the net worth of Greedy scoring. The prices are the same for as long as a shop is open: they move once between two rounds, by what was bought and sold in the shop before. The market is that of one game: a new game of the room starts at the list prices. Without Free Market there is no `prices`, and a client counts the prices from the data both sides have. `settings.freeMarket` and `shop.prices` were added in version 38 of the protocol.
- `ready` tells that the player is done. The round starts when every player who is connected is ready, or when the time is out. A player who is not connected is not waited for.
- A device that returns to the shop gets the state of the room and its `weapons`.

### Accessories

```
controller                          server                          those who show the field
  │ ── use { item: "shield" } ──────▶ │
  │ ◀── energy { energy, shield } ─── │ ── terrain { changes: [], tanks } ─▶
  │ ◀── weapons { selected, counts } ─ │
```

- The accessories are data that both sides have, as the weapons are: `shared/accessories.ts`. They are bought and sold in the shop with the same `buy` and `sell`, by their ids, and they are in the `counts` of `weapons` with the weapons.
- **A battery** gives a tank ten of its energy back, up to all of it, when the player uses one: `use { item: "battery" }`. It is refused with `not-allowed` when the tank has all of its energy.
- **A shield** is put up with `use { item: "shield" }` or `"heavy-shield"`, in place of the one the tank may have had. It takes the damage that the explosions of the shots of others would do to the tank, until it has taken as much as it can (100 for a Shield, 200 for a Heavy Shield: our own numbers). It does not protect from the tank's own shots or from a fall, and it is gone when the round ends. Damage to a shield pays the one who did it as damage to the tank would.
- **A Force Shield** (`"force-shield"`, 150) is a shield that also deflects: a tank that has one has `deflects: true` among its fields, and those who show the field draw its shield in purple. A projectile of another player that flies into it from outside bounces off it, a little slower and always away to a side, and the shield loses 30 of itself; the tank's own shots go out through it. The server tells the owner of the shield what is left of it with `energy`, and those who show the field with a `terrain`. It takes the damage of explosions as the other shields do, and nothing bounces once it is used up.
- **A Mag Deflector** (`"mag-deflector"`, 50) and **a Super Mag** (`"super-mag"`, 200) are shields that repel: a tank that has one has `repels`, how hard it pushes as a multiple of gravity (1.6 and 2.6), and they are drawn in blue and in gold. A projectile of another player that is above the tank, within 70 pixels to either side and 220 up, is pushed upwards and on the way it is going, the harder the nearer it is: one that would have come down on the tank flies over it. The shield loses 10 of itself for each projectile it pushes. A tank with a Super Mag also has `laserproof: true`: a Laser does nothing to it while the shield is up. Both take the damage of explosions as the other shields do.
- **A parachute** is not used: one opens by itself when the tank falls far enough to lose more of its energy than the safety threshold of the player, and takes all the damage of that fall. A player sets its parachutes with `parachutes { deployed?, threshold? }`: deployed (the default) or passive, with which none opens, and the safety threshold from 1 to 100 (5 by default), as in the Tank Control Panel of the original. It is sent during a round, in the classic mode on the player's own turn before the shot, as `use` is; it is refused with `wrong-phase`, `destroyed` or `not-your-turn` otherwise. It is answered with `weapons`, which always has `parachutes { deployed, threshold }`. The setting stays for the rest of the game. Added in version 34 of the protocol. Those who show the field are told of a parachute that opens in the `terrain` that brings the tank down: its `parachutes` is a list of the ids of the tanks whose parachute opened with that change, and it is left out when none did. Such a tank is drawn coming down under a parachute to where it now is, at a steady speed and in twice the time of a fall without one, and the server keeps the turn open for as long. Added in version 35 of the protocol.
- `retreat` (no fields) takes the tank of the player out of the round, as the `r` of the original: it has no energy left and blows up a moment later as any destroyed tank does, nobody is paid for it and the player loses nothing. The player is sent `energy`, and those who show the field the tanks (a `terrain` with no changes). In the classic mode it is sent on the player's own turn before the shot, and the turn passes; in the live mode at any time. It is refused with `wrong-phase` outside a round, `destroyed` for a tank that is gone and `not-your-turn`. Added in version 36 of the protocol.
- `massKill` (no fields) is sent by the host of the room (the screen of a hotseat room, the host of an online one) during a round: every tank that is left is destroyed, and each of their players is paid an even share, rounded down, of what the last one left would have got for surviving. The round ends with no winner (`roundOver` with `winner: null`) when the explosions are over. It is refused with `not-allowed` from anyone else and `wrong-phase` outside a round. Added in version 36 of the protocol.
- `use` is answered with `energy`, which also tells what is left of the shield, and with `weapons`. Those who show the field are sent the tanks again (a `terrain` with no changes), whose `shield` and `shieldMax` they draw as a ring around the tank. `use` is refused with `no-weapon` when the player has none of the item or it is not one that is used, with `destroyed` for a tank that is gone, and with `wrong-phase` outside a round. In the classic mode a battery or a shield is used only on the player's own turn, before the shot, as in the original: otherwise `use` is refused with `not-your-turn`. In the live mode it is used at any time.
- `lower` (no fields) takes down the shield of the player's tank, as choosing no shield and engaging it does in the original. What was left of the shield is gone, with what it did (deflecting, repelling), and the shield that was used is not given back. It is answered with `energy`, whose `shield` is 0, and those who show the field are sent the tanks again. It is refused as `use` is (`wrong-phase`, `destroyed`, `not-your-turn`), and with `not-allowed` when no shield is up. Added in version 31 of the protocol.
- **Auto Defense** (`auto-defense`) is bought once for the rest of the game (at most one), at a price by the rounds left and the interest (`autoDefensePrice` in `shared/economy.ts`, as measured from the original); the shop of the controller counts the same price from the state of the room. Added in version 25 of the protocol. Its owner has the Auto Defense turn at the start of each round (see "The Auto Defense turn"). Until version 48 the owner chose a shield in the shop with `defense { shield }`, and one of it went up by itself at the start of each round; that message, and the `defense` of `weapons`, are gone.
- **The Contact Trigger** (`contact-trigger`, $1,000 for 25) makes the projectiles of a shot explode where they land, instead of burrowing: `fire { contact: true }` arms one for the shot. It is refused with `no-weapon` when the player has none. One is used up by a shot that would burrow, which covers all of its projectiles, and `weapons` tells what is left; with Tunneling off, or with a weapon that does not burrow, it is kept. Added in version 26 of the protocol.

### Guidance

```
controller                          server                          those who show the field
  │ ── fire { guidance: "lazy-boy", target: 2 } ─▶ │
  │ ── fire { guidance: "lazy-boy", target: { x: 640, y: 200 } } ─▶ │   a point of the field
  │ ◀── weapons { selected, counts } ─ │
  │ ◀── aim { id, angle, power } ───── │ ── aim { id, angle, power } ─▶   Ballistic Guidance only
```

- The guidance systems are accessories (`shared/accessories.ts`, `kind: "guidance"`): `heat-guidance`, `ballistic-guidance`, `horz-guidance`, `vert-guidance` and `lazy-boy`. They are bought and sold as the others, and they are in the `counts` of `weapons`, but they are not used with `use`: a shot is fired with one.
- `fire { guidance, target }` fires with a guidance system that the player has. All but Heat Guidance need `target`, the id of the player whose tank they steer to; it is refused with `not-allowed` when that is the player itself, or a tank that is not in the round any more, and with `no-weapon` when the player has none of the guidance system. The ids of the players whose tanks are still in the round are `alive` in the state of the room.
- The guidance system is used up by the shot, and `weapons` tells what is left, when it can steer the weapon: a MIRV, a Death's Head and what is not thrown (Riot Charge, Riot Blast, Dirt Charge, Plasma Blast, Laser) are fired without it, and it is kept, as in the original.
- How each of them steers is in `shared/sim/shots.ts` (docs/ORIGINAL.md, "Guidance"); the server does it all, and the screen draws the shot from `shots` as any other. Ballistic Guidance sets the power of the shot, which is told with `aim` to everyone, the player too.
- The controller chooses none after each shot, as the original does. `guidance`, `target` and `alive` were added in version 23 of the protocol.
- **A point as the target.** `target` may also be a point of the field, `{ x, y }` in its pixels (x from the left edge, y from the top down), which the shot is steered to as to the middle of a tank, and at which it goes off (docs/ORIGINAL.md, "Guidance"). The two have to be numbers that are finite, or the message is not one of the API (`bad-message`); they need not be whole. A point that is not inside the field (0 to its `width`, 0 to its `height`) is refused with `not-allowed`, as a tank that cannot be a target is. The client that shows the field to its player lets the player click it; the point is not told to anyone else. Added in version 39 of the protocol: an older server answers such a `fire` with `bad-message`.

### Moving with fuel

```
controller                          server                          those who show the field
  │ ── move { direction: 1 } ───────▶ │
  │ ◀── weapons { selected, counts } ─ │ ── terrain { changes: [], tanks } ─▶
```

- **Fuel** (`"fuel"`) is bought in the shop as the other accessories are, a hundred units for $10,000 (the ten Fuel Tanks of ten units of the original), up to 990. It is in the `counts` of `weapons` in units. A fixed emplacement (a tank of the type `bunker`) is not sold any: `buy` is refused with `not-allowed`.
- `move { direction }` takes the tank a step: a pixel of the original, 2 of the field. The step takes a unit of fuel and a unit more for each pixel of the original that the tank climbs (`shared/sim/move.ts`). A step that would climb more than three pixels of the original, or go past the end of the field, does not happen, costs nothing and is not refused: the player may hold the button against a wall.
- A step down of more than three pixels of the original makes the tank slip: it slides on as long as the ground goes down, and falls where it stops. The fall takes energy from it as a fall with the ground does, and a parachute opens for it in the same way; the player is sent `energy` when it does.
- A held button sends `move` again every `MOVE_INTERVAL` (50 ms): the server drops the steps that come sooner, so that a tank moves at most 20 pixels of the original a second.
- In the classic mode a tank moves only on its own turn, before the shot: otherwise `move` is refused with `not-your-turn`. In the live mode it moves at any time.
- `move` is refused with `no-weapon` when the tank does not have the fuel for the step, with `not-allowed` for a fixed emplacement, with `destroyed` for a tank that is gone, and with `wrong-phase` outside a round. The player is sent `weapons` with the fuel left, and those who show the field the tanks.

### Turns: classic, live and synchronous

The screen chooses in the lobby how the turns go (`settings.turns`: `classic`, `live` or `synchronous`). A new room has the classic mode.

- **Live**: everyone fires whenever their tank has reloaded, as described above. The state of the room has no `turn`.
- **Classic**: one player at a time fires, as in the Sequential mode of the original. The state of the room tells whose turn it is and how long the player still has: `turn: { player, time }`. The state is sent to everyone whenever the turn changes.
  - The order of the turns is made at the start of each round, and stays for the round. `settings.playOrder` (the Play Order of the original) tells how: `random` (the default: one player is drawn to go first, and the turn passes from tank to tank from the left to the right), `losers-first`, `winners-first` or `round-robin`. Added in version 30 of the protocol.
  - Only the player whose turn it is can fire, and only once: anything else is refused with the error `not-your-turn`. Everyone can turn their turret at any time.
  - A player has 45 seconds (`TURN_TIME`). If the player has not fired by then, the turn is skipped. That is also what happens to a player whose phone is not connected.
  - When the shot is fired the clock stops (`time` is 0), and the turn passes when the shot is over: it has exploded or flown away.
  - Players whose tanks have been destroyed are skipped. If the player whose turn it is leaves or is removed, the turn passes at once.
  - There is no reloading, and while the result of a round is shown it is nobody's turn.

- **Synchronous**: everyone sets a shot, and the shots go off at the same time, as in the Synchronous mode of the original. Added in version 40 of the protocol. The state of the room has no `turn`, and tells who is ready and how long there still is to get ready: `volley: { time, ready }`, where `ready` is the ids of the players who are ready, in the order they got ready. `volley` is null while the shots are in the air, while the result of a round is shown, and always in the other modes.
  - `fire` makes the player ready: nothing is fired yet, and the state is sent to everyone. The guidance, the target and the Contact Trigger of the `fire` are kept for the shot.
  - A player who is ready cannot take it back: a second `fire`, and an `aim` or a `weapon` that would change the shot, are refused with `not-your-turn`, and so are `use`, `lower`, `parachutes`, `move` and `retreat`, which are done before getting ready as on one's own turn of the classic mode. Everyone is refused the same while the shots are in the air, except `aim` and `weapon`, which are for the next shot then.
  - The aims of the others are sent with `aim` as always, so they are seen before the shots go off.
  - When every player whose tank is left is ready, the shots are launched in the same step, in the order of the ids of the players, and `volley` is null. The weapons, and the guidance that steers, are used up then. A guidance system whose target has gone since stays unused.
  - The time is that of a turn (`TURN_TIME`, 45 seconds), one for all. When it ends the shots of those who are ready go off and the others do not fire. When nobody was ready the time starts again.
  - A tank that is destroyed is not waited for. When a player who was not ready leaves, is removed or retreats, and all the others are ready, the shots go off. The shot of a player who leaves after getting ready is dropped.
  - When everything has landed a new `volley` with nobody ready is in the state. There is no reloading.

A device that returns gets the turn, or the volley, with the state of the room, with the time that is left.

### The Auto Defense turn

When a round starts and a player whose tank is in it owns Auto Defense and has a shield, the round begins with the Auto Defense turn, before the first shot, in every mode. Added in version 48 of the protocol.

```
owner                               server                          everyone
  │                                    │ ── room { defense: { time, owners, done: [] } } ─▶
  │ ── use { item: "heavy-shield" } ─▶ │ ── terrain { changes: [], tanks } ─▶   the shield shows at once
  │ ── done ─────────────────────────▶ │ ── room { defense: { done: [id] } } ─▶
  │                                    │ ── room { defense: null, turn / volley } ─▶   when every owner is done
```

- The state of the room tells it: `defense: { time, owners, done }`, how long it still is, the ids of the players who own Auto Defense and have a shield (an owner with none has nothing to decide, and is not in it), and the ids of those of them who are done. It is null when there is no such turn, and outside a round. The field has been sent already: the tanks are where they are for the round.
- The owners act all at the same time, each on its own device: `use` (a shield, or a battery), `lower` and `parachutes`, as on one's own turn of the classic mode. A shield that goes up is sent to those who show the field at once, so the others see it and can answer with their own. Everyone else is refused `use`, `lower` and `parachutes` with `not-your-turn`.
- Nobody fires, moves or retreats in it, in any mode, the live mode too: `fire`, `move` and `retreat` are refused with `not-your-turn`. `aim` and `weapon` are allowed, for the first shot.
- `done` (no fields) tells that an owner is done: it does nothing more in the turn. An owner who puts up its last shield is done by that, without `done`. It is refused with `wrong-phase` when there is no Auto Defense turn, and with `not-allowed` from a player who is not an owner.
- The turn ends when every owner who is connected and whose tank is in the round is done, or after `DEFENSE_TIME` (20 seconds). An owner who is not connected is not waited for, as in the shop; when no owner is connected the time runs out. Then the turns of shooting begin as in a round without it: the first `turn` of the classic mode with all of its time, or the first `volley` of the synchronous mode. Lightning may strike before the first turn, after the Auto Defense turn.
- A computer player of single player that owns Auto Defense acts at once: it puts up the strongest shield it has, and is done. So the turn waits only for the human owners, and with none it is over in the moment it starts.
- The page of an owner shows a prompt in the colour of its own turn, to raise its shields now, with the time, and the page of anyone else whom they wait for (`client/components/DefenseNotice.tsx`): at the top of the phone of a hotseat game, over the field of an online game, and in the inventory. The page of an owner opens its inventory at the start of the turn (in the bar of an online game and of single player), and closes it when the owner is done or the turn is over; on the phone of a hotseat game the shields move to the top, right under the turn.

### Damage and rounds

- A tank has an **energy** from 100 down to 0, which is in the tanks of the `field` and `terrain` messages. An explosion takes energy from the tanks its fire reaches, the more the closer it is (`shared/sim/shots.ts`): the most at the middle of the tank, less in proportion to the distance, down to nothing a blast radius away. The most is by the weapon (`damage` in `shared/weapons.ts`): a Baby Missile takes half of the energy of a whole tank at best, the nukes all of it. A tank also loses energy when it falls.
- The player is told the energy of its own tank and what is left of its shield with `energy { energy, shield }`: at the start of a round, whenever it changes, and when the controller returns.
- **The power is at most ten times the energy**, as in the original. The server lowers the power of a tank that is damaged, and an `aim` with more power is cut to what the energy allows.
- A tank with no energy is **destroyed**: it stays on the field as a wreck, a projectile flies through it, and its `aim` and `fire` are refused with the error `destroyed`. Its player can still use the speech bubbles.
- **A round is over** when at most one tank is left and nothing is in the air; with Standard and Corporate teams also when the tanks left are all of one team (see "Teams"). Everyone in the room is told `roundOver { round, winner, team? }`, where the winner is the id of the player whose tank is the only one left, or null if none or several are, and `team` is the team that won the round, when a team did. Firing is refused with `wrong-phase` while the result is shown.
- The winner of a round gets a **win**; when a team won it, every player of the team does. The wins of each player are in the state of the room (`players[].wins`), which is sent again when a round ends.
- Five seconds later (`ROUND_PAUSE`) the shop opens if anyone can buy anything (see below), and then **the next round starts**: a new terrain, every tank whole again. The screen gets a new `field`, the players their `aim`, `reload` and `energy`, and everyone the state of the room, whose `round` is the number of the round from 1.
- **A game has a number of rounds**, which the screen sets in the lobby with the other settings (`settings.rounds`, 1–1000, 10 by default, as in the original). After the last round there is no new round: the phase of the room becomes `finished`, and the final standings are shown. Nothing can be done on the field then.
- From a finished game the screen goes back to the lobby with `lobby`: the wins are cleared, the QR code is shown and new players can join, and `start` starts a new game.

The standings are by the rounds won, or with Greedy scoring by the net worth (see "Money and the shop"), and the winner of the game is the first of them, if no one is as high. With Standard and Corporate teams the game is won by the team that won more rounds than any other.

### Teams

`settings.teams` is the Teams of the original: `none` (the default), `standard`, `corporate` or `vicious`. The manual of the original tells each in a line, and the rest is our own (docs/ORIGINAL.md, "Play options"). The rules are in `shared/teams.ts`, which the server and the frontend both use. Added in version 41 of the protocol, with `players[].team`, the `team` of `join`, the message `team` and the `team` of `roundOver`.

- **The team of a player** is `players[].team`, 0 or 1 (`TEAMS`): every player has one, also when the room has no teams. It is given when the player joins and changed with `team { team }` in the lobby. The frontend shows it with the name and the emblem of the team (`TEAM_LIST` in `shared/teams.ts`): Team Vanguard for 0 and Team Aegis for 1.
- **The teams are even**: as many players in both, or one more in one of them. A `team` that would make them uneven is refused (`mayChangeTeam`), so with teams as large nobody can change, and otherwise only a player of the larger one. When a game starts, the teams are made even if players have left the lobby: the players of the larger team who joined last change to the smaller one (`movedToEven`). So a game of teams always has two sides.
- `standard`: a round is over when the tanks left are all of one team. That team wins it: `roundOver` has its `team`, every player of it gets a win, and the players of the tanks that are left share evenly, rounded down, what the last tank left gets without teams. A shot that takes energy from the tank or the shield of a teammate costs what damage to the player's own tank costs (see "Money and the shop"), and nothing is paid for it.
- `corporate`: as `standard`, and the players of a team have one bank account. `players[].money` and `players[].interest` are then those of the account, the same for each player of the team: it starts with the cash at start of all of them together, what any of them earns, loses, buys or sells changes it, and the interest is paid on it once. `players[].score` is each player's own, and with Greedy scoring the account and the player's own items.
- `vicious`: as `standard` while tanks of more than one team are left. After that everyone is against everyone: damage to a teammate pays as damage to anyone, the round is over when at most one tank is left, and only its player wins it (`roundOver` has no `team`).

### Speech bubbles

```
controller                          server                          screen
  │ ── say { text } ─────────────────▶ │ ── say { id, text } ─────────▶ │
  │ ◀── say { id, text } ───────────── │
```

- The text is 1–60 characters (`MAX_SAY_LENGTH`) with no control characters.
- At most one bubble per player every two seconds (`SAY_INTERVAL`); more often is refused with `rate-limited`.
- A player the host of an online room has muted says nothing: its `say` is refused with `muted` (see "An online room").
- In a public online room a text with a word of the word filter is refused with `bad-text` and goes to nobody (see "An online room"). It does not count as said: the player can say something else at once.
- The one who said it gets the text back too, with its spaces as the server left them: the controller shows what was really shown.
- A speech bubble is above a tank, so one before the game has started is refused with `wrong-phase`.
- The spaces at the ends of the text are dropped, and several spaces in a row become one.
- The screen shows a bubble above the tank for about five seconds. A new bubble replaces the old one. Bubbles are not stored: a screen that returns does not get the old ones.
- **Talking Tanks.** With `settings.talkingTanks` not `off`, the server makes a tank say a line by itself when it fires and when it is destroyed: the same `say { id, text }`, to those who show the field and to the player of the tank, so everyone sees the same bubble. The lines are our own, two lists in `shared/talk.ts`; which tank talks and what it says is drawn on the server, from a generator of the round that nothing else uses, as often as `settings.talkProbability` says, in per cent. With `all` every tank talks. With `computers` only the tanks of computer players do. Only single player, which runs the rules in the browser and tells them itself who its computer players are (`isComputer` of the options of `Rooms`), has tanks that talk: a room of the server, where people play every tank and talk for themselves, accepts the setting as before and its tanks say nothing by themselves whatever it is. The pages show the setting only in single player. A tank says one line for a shot, however many projectiles it is. A line of a tank is not something its player said: it does not count against `SAY_INTERVAL`, and a `say` of the player right after it is shown and takes its place. The other way round the tank waits: it says nothing by itself for five seconds after its player wrote something (`TALK_INTERVAL`), and in the live mode it says a line as it fires at most that often. Added in version 37 of the protocol.

## Errors

When the server refuses something, it answers `error { code, re }`, where `re` is the type of the message that was refused. An error that is not an answer to one message (`replaced`, `left-out`, a removed player or room, too many messages), `bad-message`, and a `wrong-version` for what is not a message of the server's version, have no `re`.

| Code             | Meaning                                                                                                                                                                                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `wrong-version`  | The client has another version of the protocol than the server.                                                                                                                                                                                                     |
| `bad-message`    | Not a message of the API: not JSON, an unknown type, a missing or wrong field.                                                                                                                                                                                      |
| `bad-token`      | The join code is not of a room (any more).                                                                                                                                                                                                                          |
| `too-many-codes` | The address has given too many codes that are not of a room lately; it can try again later.                                                                                                                                                                         |
| `no-room`        | There is no such room (any more).                                                                                                                                                                                                                                   |
| `no-session`     | The key does not open the room.                                                                                                                                                                                                                                     |
| `room-full`      | The room has its maximum number of players, or of spectators (`watch`).                                                                                                                                                                                             |
| `busy`           | The server has as many games as it takes: in all (200), online (50), or from this address (5, of which one online).                                                                                                                                                 |
| `bad-name`       | The name has a word that is not allowed in a public online game (`create` of a public room, `join` to one). Sent since version 54.                                                                                                                                  |
| `bad-text`       | The speech bubble has a word that is not allowed in a public online game. Added in version 54.                                                                                                                                                                      |
| `not-allowed`    | The client is not in a room, or its role may not do this.                                                                                                                                                                                                           |
| `wrong-phase`    | The room is not in a phase where this can be done, e.g. joining a game that has started.                                                                                                                                                                            |
| `reloading`      | The tank is still reloading after its last shot.                                                                                                                                                                                                                    |
| `no-weapon`      | There is no such weapon, or the player has none of it.                                                                                                                                                                                                              |
| `no-money`       | In the shop: the player does not have the money for it.                                                                                                                                                                                                             |
| `too-many`       | In the shop: the player has as many of the item as anyone can have.                                                                                                                                                                                                 |
| `destroyed`      | The tank of the player has been destroyed.                                                                                                                                                                                                                          |
| `not-your-turn`  | In the classic mode: it is not the turn of the player, or the player has already fired on this turn. In the synchronous mode: the player is ready, or the shots are in the air. In the Auto Defense turn: firing, or the player is not an owner who is still in it. |
| `muted`          | The host of the online room has muted the player: what it says is not shown.                                                                                                                                                                                        |
| `rate-limited`   | Too many messages.                                                                                                                                                                                                                                                  |
| `replaced`       | Another connection took over this screen or player. The connection is closed.                                                                                                                                                                                       |
| `left-out`       | The next hotseat game started without this player, who did not choose to play again. Its key no longer works.                                                                                                                                                       |

A connection that sends more than 40 messages within a second gets `rate-limited` once, and the extra messages are dropped. Each such second, and each message that is not of the API (`bad-message`), is an offence: a client with 10 of them within a minute is disconnected with the code 1008, and an address of which 3 clients have been disconnected so within five minutes gets no new connections until that time has passed (HTTP 429). Those it has go on. A client of another version than the server is not blamed for its messages, only for too many of them.

A client that is not in a room and has sent nothing for five minutes, not even a `ping`, is disconnected.

The limits of the server are defaults that its environment can change: `MAX_ROOMS`, `MAX_ONLINE_ROOMS`, `MAX_ROOMS_PER_ADDRESS`, `MAX_ONLINE_ROOMS_PER_ADDRESS`, `MAX_CONNECTIONS_PER_ADDRESS`, `MAX_NEW_CONNECTIONS_PER_ADDRESS`, `MAX_CONNECTIONS` and `ONLINE_LOBBY_TIME` (in seconds).

One address can have 60 connections at a time; more are refused before they are connections at all (HTTP 429). A whole hotseat game is behind one address, the screen and the phones alike, so the limit is generous. It can open 120 in a minute, and there can be 2000 connections in all (HTTP 503 when there are). Behind the proxy of the host (Render) the address is the one Cloudflare, which is in front of Render, tells in `CF-Connecting-IP`, and without that the first one of `X-Forwarded-For`; the server believes them only when `TRUST_PROXY` is set. A client can write `X-Forwarded-For` itself, but not `CF-Connecting-IP`, which Cloudflare writes over. The addresses of an IPv6 network (/64) count as one.

## Later

Not built:

- A checksum of the terrain now and then, as a safeguard: a screen whose terrain differs would ask for the whole `field` again. The terrains have not been seen to differ so far.
- A binary format for the snapshots of a round, if JSON turns out to be too large.
