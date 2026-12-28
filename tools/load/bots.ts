import WebSocket from "ws";

import {
  AIM_INTERVAL,
  ClientMessage,
  defaultSettings,
  RoomSettings,
  RoomState,
  ServerMessage,
  socketPath
} from "../../shared/protocol";

/** What the bots have seen, for all of them together. */
export class Tally {
  /** How long the answers to the pings took, in milliseconds. */
  pings: number[] = [];
  shots = 0;
  errors: Record<string, number> = {};
  /** Connections that ended without the bot closing them. */
  lost = 0;

  reset() {
    this.pings = [];
    this.shots = 0;
    this.errors = {};
    this.lost = 0;
  }
}

/** The messages a bot does something with. The rest, which are most of them, are not even parsed. */
const READ = /^\{"type":"(hello|pong|error|created|joined|token|room|weapons|reload)"/;

const between = (from: number, to: number) => from + Math.random() * (to - from);
const whole = (from: number, to: number) => Math.round(between(from, to));
const oneOf = <Item>(items: Item[]) => items[Math.floor(Math.random() * items.length)];

/** A connection. It does nothing by itself: a screen or a spectator is no more than this. */
export class Bot {
  state: RoomState | null = null;
  private socket!: WebSocket;
  private closed = false;
  private readonly waiting = new Map<string, ((message: never) => void)[]>();

  constructor(
    private readonly url: string,
    protected readonly tally: Tally
  ) {}

  async connect() {
    const greeted = this.next("hello");
    const socket = new WebSocket(`${this.url}${socketPath()}`);
    this.socket = socket;
    socket.on("error", () => undefined);
    socket.on("close", () => {
      if (!this.closed && socket === this.socket) this.tally.lost += 1;
    });
    socket.on("message", (data) => {
      const text = String(data);
      if (!READ.test(text)) return;
      const message: ServerMessage = JSON.parse(text);
      this.hear(message);
      const waiting = this.waiting.get(message.type) ?? [];
      this.waiting.delete(message.type);
      waiting.forEach((resolve) => resolve(message as never));
    });
    await greeted;
  }

  send(message: ClientMessage) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }

  /** The next message of a type. */
  next<Type extends ServerMessage["type"]>(type: Type) {
    return new Promise<Extract<ServerMessage, { type: Type }>>((resolve) => {
      this.waiting.set(type, [...(this.waiting.get(type) ?? []), resolve]);
    });
  }

  /** Measures how long the server takes to answer. */
  async ping() {
    const start = performance.now();
    const { socket } = this;
    if (socket.readyState !== WebSocket.OPEN) return;
    const answer = this.next("pong");
    this.send({ type: "ping" });
    await answer;
    // One that was cut in between got its answer to a later ping
    if (socket === this.socket) this.tally.pings.push(performance.now() - start);
  }

  /** Stops reading, as a device whose network has become too slow for what it is sent. */
  stall() {
    this.socket.pause();
  }

  /** Cuts the connection, as when the network goes. */
  cut() {
    this.closed = true;
    this.socket.terminate();
  }

  /** Connects again after a cut. */
  async reconnect() {
    await this.connect();
    this.closed = false;
  }

  close() {
    this.closed = true;
    this.socket.terminate();
  }

  protected hear(message: ServerMessage) {
    if (message.type === "room") this.state = message.state;
    else if (message.type === "error") this.tally.errors[message.code] = (this.tally.errors[message.code] ?? 0) + 1;
  }
}

/** A player, who aims, fires and shops at the pace of a person. */
export class PlayerBot extends Bot {
  id = -1;
  key = "";
  private room = "";
  private weapons: Record<string, number> = {};
  /** Busy with something, or waiting until there is something to do. */
  private busy = false;
  private notBefore = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  play() {
    this.timer = setInterval(
      () => {
        if (!this.busy && Date.now() >= this.notBefore) void this.act();
      },
      whole(400, 600)
    );
  }

  async resume() {
    await this.reconnect();
    const back = this.next("joined");
    this.send({ type: "resume", room: this.room, playerKey: this.key });
    await back;
  }

  override close() {
    if (this.timer) clearInterval(this.timer);
    super.close();
  }

  protected override hear(message: ServerMessage) {
    super.hear(message);
    if (message.type === "joined") {
      this.id = message.id;
      this.key = message.playerKey;
      this.room = message.room;
    } else if (message.type === "weapons") this.weapons = message.counts;
    else if (message.type === "reload") this.notBefore = Date.now() + message.time + between(200, 1500);
  }

  private async act() {
    const { state } = this;
    if (!state) return;
    this.busy = true;
    if (state.phase === "shop" && !state.shop?.ready.includes(this.id)) await this.shop();
    else if (state.phase === "playing" && state.alive.includes(this.id) && this.mayFire(state)) await this.shoot(state);
    this.busy = false;
  }

  private mayFire({ turn, volley, settings }: RoomState) {
    if (settings.turns === "classic") return turn?.player === this.id;
    if (settings.turns === "synchronous") return volley !== null && !volley.ready.includes(this.id);
    return true;
  }

  private async shop() {
    await pause(between(2000, 5000));
    for (let i = 0; i < 4; i++) {
      this.send({ type: "buy", weapon: oneOf(LARGE) });
      await pause(300);
    }
    this.send({ type: "ready" });
    this.notBefore = Date.now() + 1000;
  }

  private async shoot({ settings }: RoomState) {
    // In turns one looks at the field first, in a live game there is no time for that
    await pause(settings.turns === "live" ? between(200, 800) : between(1500, 4000));
    const owned = LARGE.filter((weapon) => this.weapons[weapon] > 0);
    if (owned.length > 0) this.send({ type: "weapon", weapon: oneOf(owned) });
    // Turning the turret sends as often as the game does while a button is held
    let angle = whole(30, 150);
    const power = whole(250, 900);
    for (let left = whole(15, 40); left > 0; left--) {
      angle = Math.max(10, Math.min(170, angle + oneOf([-1, 1])));
      this.send({ type: "aim", angle, power });
      await pause(AIM_INTERVAL);
    }
    this.send({ type: "fire" });
    this.tally.shots += 1;
    // In a live game the server tells when to go on (reload); in turns the shot has to come down first
    this.notBefore = Date.now() + (settings.turns === "live" ? 2000 : 8000);
  }
}

/** The weapons that are the most work for the server: many projectiles, much dirt or long burning. */
const LARGE = ["nuke", "mirv", "deaths-head", "funky-bomb", "napalm", "hot-napalm", "heavy-digger", "leap-frog"];

export const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface RoomPlan {
  mode: "online" | "hotseat";
  players: number;
  spectators?: number;
  /** How many of the spectators stop reading what they are sent. */
  stalled?: number;
  settings?: Partial<RoomSettings>;
}

/** A room and the bots in it. */
export class RoomOfBots {
  readonly players: PlayerBot[] = [];
  readonly others: Bot[] = [];

  constructor(
    private readonly url: string,
    private readonly tally: Tally
  ) {}

  get bots(): Bot[] {
    return [...this.players, ...this.others];
  }

  async open({ mode, players, spectators = 0, stalled = 0, settings }: RoomPlan) {
    // So many rounds that the game does not end during the test
    const all: RoomSettings = { ...defaultSettings(), rounds: 1000, maxPlayers: players, ...settings };
    let token: string;
    const add = async () => {
      const player = new PlayerBot(this.url, this.tally);
      await player.connect();
      this.players.push(player);
      return player;
    };
    const join = async () => {
      const player = await add();
      const joined = player.next("joined");
      player.send({ type: "join", token, name: "Bot" });
      await joined;
    };
    let screen: Bot | null = null;
    if (mode === "online") {
      const host = await add();
      const told = host.next("token");
      host.send({ type: "create", mode, name: "Bot", public: false, settings: all });
      ({ token } = await told);
    } else {
      screen = new Bot(this.url, this.tally);
      await screen.connect();
      this.others.push(screen);
      const told = screen.next("token");
      screen.send({ type: "create", mode });
      ({ token } = await told);
      screen.send({ type: "settings", settings: all });
    }
    for (let i = 0; i < spectators; i++) {
      const spectator = new Bot(this.url, this.tally);
      await spectator.connect();
      this.others.push(spectator);
      const told = spectator.next("room");
      spectator.send({ type: "watch", token });
      await told;
      if (i < stalled) spectator.stall();
    }
    // An online room starts by itself when it is full
    while (this.players.length < players) await join();
    screen?.send({ type: "start" });
    this.players.forEach((player) => player.play());
  }

  /** Everyone's connection is cut and made again at once, as after a break in the network. */
  async reconnectPlayers() {
    this.players.forEach((player) => player.cut());
    await Promise.all(this.players.map((player) => player.resume()));
  }

  close() {
    this.bots.forEach((bot) => bot.close());
  }
}
