import { getCollection } from "astro:content";

import { addressOf, GAME_PATH, isShown, RELEASES } from "../lib/site";

/** Every page that a search engine may show. Only the page of the releases tells when it changed, as only its day is known. */
export async function GET() {
  const pages = (await getCollection("pages")).filter((page) => isShown(page.id)).map((page) => `${page.id}/`);
  const urls = ["", GAME_PATH, ...pages.sort()].map((path) => {
    const changed = path === "whats-new/" ? `<lastmod>${RELEASES[0].date}</lastmod>` : "";
    return `  <url><loc>${addressOf(path)}</loc>${changed}</url>`;
  });
  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    ""
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "application/xml" } });
}
