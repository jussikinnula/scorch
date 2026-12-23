import { useSyncExternalStore } from "react";

/**
 * How finely this device draws the playing field (issue 413): one description that the renderer reads, so that a
 * phone can draw fewer pixels and fewer decorative particles than a large screen. It is chosen on the device and
 * remembered there, as the look and the sound are; it changes nothing of the game itself, so that two screens of the
 * same round can draw it at different qualities. What is needed to play (the field, the tanks, the shots, the
 * craters, the names, the wind, the controls) is drawn at every quality.
 */

/** The qualities that can be chosen. Auto lets the device decide from how fast it draws. */
export type QualityChoice = "auto" | "performance" | "balanced" | "ultra";
export type QualityLevel = Exclude<QualityChoice, "auto">;

export interface Quality {
  level: QualityLevel;
  /** At most so many pixels of the canvas to one pixel of the page, each way. */
  ratio: number;
  /** At most so many pixels of the canvas in all, in millions: a 4K TV or a large display gets no more. */
  megapixels: number;
  /** At least so many, where the budget in all would give fewer: a field is not drawn much coarser than the page. */
  least: number;
  /** How much of the purely decorative particles is drawn, from 0 to 1: the flakes of snow, the puffs of smoke and the dust and dirt that riot bombs throw. */
  particles: number;
  /** Whether the dirt is lit by the shape of its surface (surfaceLight.ts), which a slow phone pays for when it is carved. */
  surfaceLight: boolean;
  /** Whether the tanks, the wrecks and the trees cast a soft shadow on the dirt (contactShadows.ts), in each frame. */
  shadows: boolean;
}

/** The qualities from the lightest to the finest. Ultra is the game as it was drawn before there was a choice. */
export const QUALITY_LEVELS: readonly QualityLevel[] = ["performance", "balanced", "ultra"];

export const QUALITIES: Record<QualityLevel, Quality> = {
  // About Full HD in all, which a 4K TV shows enlarged, and half the decorative particles
  performance: {
    level: "performance",
    ratio: 1.5,
    megapixels: 2.1,
    least: 0.5,
    particles: 0.5,
    surfaceLight: false,
    shadows: false
  },
  // All of the look, but no more than two pixels to one of the page, which the eye does not tell from three on a
  // phone, and no more than 4K in all
  balanced: { level: "balanced", ratio: 2, megapixels: 8.3, least: 1, particles: 1, surfaceLight: true, shadows: true },
  ultra: {
    level: "ultra",
    ratio: Infinity,
    megapixels: Infinity,
    least: 1,
    particles: 1,
    surfaceLight: true,
    shadows: true
  }
};

export const QUALITY_KEY = "scorch.quality";

/** The choices in the order the switch steps through them. */
export const QUALITY_CHOICES: readonly QualityChoice[] = ["auto", "performance", "balanced", "ultra"];

/**
 * How many pixels of the canvas there are to one of the page at a quality: as many as the device has, but no more
 * than the quality allows, each way and in all, and no fewer than its least. `width` and `height` are in pixels of
 * the page.
 */
export function canvasRatio(device: number, width: number, height: number, quality: Quality) {
  const dense = device > 0 ? device : 1;
  const byCount = Math.sqrt((quality.megapixels * 1e6) / Math.max(1, width * height));
  return Math.max(Math.min(quality.least, dense), Math.min(dense, quality.ratio, byCount));
}

const listeners = new Set<() => void>();
const changed = () => listeners.forEach((listener) => listener());

function stored(): QualityChoice {
  try {
    const value = window.localStorage.getItem(QUALITY_KEY);
    return (QUALITY_CHOICES as readonly string[]).includes(value ?? "") ? (value as QualityChoice) : "auto";
  } catch {
    return "auto";
  }
}

/** Chooses the quality, and remembers it on the device. "auto" forgets the choice, so that the device decides again. */
export function setQualityChoice(choice: QualityChoice) {
  try {
    if (choice === "auto") window.localStorage.removeItem(QUALITY_KEY);
    else window.localStorage.setItem(QUALITY_KEY, choice);
  } catch {
    // A browser that keeps nothing (a private window, a setting) is on Auto again on the next visit
  }
  changed();
}

/** The choice after this one, for a switch that steps through them. */
export const nextQualityChoice = (choice: QualityChoice): QualityChoice =>
  QUALITY_CHOICES[(QUALITY_CHOICES.indexOf(choice) + 1) % QUALITY_CHOICES.length];

function subscribe(listener: () => void) {
  listeners.add(listener);
  // The choice is changed in another tab of the game
  const storage = (event: StorageEvent) => event.key === QUALITY_KEY && listener();
  window.addEventListener("storage", storage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", storage);
  };
}

/** The quality the player has chosen on this device. */
export function useQualityChoice(): QualityChoice {
  return useSyncExternalStore(subscribe, stored, () => "auto" as QualityChoice);
}

/**
 * Auto: Balanced, until this device has drawn slowly; then Performance for as long as the page is open. It is judged
 * by the time between the frames, in two ways (issue 509). Slowness that lasts: windows of a couple of seconds in a
 * row in which a good share of the frames are slow. Slowness that comes in bursts, as on a TV that draws a quiet
 * round well and a blast at ten frames a second: so many frames that are seen as a jerk within a minute, however
 * fast the frames between them are. One long frame (a round that starts, the first sound) is one slow frame in both,
 * and changes nothing alone. It only steps down, and only once, so that it never jumps between the qualities; the
 * player can choose any of them by hand. It does not touch the clock of the game.
 */
export const AUTO = {
  start: "balanced" as QualityLevel,
  /** How long a window of frames is, in milliseconds. */
  window: 2000,
  /** A frame longer than this is slow: under 40 frames a second. */
  slowFrame: 25,
  /** A window is slow when more than this share of its frames are. */
  slowShare: 0.3,
  /** After so many slow windows in a row Auto steps down. */
  slowWindows: 3,
  /** A frame longer than this is a stutter, a jerk that is seen: under 20 frames a second. */
  stutter: 50,
  /**
   * After so many stutters within `stutterTime` Auto steps down, whatever is between them. Measured (issue 513): a
   * fast desktop has 8 at the most in a session of the bench, three of them the start of its round, and a 4K screen
   * with a slowed main thread, a TV, has 7 to 26 in a heavy one, and half of that at Performance.
   */
  stutters: 12,
  /** How long a stutter is remembered, in milliseconds. */
  stutterTime: 60000
};

export class AutoQuality {
  level: QualityLevel = AUTO.start;
  private from = -1;
  private last = -1;
  private frames = 0;
  private slow = 0;
  private slowWindows = 0;
  /** When the stutters still remembered were, the oldest first. */
  private stutters: number[] = [];

  /**
   * Tells that no frames are drawn for a while for another reason than slowness: the tab is hidden, or the field is
   * taken away. The time to the next frame is then not judged. A long time between two frames with no such word is
   * slowness: a very slow device draws all of its frames so (issue 509).
   */
  pause() {
    [this.from, this.last] = [-1, -1];
  }

  /** Tells that a frame was drawn at the time `at` (performance.now()); returns the level to draw at. */
  frame(at: number): QualityLevel {
    const gap = this.last < 0 ? 0 : at - this.last;
    const first = this.last < 0;
    this.last = at;
    if (this.from < 0) [this.from, this.frames, this.slow] = [at, 0, 0];
    if (first || this.level === QUALITY_LEVELS[0]) return this.level;
    this.frames++;
    if (gap > AUTO.slowFrame) this.slow++;
    if (gap > AUTO.stutter) this.stutters.push(at);
    while (this.stutters.length && this.stutters[0] <= at - AUTO.stutterTime) this.stutters.shift();
    let down = this.stutters.length >= AUTO.stutters;
    if (at - this.from >= AUTO.window) {
      this.slowWindows = this.slow / this.frames > AUTO.slowShare ? this.slowWindows + 1 : 0;
      down ||= this.slowWindows >= AUTO.slowWindows;
      [this.from, this.frames, this.slow] = [at, 0, 0];
    }
    if (down) {
      this.level = QUALITY_LEVELS[QUALITY_LEVELS.indexOf(this.level) - 1];
      // The lower quality is judged anew
      [this.slowWindows, this.stutters] = [0, []];
      autoChanged();
    }
    return this.level;
  }
}

/** The Auto of this page: one for all the fields of the page, which are drawn by the same device. */
export const auto = new AutoQuality();
// A hidden tab draws no frames, and the time it was hidden is not slowness
if (typeof document !== "undefined")
  document.addEventListener("visibilitychange", () => document.visibilityState === "hidden" && auto.pause());
const autoListeners = new Set<() => void>();
const autoChanged = () => autoListeners.forEach((listener) => listener());
const subscribeAuto = (listener: () => void) => {
  autoListeners.add(listener);
  return () => void autoListeners.delete(listener);
};

/** The quality that a choice draws at now. */
export const qualityOf = (choice: QualityChoice, autoLevel: QualityLevel = auto.level): Quality =>
  QUALITIES[choice === "auto" ? autoLevel : choice];

/** The choice of this device and the quality it draws at now; both change when the choice or Auto does. */
export function useQuality(): { choice: QualityChoice; quality: Quality } {
  const choice = useQualityChoice();
  const autoLevel = useSyncExternalStore(
    subscribeAuto,
    () => auto.level,
    () => AUTO.start
  );
  return { choice, quality: qualityOf(choice, autoLevel) };
}
