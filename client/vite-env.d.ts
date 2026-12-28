/// <reference types="vite/client" />

/** A page of text of the site as HTML, read by client/pages/plugin.ts. */
declare module "*.md?text" {
  const page: import("./pages/plugin").TextSource;
  export default page;
}

/** The address of the backend given in the build (API_URL), empty if there is none. */
declare const __API_URL__: string;

/** Whether the screen of a hotseat game has the button that opens test phones (PLAYER_TESTING_MODE in the build). */
declare const __PLAYER_TESTING_MODE__: boolean;

/** The start of the hash of the commit the build was made of (COMMIT_SHA in the build), empty if not given. It is shown after the version of the game. */
declare const __COMMIT__: string;

/** The website id of Umami that the game is counted in (UMAMI_WEBSITE_ID in the build), empty when nothing is counted. */
declare const __UMAMI_WEBSITE_ID__: string;

/** The version of the game, from package.json. */
declare const __VERSION__: string;

/** The DSN of Sentry that the errors of the page are reported to (SENTRY_DSN in the build), empty when none are. */
declare const __SENTRY_DSN__: string;

/** The ads of the build (ADSENSE_CLIENT, ADSENSE_SLOT and ADS_INTERSTITIALS), with no publisher when it shows none. */
declare const __ADS__: import("./ads/config").AdsConfig;
