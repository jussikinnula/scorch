/**
 * Where the game and the site beside it are. The site is static pages, made with Astro (site/), at the root of the
 * address; the game is at /play/. Both read this, and so does the build, so it must not use what only a browser has.
 */

/** The address of production, for the whole addresses that a page tells of itself and for the sitemap. */
export const SITE = "https://scorch.mobile/";

/** The path of the game on the site. */
export const GAME_PATH = "play/";

/** The site that a game at this path or address belongs to: /pr-12/play/ -> /pr-12/. A game that is served alone is at the root. */
export const siteOf = (game: string) => (game.endsWith(`/${GAME_PATH}`) ? game.slice(0, -GAME_PATH.length) : game);
