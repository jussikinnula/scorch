import { getCollection } from "astro:content";

import { adsConfig } from "../../../client/ads/config";
import { analyticsWebsiteId } from "../../../client/analyticsConfig.mts";
import { parseChangelog } from "../../../client/releases";
import { DOWNLOAD_SHOWN, GAME_PATH, SITE } from "../../../client/site";
import changelog from "../../../CHANGELOG.md?raw";

export { GAME_PATH, SITE };

const BASE = import.meta.env.BASE_URL.replace(/\/?$/, "/");

/** A path of the site as a link that also works in the previews at /pr-N/. */
export const link = (path = "") => BASE + path;

/** A view of the game, e.g. "#/solo". */
export const game = (view = "") => link(GAME_PATH + view);

/** The whole address of a path in production. */
export const addressOf = (path = "") => SITE + path;

export const RELEASES = parseChangelog(changelog);
export const VERSION = RELEASES[0].version;

/** The ads and the counting, only in a production build at the root (client/ads/config.ts, client/analyticsConfig.mts). */
const build = { mode: import.meta.env.PROD ? "production" : "development", base: BASE };
export const ADS = adsConfig({ client: process.env.ADSENSE_CLIENT, slot: process.env.ADSENSE_SLOT, ...build });
export const UMAMI_WEBSITE_ID = analyticsWebsiteId({ websiteId: process.env.UMAMI_WEBSITE_ID, ...build });

/** Whether a page is told of: linked to, listed in the sitemap and open to search engines. */
export const isShown = (id: string) => id !== "download" || DOWNLOAD_SHOWN;

/** The pages of the menu, in its order. */
export const menuPages = async () =>
  (await getCollection("pages"))
    .filter((page) => page.data.order !== undefined && isShown(page.id))
    .sort((a, b) => a.data.order! - b.data.order!);

/** The articles that go deeper into one thing, by their names. */
export const guidePages = async () =>
  (await getCollection("pages"))
    .filter((page) => page.data.guide)
    .sort((a, b) => a.data.name.localeCompare(b.data.name, "en"));
