import { parseChangelog } from "../../client/releases";
import source from "../CHANGELOG.md?raw";

/** The releases of this game, the newest first. The web game has a changelog of its own. */
export const RELEASES = parseChangelog(source);

/** The version of this game: that of the newest release. A test keeps it the same as in project.godot. */
export const VERSION = RELEASES[0]?.version ?? "";
