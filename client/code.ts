/** A code of a room as it is shown, in upper case and in two halves, which is easier to read aloud: "ABC DEF". */
export function formatCode(code: string) {
  const upper = code.toUpperCase();
  return `${upper.slice(0, 3)} ${upper.slice(3)}`;
}
