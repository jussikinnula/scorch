/**
 * The word filter of the public online games (issue 492): which names and speech bubbles are refused for a word
 * they hold. The server refuses them, and the page asks the same question before it sends, so that the player is
 * told at once and what was written stays to be changed.
 *
 * The list is short on purpose: slurs and the coarsest insults, in English and in Finnish. It is not for swearing
 * at a missed shot. A word is added or taken away here, in a pull request, as any other change.
 */

/**
 * Where in a word of the text a listed word must be for the text to be refused.
 *
 * - `whole`: the word of the text is the listed word and nothing more. For listed words that innocent words hold
 *   or begin with: "shit" is listed so, as "shiitake" is not to be refused.
 * - `start`: the word of the text begins with the listed word. For words whose endings change, as the Finnish
 *   ones do: "paska" also refuses "paskaa".
 * - `anywhere`: the listed word is somewhere in the word of the text. Only for listed words that no innocent word
 *   holds.
 */
type Place = "whole" | "start" | "anywhere";

/**
 * The words that are refused, written in small letters without accents (a for ä, o for ö). A letter stands for
 * one or more of itself, so "shit" also refuses "shiiit"; a doubled letter stands for two or more, so "nigger"
 * does not refuse Niger.
 */
const WORDS: Record<Place, readonly string[]> = {
  whole: [
    // English
    "shit",
    "shits",
    "shitty",
    "shite",
    "shithead",
    "bullshit",
    "fag",
    "fags",
    "slut",
    "sluts",
    "slutty",
    "pussy",
    "pussies",
    "twat",
    "twats",
    "rape",
    "rapes",
    "raped",
    "raping",
    "rapist",
    "retard",
    "retards",
    "retarded",
    "tranny",
    "trannies",
    "kike",
    "kikes",
    "spic",
    "spics",
    "gook",
    "gooks",
    "nazi",
    "nazis",
    "kys"
  ],
  start: [
    // English
    "cunt",
    "wank",
    "nigger",
    "nigga",
    // Finnish
    "vittu",
    "vitu",
    "paska",
    "huora",
    "huori",
    "kyrpa",
    "kyrva",
    "mulkku",
    "mulku",
    "pillu",
    "lutka",
    "runkk",
    "hintti",
    "hinttari",
    "neekeri",
    "nekru"
  ],
  anywhere: [
    // English
    "fuck",
    "faggot",
    "bitch",
    "asshole",
    "arsehole",
    "whore",
    "cocksuck",
    "wetback",
    "hitler"
  ]
};

/**
 * What is written in place of a letter to get past a filter. An exclamation mark is read as an i only before a
 * letter, as in "sh!t": at the end of a word it is what it looks like.
 */
const LOOKALIKES: Record<string, string> = {
  "0": "o",
  "1": "i",
  "3": "e",
  "4": "a",
  "5": "s",
  "7": "t",
  "@": "a",
  $: "s"
};

/** How many letters written one by one, as in "s h i t" or "s.h.i.t", are read as one word. */
const SPELLED_OUT = 3;

/** A listed word as a pattern: a letter is one or more of itself, a doubled letter two or more. */
function pattern(word: string, place: Place) {
  const letters = word.replace(/(.)\1*/g, (run: string, letter: string) =>
    run.length > 1 ? `${letter}{2,}` : `${letter}+`
  );
  return new RegExp(place === "whole" ? `^${letters}$` : place === "start" ? `^${letters}` : letters);
}

const PATTERNS = (Object.keys(WORDS) as Place[]).flatMap((place) => WORDS[place].map((word) => pattern(word, place)));

/**
 * The words of a text as the filter reads them: in small letters, without accents, with the lookalikes as the
 * letters they stand for, and cut where something else than a letter is. Letters written one by one are put
 * together as one word.
 */
function words(text: string) {
  const plain = text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[0134578@$]/g, (sign) => LOOKALIKES[sign])
    .replace(/!(?=[a-z])/g, "i");
  const parts = plain.split(/[^a-z]+/).filter((part) => part !== "");

  const read: string[] = [];
  let spelled: string[] = [];
  const close = () => {
    if (spelled.length >= SPELLED_OUT) read.push(spelled.join(""));
    else read.push(...spelled);
    spelled = [];
  };
  for (const part of parts) {
    if (part.length === 1) spelled.push(part);
    else {
      close();
      read.push(part);
    }
  }
  close();
  return read;
}

/**
 * Whether a name or a speech bubble has a word that is not allowed in a public online game. Which word it was is
 * not told, so that the list cannot be found out by trying.
 */
export function hasRefusedWord(text: string) {
  return words(text).some((word) => PATTERNS.some((refused) => refused.test(word)));
}
