import source from "../CHANGELOG.md?raw";

import { parseChangelog } from "./releases";

export { parseChangelog };
export type { Release } from "./releases";

/** The releases of the game, the newest first. */
export const RELEASES = parseChangelog(source);

/** The version of the game: that of the newest release. A test keeps it the same as in package.json. */
export const VERSION = RELEASES[0]?.version ?? "";
