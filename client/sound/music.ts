import { RoomPhase } from "../../shared/protocol";

/**
 * The music of the game: one piece at a time. When the piece changes, the one that plays fades out
 * to silence and only then the new one fades in: they are never heard on top of each other. A piece
 * also fades out towards its own end and starts again, or the next one starts, with a fade in: the
 * music transitions without a cut when the browser supports volume changes. Turning music off pauses it immediately.
 * The music of the end of a game is played once, and then the title music fades in.
 */

/** What can be asked to play: the pieces by what they are for. "game" is several pieces, played one after another. */
export type Track = "title" | "game" | "thunder" | "market" | "victory" | "defeat" | "draw";

/** How a game ended for the one who watches. */
export type Ending = "won" | "lost" | "draw";

/** How loud the music is at its loudest, from 0 to 1: it is a background, under the effects and the talk of the players. */
export const MUSIC_VOLUME = 0.25;
/** How long a piece takes to fade out or in, in milliseconds. */
export const FADE_TIME = 1500;
/** How often the volume is changed during a fade, in milliseconds: a tab in the background is stepped less often, and its fades go by the clock. */
const FADE_STEP = 50;
/** What is played in place of a track that has no pieces: a round under a storm without thunder music has the game music. */
const INSTEAD: Partial<Record<Track, Track>> = { thunder: "game" };
/** The pieces that are played once and not started again when they end. */
const ONCE: Track[] = ["victory", "defeat", "draw"];
/** What fades in when a piece that is played once has ended: the end screen of a game is not left silent. */
const AFTER: Partial<Record<Track, Track>> = { victory: "title", defeat: "title", draw: "title" };

/** The part of an audio element that the music needs: also what a test gives in its place. */
export interface Player {
  volume: number;
  /** How far the piece has played and how long it is, in seconds. The length is not known before the file has started to load. */
  currentTime: number;
  duration: number;
  /** Whether the piece stands still: also when the browser did not let it start and did not say so. */
  paused?: boolean;
  play(): Promise<void> | void;
  pause(): void;
  addEventListener(type: "ended", listener: () => void): void;
}

/**
 * The music a view plays: the title music outside a game and while a game waits for its players,
 * the game music during a round (the thunder music when the round has a storm sky), the market music in the shop, and at the end of a game the music
 * of a victory, of a defeat or of a draw.
 *
 * @param ending How the game ended for the one who watches, when it is over. On the big screen of a
 *   hotseat game there is a winner to celebrate, or a draw.
 * @param storm Whether the round has a storm sky.
 */
export function trackOf(phase: RoomPhase | undefined, ending: Ending = "won", storm = false): Track {
  if (phase === "playing") return storm ? "thunder" : "game";
  if (phase === "shop") return "market";
  if (phase === "finished") return ending === "won" ? "victory" : ending === "draw" ? "draw" : "defeat";
  return "title";
}

/** The addresses of the pieces of each track, from the names of the music files: game01.mp3 and game02.mp3 are both of "game". */
export function tracksOf(files: Record<string, string>): Record<Track, string[]> {
  const tracks: Record<Track, string[]> = {
    title: [],
    game: [],
    thunder: [],
    market: [],
    victory: [],
    defeat: [],
    draw: []
  };
  for (const path of Object.keys(files).sort()) {
    const name = path.replace(/^.*\//, "").replace(/\.[^.]+$/, "");
    const track = (Object.keys(tracks) as Track[]).find((candidate) => name.replace(/\d+$/, "") === candidate);
    if (track) tracks[track].push(files[path]);
  }
  return tracks;
}

export class Music {
  /** What should be heard, whether or not the music is on. */
  private wanted: Track | null = null;
  private enabled = false;
  private playing: { track: Track; piece: number; player: Player; volume: number } | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  /** A piece that is played only once has been played to its end: it is not started again until something else has been asked for. */
  private finished: Track | null = null;
  /** The browser did not let the music start: it does only after the user has touched the page. */
  private blocked = false;
  /** When the volume was last changed, by the clock. */
  private stepped = 0;

  constructor(
    private tracks: Record<Track, string[]>,
    private create: (url: string) => Player,
    private random: () => number = Math.random
  ) {}

  /** Asks for a track to be played from now on, or for silence. Asking for what already plays changes nothing. */
  want(track: Track | null) {
    if (track !== this.wanted) this.finished = null;
    this.wanted = track;
    this.run();
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    if (enabled) {
      this.run();
    } else {
      this.stop();
      if (this.timer !== null) clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** The user touched the page: music that the browser did not let start is started now. */
  touched() {
    // Not every browser tells that it did not let the music start: a piece that stands still is tried again too
    if (!this.playing || (!this.blocked && this.playing.player.paused !== true)) return;
    this.blocked = false;
    this.start(this.playing.player);
  }

  /** What is heard right now, for the tests. */
  get heard() {
    return this.playing
      ? { track: this.playing.track, piece: this.playing.piece, volume: this.playing.player.volume }
      : null;
  }

  private stop() {
    const player = this.playing?.player;
    this.playing = null;
    this.blocked = false;
    player?.pause();
  }

  private get target() {
    if (!this.enabled || !this.wanted) return null;
    // After the music of the end has been played, what follows it is wanted in its place
    const wanted = this.wanted === this.finished ? AFTER[this.wanted] : this.wanted;
    if (!wanted) return null;
    const track = this.tracks[wanted].length > 0 ? wanted : INSTEAD[wanted];
    return track && this.tracks[track].length > 0 ? track : null;
  }

  private run() {
    if (this.timer === null) {
      this.stepped = Date.now();
      this.timer = setInterval(() => this.step(), FADE_STEP);
    }
    this.step();
  }

  /**
   * One step of a fade: down while something else is wanted than what plays, then up with what is
   * wanted, and down again when the piece is about to end.
   */
  private step() {
    // By the time that has gone: a browser steps a tab in the background only about once a second
    const now = Date.now();
    const change = (MUSIC_VOLUME * Math.max(0, now - this.stepped)) / FADE_TIME;
    this.stepped = now;
    const { playing, target } = this;
    if (playing && playing.track !== target) {
      // Some mobile browsers ignore writes to the audio element's volume.
      playing.volume = Math.max(0, playing.volume - change);
      playing.player.volume = playing.volume;
      if (playing.volume === 0) this.stop();
    } else if (!playing && target && target !== this.finished) {
      // The pieces of a track with several are played one after another, from any of them
      this.begin(target, Math.floor(this.random() * this.tracks[target].length));
    } else if (playing) {
      // As loud as the fade in has got to, and no louder than the end of the piece lets it be
      const left = (playing.player.duration - playing.player.currentTime) * 1000;
      const ending = Number.isFinite(left) ? Math.max(0, Math.min(1, left / FADE_TIME)) * MUSIC_VOLUME : MUSIC_VOLUME;
      playing.volume = Math.min(ending, MUSIC_VOLUME, playing.volume + change);
      playing.player.volume = playing.volume;
    } else if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  private begin(track: Track, piece: number) {
    const pieces = this.tracks[track];
    const player = this.create(pieces[piece]);
    player.volume = 0;
    player.addEventListener("ended", () => {
      if (this.playing?.player !== player) return;
      this.playing = null;
      // What is played once is over, and what follows it fades in. The rest go on: the next piece of the track, or the same one again
      if (ONCE.includes(track)) this.finished = track;
      else if (this.target === track) this.begin(track, (piece + 1) % pieces.length);
      this.run();
    });
    this.blocked = false;
    this.playing = { track, piece, player, volume: 0 };
    this.start(player);
  }

  private start(player: Player) {
    try {
      const started = player.play();
      if (started) {
        started.catch(() => {
          if (this.playing?.player === player) this.blocked = true;
        });
      }
    } catch {
      // No sound here: the game goes on without the music
    }
  }
}
