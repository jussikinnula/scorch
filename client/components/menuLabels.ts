/**
 * The words of every choice of a menu, one to a line, for its `data-labels`. Where the browser lets the menu be styled
 * (customizable select), a menu is as wide as the choice it shows, and would grow and shrink as another is chosen: these
 * words keep it as wide as its widest choice, as a menu of the browser is (see the menus in index.css).
 */
export function menuLabels(labels: readonly string[]): string {
  return labels.join("\n");
}
