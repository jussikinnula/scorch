/**
 * Talking Tanks: the lines a tank says by itself in a speech bubble, when it fires and when it is destroyed.
 * The original reads its lines from two files that come with it (docs/ORIGINAL.md); those are under its
 * copyright, so every line here is our own. A line is at most MAX_SAY_LENGTH characters, as any speech bubble.
 */
import type { RoomSettings } from "./protocol";
import type { Random } from "./sim/random";

/**
 * The shortest time between two lines a tank says by itself when it fires in the live mode, in milliseconds,
 * and how long it says nothing by itself after its player wrote something: as long as a speech bubble is
 * shown, so that a tank with a fast reload does not talk over itself or over its player. Our own value: the
 * original has no such limit, and no tanks that fire while others do.
 */
export const TALK_INTERVAL = 5000;

/** What a tank says when it fires. */
export const FIRE_LINES: readonly string[] = [
  "Special delivery!",
  "Heads up!",
  "Catch!",
  "This one has your name on it.",
  "Do not adjust your turret.",
  "I did the math. Mostly.",
  "Incoming!",
  "Say hello to my little shell.",
  "Wind? What wind?",
  "Hold still, please.",
  "Fire in the hole!",
  "Return to sender!",
  "Trust me, I measured twice.",
  "One crater, coming right up.",
  "Mind the gap.",
  "Lobbing with love.",
  "Knock, knock.",
  "This will only take a moment.",
  "Look, up in the sky!",
  "Batteries not included.",
  "Would you sign for this?",
  "A little to the left... perfect.",
  "Gravity, do your thing.",
  "Free landscaping!",
  "Somebody ordered a boom?"
];

/** What a tank says when it is destroyed. */
export const DEATH_LINES: readonly string[] = [
  "I meant to do that.",
  "Tis but a dent.",
  "Who put that there?",
  "Well, that escalated.",
  "I want a rematch.",
  "My warranty just expired.",
  "Tell my treads I loved them.",
  "Was it something I said?",
  "Lucky shot.",
  "I was aiming to lose.",
  "Next round, you are toast.",
  "Ouch. Right in the turret.",
  "So that is what that button does.",
  "I blame the wind.",
  "Is it hot in here?",
  "Good shot. I hate it.",
  "Back to the garage.",
  "Should have bought the shield.",
  "I regret nothing!",
  "That is coming out of your score.",
  "Parachute! Parachute?",
  "Game over, tank. Game over!",
  "I will be back next round.",
  "Rust in peace, me.",
  "Does anyone smell smoke?"
];

/**
 * Whether a tank says a line by itself this time, by the settings of the room: Talking Tanks tells which tanks
 * talk at all, and Talk Probability how often, in per cent. Nothing is drawn for a tank that does not talk.
 */
export function talks(
  settings: Pick<RoomSettings, "talkingTanks" | "talkProbability">,
  computer: boolean,
  random: Random
) {
  if (settings.talkingTanks === "off" || (settings.talkingTanks === "computers" && !computer)) return false;
  return random() * 100 < settings.talkProbability;
}

/** One of the lines, any of them as likely. */
export const pickLine = (lines: readonly string[], random: Random) => lines[Math.floor(random() * lines.length)];
