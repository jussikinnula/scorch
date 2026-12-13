// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FADE_TIME, Music, MUSIC_VOLUME, Player, trackOf, tracksOf } from "./music";

/** An audio element of a test: it remembers what was done to it. */
class FakePlayer implements Player {
  volume = 1;
  currentTime = 0;
  duration = 120;
  playing = false;
  ended: (() => void) | null = null;
  constructor(public url: string) {}
  play() {
    this.playing = true;
  }
  pause() {
    this.playing = false;
  }
  addEventListener(_type: "ended", listener: () => void) {
    this.ended = listener;
  }
}

describe("the music", () => {
  const tracks = tracksOf({
    "../assets/music/title.mp3": "title",
    "../assets/music/game02.mp3": "game2",
    "../assets/music/game01.mp3": "game1",
    "../assets/music/game03.mp3": "game3",
    "../assets/music/market.mp3": "market",
    "../assets/music/victory.mp3": "victory",
    "../assets/music/readme.mp3": "readme"
  });
  let players: FakePlayer[];
  let music: Music;
  const playing = () => players.filter((player) => player.playing);

  beforeEach(() => {
    vi.useFakeTimers();
    players = [];
    music = new Music(
      tracks,
      (url) => {
        const player = new FakePlayer(url);
        players.push(player);
        return player;
      },
      () => 0
    );
  });
  afterEach(() => vi.useRealTimers());

  it("finds its pieces by the names of the files: the numbered ones are of the same track, in order", () => {
    expect(tracks).toEqual({
      title: ["title"],
      game: ["game1", "game2", "game3"],
      thunder: [],
      market: ["market"],
      victory: ["victory"],
      defeat: [],
      draw: []
    });
  });

  it("is silent until it is turned on, and then fades in what was asked for: never loud", () => {
    music.want("title");
    vi.advanceTimersByTime(5000);
    expect(players).toEqual([]);

    music.setEnabled(true);
    expect(playing().map((player) => player.url)).toEqual(["title"]);
    expect(players[0].volume).toBeLessThan(0.02);
    vi.advanceTimersByTime(FADE_TIME / 2);
    expect(players[0].volume).toBeGreaterThan(MUSIC_VOLUME * 0.4);
    expect(players[0].volume).toBeLessThan(MUSIC_VOLUME * 0.6);
    vi.advanceTimersByTime(FADE_TIME);
    expect(players[0].volume).toBeCloseTo(MUSIC_VOLUME);
    expect(MUSIC_VOLUME).toBeLessThanOrEqual(0.3);
    // Asking for the same again changes nothing
    music.want("title");
    vi.advanceTimersByTime(FADE_TIME);
    expect(players).toHaveLength(1);
  });

  it("fades the old piece out before the new one starts: never two at once", () => {
    music.setEnabled(true);
    music.want("title");
    vi.advanceTimersByTime(FADE_TIME * 2);
    music.want("market");
    for (let time = 0; time < FADE_TIME * 3; time += 50) {
      vi.advanceTimersByTime(50);
      expect(playing().length).toBeLessThanOrEqual(1);
      // The new one does not start while the old one is still heard
      if (players.length > 1) expect(players[0].playing).toBe(false);
    }
    expect(playing().map((player) => player.url)).toEqual(["market"]);
    expect(players[1].volume).toBeCloseTo(MUSIC_VOLUME);
    expect(players[0].volume).toBe(0);
  });

  it("goes where it is asked to last when the mind changes in the middle of a fade", () => {
    music.setEnabled(true);
    music.want("title");
    vi.advanceTimersByTime(FADE_TIME * 2);
    music.want("market");
    vi.advanceTimersByTime(FADE_TIME / 2);
    music.want("title");
    vi.advanceTimersByTime(FADE_TIME * 2);
    // The title music was not started again: it came back up
    expect(players).toHaveLength(1);
    expect(music.heard).toMatchObject({ track: "title" });
    expect(players[0].volume).toBeCloseTo(MUSIC_VOLUME);
  });

  it("plays the pieces of the game one after another, and the music of the end once", () => {
    music.setEnabled(true);
    music.want("game");
    vi.advanceTimersByTime(FADE_TIME * 2);
    expect(music.heard).toMatchObject({ track: "game", piece: 0 });
    players[0].playing = false;
    players[0].ended?.();
    vi.advanceTimersByTime(FADE_TIME * 2);
    expect(playing().map((player) => player.url)).toEqual(["game2"]);
    expect(players[1].volume).toBeCloseTo(MUSIC_VOLUME);

    music.want("victory");
    vi.advanceTimersByTime(FADE_TIME * 3);
    expect(playing().map((player) => player.url)).toEqual(["victory"]);
    // The music of the end is played once: when it is over the title music follows, not the victory again
    players[2].playing = false;
    players[2].ended?.();
    vi.advanceTimersByTime(FADE_TIME * 2);
    expect(playing().map((player) => player.url)).toEqual(["title"]);
    expect(players).toHaveLength(4);
  });

  describe("after the music of the end", () => {
    /** Plays the victory to its end, the way an audio element ends: faded out, then the event. */
    const fanfare = () => {
      music.setEnabled(true);
      music.want("victory");
      vi.advanceTimersByTime(FADE_TIME * 2);
      const victory = players[players.length - 1];
      expect(victory.url).toBe("victory");
      victory.currentTime = victory.duration;
      vi.advanceTimersByTime(100);
      expect(victory.volume).toBe(0);
      victory.playing = false;
      victory.ended?.();
    };

    it("fades the title music in: the end screen is not left silent", () => {
      fanfare();
      expect(music.heard).toMatchObject({ track: "title" });
      expect(players[players.length - 1].volume).toBeLessThan(0.02);
      vi.advanceTimersByTime(FADE_TIME / 2);
      expect(music.heard?.volume).toBeGreaterThan(MUSIC_VOLUME * 0.4);
      expect(music.heard?.volume).toBeLessThan(MUSIC_VOLUME * 0.6);
      vi.advanceTimersByTime(FADE_TIME);
      expect(music.heard).toMatchObject({ track: "title", volume: MUSIC_VOLUME });
      // The view still asks for the victory, and it is not played again
      music.want("victory");
      vi.advanceTimersByTime(FADE_TIME * 3);
      expect(playing().map((player) => player.url)).toEqual(["title"]);
      expect(players.filter((player) => player.url === "victory")).toHaveLength(1);
    });

    it("keeps to the title music when the music is switched off and on again", () => {
      fanfare();
      vi.advanceTimersByTime(FADE_TIME * 2);
      music.setEnabled(false);
      expect(playing()).toEqual([]);
      music.setEnabled(true);
      vi.advanceTimersByTime(FADE_TIME * 2);
      expect(playing().map((player) => player.url)).toEqual(["title"]);
      expect(players.filter((player) => player.url === "victory")).toHaveLength(1);
    });

    it("goes on into the game, or the title of the lobby, without starting the title again", () => {
      fanfare();
      vi.advanceTimersByTime(FADE_TIME * 2);
      const title = players[players.length - 1];
      // Back in the lobby: the title music already plays and goes on
      music.want("title");
      vi.advanceTimersByTime(FADE_TIME * 2);
      expect(playing()).toEqual([title]);
      // A new game, and at its end the victory once more
      music.want("game");
      vi.advanceTimersByTime(FADE_TIME * 3);
      expect(playing().map((player) => player.url)).toEqual(["game1"]);
      fanfare();
      expect(music.heard).toMatchObject({ track: "title" });
      expect(players.filter((player) => player.url === "victory")).toHaveLength(2);
    });

    it("fades in by the clock in a tab in the background, where a step comes only about once a second", () => {
      fanfare();
      expect(music.heard).toMatchObject({ track: "title", volume: 0 });
      // The browser held the steps back for a whole fade: the next one brings the music up all the way
      vi.setSystemTime(Date.now() + FADE_TIME);
      vi.advanceTimersByTime(50);
      expect(music.heard).toMatchObject({ track: "title", volume: MUSIC_VOLUME });
    });
  });

  it("fades the music of the end out when the view is left before it has ended", () => {
    music.setEnabled(true);
    music.want("victory");
    vi.advanceTimersByTime(FADE_TIME * 2);
    music.want("market");
    vi.advanceTimersByTime(FADE_TIME * 3);
    expect(playing().map((player) => player.url)).toEqual(["market"]);
    // Switched off and on during the music of the end, it is heard from its start
    music.want("victory");
    vi.advanceTimersByTime(FADE_TIME * 3);
    music.setEnabled(false);
    music.setEnabled(true);
    expect(playing().map((player) => player.url)).toEqual(["victory"]);
  });

  it("fades out towards the end of a piece and starts it again with a fade in: no cut where it loops", () => {
    music.setEnabled(true);
    music.want("title");
    vi.advanceTimersByTime(FADE_TIME * 2);
    expect(players[0].volume).toBeCloseTo(MUSIC_VOLUME);

    // Half a fade from its end it is half as loud, and at the end silent
    players[0].currentTime = players[0].duration - FADE_TIME / 2000;
    vi.advanceTimersByTime(100);
    expect(players[0].volume).toBeCloseTo(MUSIC_VOLUME / 2, 1);
    players[0].currentTime = players[0].duration;
    vi.advanceTimersByTime(100);
    expect(players[0].volume).toBe(0);
    players[0].playing = false;
    players[0].ended?.();

    // The same piece again, from silence
    expect(playing().map((player) => player.url)).toEqual(["title"]);
    expect(players).toHaveLength(2);
    expect(players[1].volume).toBeLessThan(0.02);
    vi.advanceTimersByTime(FADE_TIME * 2);
    expect(players[1].volume).toBeCloseTo(MUSIC_VOLUME);
  });

  it("pauses immediately when switched off even if the player ignores volume writes", () => {
    music = new Music(
      tracks,
      (url) => {
        const player = new FakePlayer(url);
        Object.defineProperty(player, "volume", { get: () => 1, set: () => {} });
        players.push(player);
        return player;
      },
      () => 0
    );
    music.want("title");
    music.setEnabled(true);
    music.want("game");
    vi.advanceTimersByTime(FADE_TIME * 2);
    expect(playing().map((player) => player.url)).toContain("game1");
    music.setEnabled(false);
    expect(playing()).toEqual([]);
    music.touched();
    vi.advanceTimersByTime(FADE_TIME * 2);
    expect(playing()).toEqual([]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("fades to silence for a track that has no files or when silence is requested", () => {
    music.want("title");
    music.setEnabled(true);
    vi.advanceTimersByTime(FADE_TIME * 2);
    expect(playing().map((player) => player.url)).toEqual(["title"]);
    music.want("defeat");
    vi.advanceTimersByTime(FADE_TIME * 3);
    expect(playing()).toEqual([]);
    music.want(null);
    vi.advanceTimersByTime(FADE_TIME * 3);
    expect(music.heard).toBeNull();
  });

  it("starts when the page is touched, if the browser did not let it start before that", async () => {
    let allowed = false;
    const blocked = new Music(tracks, (url) => {
      const player = new FakePlayer(url);
      player.play = () => {
        player.playing = allowed;
        return allowed ? Promise.resolve() : Promise.reject(new Error("not allowed"));
      };
      players.push(player);
      return player;
    });
    blocked.setEnabled(true);
    blocked.want("title");
    await vi.advanceTimersByTimeAsync(FADE_TIME);
    expect(playing()).toEqual([]);
    allowed = true;
    blocked.touched();
    expect(playing().map((player) => player.url)).toEqual(["title"]);
  });
});

describe("music that the browser holds back without telling", () => {
  it("is started again when the page is touched", () => {
    let plays = 0;
    const held: Player = {
      volume: 1,
      currentTime: 0,
      duration: 120,
      paused: true,
      // The browser does not start it, and its promise never settles
      play: () => {
        plays += 1;
        return new Promise<void>(() => {});
      },
      pause: () => {},
      addEventListener: () => {}
    };
    const music = new Music(tracksOf({ "m/title.mp3": "title" }), () => held);
    music.setEnabled(true);
    music.want("title");
    expect(plays).toBe(1);
    music.touched();
    expect(plays).toBe(2);
    // Once it plays, a touch does not start it again
    held.paused = false;
    music.touched();
    expect(plays).toBe(2);
    music.setEnabled(false);
  });
});

describe("the thunder music", () => {
  const create = (players: string[]) => (url: string) => {
    players.push(url);
    return new FakePlayer(url);
  };

  it("has its own pieces, by the names of the files", () => {
    const tracks = tracksOf({ "m/thunder02.mp3": "t2", "m/thunder01.mp3": "t1", "m/game01.mp3": "g1" });
    expect(tracks.thunder).toEqual(["t1", "t2"]);
    const started: string[] = [];
    // By chance from either of them
    const music = new Music(tracks, create(started), () => 0.9);
    music.setEnabled(true);
    music.want("thunder");
    expect(started).toEqual(["t2"]);
    music.setEnabled(false);
  });

  it("is the game music when there are no thunder pieces", () => {
    const started: string[] = [];
    const music = new Music(tracksOf({ "m/game01.mp3": "g1" }), create(started), () => 0);
    music.setEnabled(true);
    music.want("thunder");
    expect(started).toEqual(["g1"]);
    expect(music.heard?.track).toBe("game");
    music.setEnabled(false);
  });
});

describe("the track of a view", () => {
  it("is by the phase of the game, and at the end by how it went", () => {
    expect(trackOf(undefined)).toBe("title");
    expect(trackOf("lobby")).toBe("title");
    expect(trackOf("playing")).toBe("game");
    expect(trackOf("shop")).toBe("market");
    expect(trackOf("finished")).toBe("victory");
    expect(trackOf("finished", "won")).toBe("victory");
    expect(trackOf("finished", "lost")).toBe("defeat");
    expect(trackOf("finished", "draw")).toBe("draw");
    // A round under a storm sky has the thunder music, and only a round has
    expect(trackOf("playing", "won", true)).toBe("thunder");
    expect(trackOf("playing", "won", false)).toBe("game");
    expect(trackOf("shop", "won", true)).toBe("market");
  });
});
