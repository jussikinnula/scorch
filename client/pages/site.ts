/**
 * The pages of the site beside the game: plain pages of text, each at an address of its own, which a search
 * engine can read without running the game. The views of the game are in the hash of the address, which is not
 * an address of its own, so the game alone is one page with nothing to read on it.
 */

/** The address of production, for the whole addresses that a page tells of itself and for the sitemap. */
export const SITE = "https://scorch.mobile/";

export interface SitePage {
  /** The folder of the page in client/, and its path on the site. */
  path: string;
  /** Its name in the links between the pages. */
  name: string;
}

/** The pages, in the order of their links. Each is client/<path>/index.html, an entry of the Vite build. */
export const PAGES: readonly SitePage[] = [
  { path: "how-to-play", name: "How to play" },
  { path: "weapons", name: "Weapons" },
  { path: "history", name: "History" },
  { path: "whats-new", name: "What's new" },
  { path: "download", name: "Download" }
];

/** What else of the site a search engine is told of: the game itself and the privacy policy. */
export const OTHER_PATHS: readonly string[] = ["", "privacy"];

/** The whole address of a path of the site in production. */
export const addressOf = (path: string) => (path ? `${SITE}${path}/` : SITE);

/** The sitemap of the site: every page, changed the day of the newest release. */
export function sitemap(changed: string): string {
  const paths = [OTHER_PATHS[0], ...PAGES.map((page) => page.path), ...OTHER_PATHS.slice(1)];
  const urls = paths.map(
    (path) => `  <url>\n    <loc>${addressOf(path)}</loc>\n    <lastmod>${changed}</lastmod>\n  </url>`
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    ""
  ].join("\n");
}
