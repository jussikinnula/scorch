/** What a game that was lost to an update of the server tells instead of only that it has ended. */
export const RESTARTED = "The server was updated, and this game could not be kept.";

/**
 * Something to tell on the next page: a view that sends the user elsewhere leaves a word here, and
 * the view that the user lands on shows it once.
 */
let notice: string | null = null;

export function leaveNotice(text: string) {
  notice = text;
}

/** The word that was left, if one was: it is told only once. */
export function takeNotice() {
  const text = notice;
  notice = null;
  return text;
}
