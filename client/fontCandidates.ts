/**
 * The fonts that are compared for the texts of the game (issue 218), on the hidden page #/fonts. Nothing here
 * changes the font of the game: the page lays a candidate over itself only.
 */
export interface FontCandidate {
  /** The name in the address of a sample, and of the files in client/assets/fonts/candidates. */
  id: string;
  name: string;
  /** What kind of a font it is, in a few words. */
  kind: string;
  /** The weight of the files that the medium weight uses. Not given for the font of the game, which has one weight. */
  medium?: number;
  /** How wide the reference texts are beside IBM VGA, which is 1. Measured in Chromium at 16 px, regular weight. */
  width: number;
  /** Whether the figures are as wide as each other: always, only where the page asks for it, or never. */
  figures: "tabular" | "tabular where asked" | "proportional";
  /** The size of the Latin files of the regular and the bold weight together, in kilobytes. */
  size: number;
  /** How it reads at 12 to 15 px on a phone. */
  small: string;
}

/** The font of the game as it is: what the others are compared with. */
export const CURRENT_FONT = "ibm-vga";

export const FONT_CANDIDATES: readonly FontCandidate[] = [
  {
    id: CURRENT_FONT,
    name: "IBM VGA 8x16",
    kind: "The font of the game now: the text font of the original",
    width: 1,
    figures: "tabular",
    size: 22.6,
    small: "Sharp only at 16 px and its multiples. Low letters (x-height 0.44) and soft edges at 12 px."
  },
  {
    id: "oxanium",
    name: "Oxanium",
    kind: "Squared and techy, with cut corners",
    medium: 500,
    width: 0.97,
    figures: "tabular",
    size: 17.6,
    small: "Clear at 12 px: tall letters (x-height 0.52) and open shapes. O and 0 look alike."
  },
  {
    id: "chakra-petch",
    name: "Chakra Petch",
    kind: "Squared and techy, with tapered corners",
    medium: 500,
    width: 0.95,
    figures: "proportional",
    size: 19.7,
    small: "Clear at 12 px (x-height 0.50). The cut corners turn fuzzy below 13 px."
  },
  {
    id: "exo-2",
    name: "Exo 2",
    kind: "Rounded and technical, made for reading",
    medium: 500,
    width: 0.95,
    figures: "tabular where asked",
    size: 33.9,
    small: "The most readable in running text at 12 px (x-height 0.49), but the least like a machine."
  },
  {
    id: "titillium-web",
    name: "Titillium Web",
    kind: "Plain and narrow, squared curves",
    medium: 600,
    width: 0.88,
    figures: "tabular",
    size: 24.1,
    small: "Clear at 12 px (x-height 0.50). A little thin in the regular weight: sturdy in the medium one."
  },
  {
    id: "rajdhani",
    name: "Rajdhani",
    kind: "Condensed and military",
    medium: 500,
    width: 0.84,
    figures: "proportional",
    size: 30.7,
    small: "Thin strokes: the regular weight fades at 12 px on a phone. Wants the medium weight."
  },
  {
    id: "saira-semi-condensed",
    name: "Saira Semi Condensed",
    kind: "Condensed, like a sports car's dashboard",
    medium: 500,
    width: 0.86,
    figures: "proportional",
    size: 36.4,
    small: "Clear at 12 px (x-height 0.51) and sturdier than Rajdhani at the same width."
  },
  {
    id: "orbitron",
    name: "Orbitron",
    kind: "Wide and geometric: the science fiction headline",
    medium: 500,
    width: 1.15,
    figures: "proportional",
    size: 12.9,
    small: "Hard to read below 14 px: wide, with closed shapes that look alike. A font for headings."
  },
  {
    id: "pixelify-sans",
    name: "Pixelify Sans",
    kind: "The middle way: a modern pixel font",
    medium: 500,
    width: 1.02,
    figures: "proportional",
    size: 15.6,
    small: "Soft at 12 px, as IBM VGA is, and its 5 reads as an S: weak for the numbers."
  }
];

/** A font the figures alone are drawn with, beside a main font whose figures are not as wide as each other. */
export interface DigitFont {
  id: string;
  name: string;
  /** The weights there are files of. */
  weights: readonly number[];
}

export const DIGIT_FONTS: readonly DigitFont[] = [
  { id: "share", name: "Share Tech Mono", weights: [400] },
  { id: "jetbrains", name: "JetBrains Mono", weights: [400, 700] }
];

const DIGIT_FILES: Record<string, string> = { share: "share-tech-mono", jetbrains: "jetbrains-mono" };

/** What a sample is drawn with. */
export interface FontChoice {
  font: string;
  /** The medium weight for the text, instead of the regular one. */
  medium: boolean;
  /** The id of the font of the figures, or null for the figures of the main font. */
  digits: string | null;
  /** Without smoothing, as far as the browser allows (Safari and Chrome on a Mac). */
  crisp: boolean;
}

export const DEFAULT_CHOICE: FontChoice = { font: "oxanium", medium: false, digits: null, crisp: false };

const candidate = (id: string) => FONT_CANDIDATES.find((font) => font.id === id);

/** A choice as a part of an address, e.g. "rajdhani_medium_share_crisp". */
export function choiceToId(choice: FontChoice): string {
  return [choice.font, choice.medium && "medium", choice.digits, choice.crisp && "crisp"].filter(Boolean).join("_");
}

/** The opposite of choiceToId. What is not known is left out, and an unknown font is the default one. */
export function parseChoice(id: string | undefined): FontChoice {
  const [font, ...flags] = (id ?? "").split("_");
  const known = candidate(font);
  return {
    font: known ? known.id : DEFAULT_CHOICE.font,
    medium: flags.includes("medium") && known?.medium !== undefined,
    digits: DIGIT_FONTS.find((digits) => flags.includes(digits.id))?.id ?? null,
    crisp: flags.includes("crisp")
  };
}

const TEXT_FAMILY = "Candidate text";
const DIGIT_FAMILY = "Candidate figures";

/**
 * The font-family of a choice. IBM VGA stays behind a candidate: the Latin files have no arrows or triangles
 * (← → ▲ ▼), which the game writes and IBM VGA has.
 */
export function fontFamily(choice: FontChoice): string {
  const families = [];
  if (choice.digits) families.push(`"${DIGIT_FAMILY}"`);
  if (choice.font !== CURRENT_FONT) families.push(`"${TEXT_FAMILY}"`);
  return [...families, '"IBM VGA"', "ui-monospace", '"Courier New"', "monospace"].join(", ");
}

const face = (family: string, url: string, weight: number, range?: string) =>
  `@font-face { font-family: "${family}"; src: url("${url}") format("woff2"); font-weight: ${weight}; font-display: swap;${
    range ? ` unicode-range: ${range};` : ""
  } }`;

/**
 * The @font-face rules of a choice. The files are found by their names: `urls` has the address of each file of
 * client/assets/fonts/candidates by its name without the ending.
 */
export function fontFaces(choice: FontChoice, urls: Record<string, string>): string {
  const rules = [];
  const font = candidate(choice.font);
  if (font && font.id !== CURRENT_FONT) {
    // The medium weight takes the place of the regular one, so that what the page makes bold stays bold
    const regular = choice.medium && font.medium ? font.medium : 400;
    rules.push(face(TEXT_FAMILY, urls[`${font.id}-${regular}`], 400));
    rules.push(face(TEXT_FAMILY, urls[`${font.id}-700`], 700));
  }
  const digits = DIGIT_FONTS.find((each) => each.id === choice.digits);
  if (digits) {
    // The figures only: the rest of the text is left to the main font
    for (const weight of digits.weights) {
      rules.push(face(DIGIT_FAMILY, urls[`${DIGIT_FILES[digits.id]}-${weight}`], weight, "U+30-39"));
    }
  }
  return rules.join("\n");
}
