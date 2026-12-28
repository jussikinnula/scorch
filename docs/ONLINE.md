# Online play

How the online mode is built. This was written as the design of phase 3, before it was built, from what [PLAN.md](PLAN.md) decides (2.1 "Online", 4.7, 4.8): what is reused, what is new, in which steps it was built, and which questions were open. It now tells how it is. All the steps are built.

## 1. What online is

Everyone plays on their own device, which shows both the playing field and the controls. There is no shared screen. The one who creates the room chooses whether it is public (in the list of open games, anyone can join) or private (joined only with its link or its code, which the lobby can copy and share).

The game itself is the same: the same rooms, rounds, turns, weapons, money and shop, run by the same server code. Online changes three things only:

1. **Who shows the field.** In hotseat one screen does. Online every player does.
2. **Who is the host.** In hotseat the screen is. Online a player is, and the role can pass to another player.
3. **How a room is found and joined.** In hotseat by the QR code on the screen. Online from a list or by a link.

## 2. What is reused as it is

| Part                                                                               | Why it needs no change                                                          |
| ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| The simulation (`shared/sim`)                                                      | It knows nothing of who watches.                                                |
| Rounds, turns, damage, money, the shop                                             | They are about players, not about devices.                                      |
| `aim`, `weapon`, `fire`, `say`, `buy`, `sell`, `ready`                             | A player sends them the same way from a phone or from the online view.          |
| `weapons`, `energy`, `reload`                                                      | They already go to the player they are about.                                   |
| The state of the room (`room`)                                                     | It already goes to everyone in the room.                                        |
| `Field`, `AimControl`, `FireControl`, `WeaponControl`, `Shop`, `Standings`, `Wind` | The online view is these components on one page, through the `Controller` view. |
| The version handshake, the rate limit, the type guards                             | They are per connection.                                                        |
| Returning after a lost connection (`resume`)                                       | A player key in the storage of the device, as now.                              |

## 3. What changes on the server

### 3.1 Those who show the field

Today the messages of the field (`field`, `shots`, `explode`, `terrain`, `aim` of the others, `say`) are sent to the screen of the room. They now go through one place in `server/rooms.ts`, `viewers(room)`, which answers "the screen" for a hotseat room and "every connected player" for an online room, and the spectators of the room in both (PLAN.md, "Watching a game").

Two details follow:

- A player's own `aim` is not echoed back to it (as now: the controller already shows what the player did), but the `aim` of every other tank is.
- A player who returns in the middle of a round gets the whole `field` as it is, as a screen does today, in addition to what a controller gets.

### 3.2 The host

"The host" and "the screen" used to be the same thing in the code. They are now two: what only the host may do is checked in one place (`isHost` in `server/rooms.ts`), which answers "the screen" for a hotseat room and the host player for an online room:

- A room has a **host**: the screen (hotseat) or one of the players (online).
- `settings`, `start`, `kick` and `lobby` are checked against the host, whoever it is.
- Online, when the host leaves for good or has been disconnected for longer than a grace time, the player who has been in the room the longest becomes the host (PLAN.md 2.1). The state of the room tells who the host is (`host: number | null`, the id of the player; null in hotseat).
- A hotseat room is removed when its screen has been away for five minutes. An online room has no screen: it is removed when it has had no connected player for five minutes.

### 3.3 Creating, finding and joining

New and changed messages (**done**, as described in [PROTOCOL.md](PROTOCOL.md)):

| From   | Message                                                                 | Meaning                                                                                                          |
| ------ | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Client | `create { mode: "online", name, public, settings, tank? }`              | Creates an online room. The creator is its first player and its host. Answered with `joined`.                    |
| Client | `list`                                                                  | Asks for the public rooms that can be joined. Answered with `rooms`.                                             |
| Server | `rooms { rooms: [{ room, token, host, players, settings, startsIn }] }` | The public rooms that are in the lobby and not full, with their settings and how long their lobby is still open. |
| Client | `join { token, name, tank?, team? }`                                    | As now. The token of an online room does not rotate: it is the link.                                             |
| Server | `joined { room, id, playerKey }`                                        | As now.                                                                                                          |

- **The link** of a private room is `#/join/<token>`, the same address a QR code leads to in hotseat. The code of an online room does not change and is valid while the room is in the lobby. Since protocol 18 it has six characters, like every room, and wrong tries are limited by address (see PROTOCOL.md).
- **The list** is asked for when the page of the online games (`#/online`) is opened, and refreshed every 5 seconds while it is shown. It is not pushed: there is no need for a subscription.
- **Nobody new joins once the game has started**, as in hotseat. A room that has started is not in the list.

### 3.4 Pausing

A hotseat game is told to be paused while its screen is away. An online room has nothing like that: a player who is away is skipped when the turn clock runs out (classic) or simply does not fire (live), exactly as a disconnected phone today.

## 4. What changes in the frontend

- **The front page** has the three ways to play: single player, a hotseat game and the online games. The online games have a page of their own (`#/online`) with the list of public games to join, and a page for creating one (`#/online/new`) with a name, the tank, a choice of public or private and the settings.
- **`#/play/<room>`** is the online view: in the lobby the list of players, the settings of the game to read and the link to copy; in a round the `Field` with the controls of the controller under it; between rounds the shop; at the end the standings.
- **The layout of a round** is that of the original (**done**): a narrow bar at the top with what the player needs to aim and fire (the name, the energy, the wind, the angle, the power, the weapon and the fire button), and the playing field under it with the rest of the window. The angle and the power are numbers with buttons that repeat while they are held, so the bar works by touch too; on a phone the controls are a panel of rows under the field, or held sideways beside it (PLAN.md 4.7), and the phone is best held sideways. On a desktop the bar is one row while everything on it fits, and goes on to a second row where the room ends when the player owns much; the turn asks for the same room whatever it says, so that the rows stay the same as the turn passes on, and only its text is cut when it is long, never the clock. On a desktop the keys work as in the original: the arrows turn the turret and set the power (with Shift in bigger steps, Page Up and Page Down in bigger still), the space bar fires and Tab changes the weapon.
- **The settings of a game** are a component of their own (`LobbySettings`), used by the setup of a hotseat game, of an online game and of single player.

## 5. Protections (PLAN.md 4.8)

Hotseat is played among people in one room. A public online game is not, so these come with it:

| Protection                                    | State                                                                                                                                                     |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every input checked on the server             | Done: type guards, the turn, the reload, what the player has.                                                                                             |
| A limit on messages per connection            | Done: 40 a second, each at most 1024 bytes.                                                                                                               |
| The host can remove a player                  | Done: the screen of a hotseat room, the host of an online room.                                                                                           |
| A limit on the length and characters of names | Done.                                                                                                                                                     |
| A word filter for names and speech bubbles    | Done (#492): in public rooms, a text with a listed word is refused. See "The word filter".                                                                |
| The host can mute a player                    | Done (#417): for everyone in the room, its speech bubbles and its name. Any player can also mute another on its own device.                               |
| A limit on rooms and connections per address  | Done: 5 rooms, 60 connections, and 120 new connections in a minute. Behind Render the address comes from `CF-Connecting-IP`, which a client cannot write. |
| A limit on the connections in all             | Done: 2000.                                                                                                                                               |
| Clients that misbehave are disconnected       | Done (#578): those that keep sending too much or what is not of the API, and those that are in no room and silent. See PROTOCOL.md.                       |
| A limit on the number of rooms in all         | Done: 200.                                                                                                                                                |

### 5.1 Muting

A player can be muted in an online game in two ways (#417). Neither touches the game: a muted player aims, fires, buys and scores as before.

- **On one's own device.** Every player can mute another with Mute, in the list of the players of the lobby or under Mute players in the System menu during a round. Its name is then shown as "Player 3" (the number of its colour) and its speech bubbles are not shown, on that device only. Nobody is told, the server included. It lasts as long as the tab is open in the room, and is kept when the page is loaded again. A new player who gets the number of one who was muted and left is not muted.
- **By the host, for everyone.** The host's Mute mutes for everyone in the room: the server refuses what the player says and sends its name as "Player 3" to everyone, itself included, so its real name is not sent at all. The muted player sees that it cannot say anything. The host can unmute. It lasts as long as the room. Not in hotseat, where the players are in one room together.

### 5.2 The word filter

In a public game anyone can come in, so a name or a speech bubble with a word of a short list is refused there (#492). The list is `shared/wordFilter.ts`: slurs and the coarsest insults, in English and in Finnish. It is not for swearing at a missed shot.

- **Refused, not covered.** The text is not shown with stars in it: the player is told that it is not allowed in a public game, and writes something else. Which word it was is not told, so that the list cannot be found out by trying.
- **On the page first, then on the server.** The page asks the filter before it sends, so the player is told at once and what was written stays to be changed. The server asks the same filter, and refuses what a changed page sends (`bad-name`, `bad-text`).
- **Only public rooms.** A private room, a hotseat game and single player are among people who know each other, and are not filtered. The name of one who joins a public game is refused by the server, as the join page does not know which kind of room its code is of.
- **What it sees through:** the size of the letters, accents, spaces and dots between the letters ("s h i t"), digits and signs for letters ("sh1t"), and a letter written many times. Each listed word says where in a word of the text it must be (the whole word, its start, or anywhere), so that innocent words that hold one are let through: Scunthorpe, shiitake, the Finnish "sovittu".
- **What it does not see:** a word cut in two ("fu ck"), other alphabets, and whatever is not on the list. Muting is for that.

A word is added or taken away in a pull request, as any other change.

Reporting a player is #502, and storing and reviewing the reports, with a human reviewer and an optional language model, is #493: both after 1.0.0. How a mute could follow a player from one room to another before there are accounts is decided there.

## 6. Steps

Each step was merged and tried on its own, and hotseat kept working after each.

1. **Viewers and host on the server, and the settings of the lobby as a component**, with no new messages. **Done**: hotseat is unchanged, and the tests passed as they were.
2. **Online rooms on the server** (**done**): `create { mode: "online" }`, the fixed token, players as viewers, the host passing on, removing an empty room. Tested with bare connections, as the rooms are today. The protocol version is raised.
3. **The online view** (**done**): `#/play/<room>` with the lobby and a round, first for a wide screen. Two browser windows can play a whole game through a private link.
4. **The layout of a round as in the original, and the keys** (**done**).
5. **Public rooms** (**done**): `list`, the list on the front page, and the limits per address.
6. **The word filter and muting**: both done (#417, #492).

## 7. Decided

- **The host plays as everyone else does.** Being the host matters only for setting the game up: the settings, starting, removing players.
- **An online game goes on to its end** with those who are left, also with one player. When the last player leaves, the room is gone.
- **A host that loses its connection is waited for ten seconds** (`HOST_GRACE`). After that the player who has been in the room the longest becomes the host. A host that leaves is replaced at once.
- **The settings of an online room are fixed when it is created.** The one who creates the room chooses them on the front page, and they cannot be changed after that: those who see the room in the list choose it by its settings.
- **The list of public games** shows the settings of each, has those with the most players first, and can be narrowed to classic, live or synchronous games. A full room has started and is not in it.
- **The lobby of an online room is open for five minutes.** Then the game starts by itself with those who are there, or the room is closed if nobody else came. So a room nobody comes to does not stay in the list.
- **One address can have one online room at a time**, and five rooms in all.
- **There are at most 50 online rooms** at a time. This and the other limits are defaults that the environment of the server can change.

## 8. Open questions

These were open when online was designed. What they are now:

1. **Is the shop time the same online?** Sixty seconds is short among friends in one room and long among strangers. For now it is the same, 60 seconds (`SHOP_TIME`).
2. **Can a public room be watched** without playing? **Decided** (#419): any room, public or private, can be watched with its code, at `#/watch/<code>`, also in the middle of a game (PROTOCOL.md, "Spectators"). The list still shows only rooms in their lobby, to join: a game in progress is not listed to watch.
3. **Which words does the filter refuse**, and in which languages? **Decided** (#492): a short list of slurs and the coarsest insults in English and in Finnish (`shared/wordFilter.ts`), in public rooms only. See "The word filter".
4. ~~**The free plan of Render sleeps**~~ **Decided:** the backend is on the Starter plan of Render, which is always on, so the list of public games is not emptied by a sleeping server. The ads pay for it (#174, README.md "Ads").
