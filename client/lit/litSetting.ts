/**
 * The switch of the trial that draws the field with light, by the graphics chip (issue 529): off unless the address of
 * the page has `?light=1` before its hash, e.g. http://localhost:4100/?light=1#/solo. It is not in the settings of the
 * game and is not remembered, so nobody has it on without knowing.
 */
export const lightAsked = (search = window.location.search) => new URLSearchParams(search).get("light") === "1";
