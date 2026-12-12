import { parseRoute } from "./routes";

/** A code of a room as it is shown, in upper case and in two halves, which is easier to read aloud: "ABC DEF". */
export function formatCode(code: string) {
  const upper = code.toUpperCase();
  return `${upper.slice(0, 3)} ${upper.slice(3)}`;
}

/**
 * The characters of a code in a text that was typed or pasted, in upper case: "abc-def" and "ABC DEF" are
 * "ABCDEF", and a link to a game, e.g. https://scorch.mobile/#/join/abcdef, is the code in it. What is
 * not a letter or a digit is left out; whether the code is one of a room is told when it is used.
 */
export function codeCharacters(text: string): string {
  const trimmed = text.trim();
  if (trimmed.includes("#/")) {
    const route = parseRoute(trimmed.slice(trimmed.indexOf("#/")));
    if (route.view === "join") return codeCharacters(route.token);
  }
  return trimmed.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}
