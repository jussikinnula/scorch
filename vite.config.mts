import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { sentryVitePlugin } from "@sentry/vite-plugin";

import { analyticsWebsiteId } from "./client/analyticsConfig.mjs";
import { adsConfig } from "./client/ads/config";
import { errorReportsDsn } from "./client/errorReportsConfig.mjs";
import { textPages } from "./client/pages/plugin";
import { siteOf } from "./client/site";
import packageJson from "./package.json" with { type: "json" };

process.env.BASE_HREF ??= "/";
if (!process.env.BASE_HREF.endsWith("/")) {
  process.env.BASE_HREF += "/";
}

// https://vitejs.dev/config/
export default ({ mode }: { mode: string }) => {
  // The game is at /play/ of the site (tools/build-web.mjs), and only that at the root of an address is production: it
  // alone has ads, is counted and reports its errors. The application, whose build is at /, is given none of them.
  const site = siteOf(process.env.BASE_HREF!);
  const sentryDsn = errorReportsDsn({ dsn: process.env.SENTRY_DSN, mode, base: site });
  // The source maps go to Sentry, so that its reports point to the source, and are not published with the
  // site. Only a build that reports its errors makes them, and only with a token that may upload them.
  const uploadSourceMaps = Boolean(sentryDsn && process.env.SENTRY_AUTH_TOKEN);
  const ads = adsConfig({
    client: process.env.ADSENSE_CLIENT,
    slot: process.env.ADSENSE_SLOT,
    interstitials: process.env.ADS_INTERSTITIALS,
    mode,
    base: site
  });
  const umamiWebsiteId = analyticsWebsiteId({
    websiteId: process.env.UMAMI_WEBSITE_ID,
    mode,
    base: site
  });
  return defineConfig({
    root: "client",
    base: process.env.BASE_HREF,
    plugins: [
      react({}),
      // The pages of text of the site that the application shows as views of its own
      textPages(),
      uploadSourceMaps &&
        sentryVitePlugin({
          org: "scorch-55",
          project: "scorch-frontend",
          authToken: process.env.SENTRY_AUTH_TOKEN,
          release: { name: `scorch@${packageJson.version}` },
          // Every source map is left out of the build after the upload
          sourcemaps: { delete: true },
          telemetry: false
        })
    ],
    define: {
      // The address of the backend, e.g. https://api.scorch.mobile. Without it the frontend uses, in development,
      // the backend on the machine the page came from (see client/App.tsx).
      __API_URL__: JSON.stringify(process.env.API_URL ?? ""),
      // Whether the screen of a hotseat game has the button that opens test phones. In development it
      // is there unless the variable says otherwise.
      __PLAYER_TESTING_MODE__: JSON.stringify(
        process.env.PLAYER_TESTING_MODE ? process.env.PLAYER_TESTING_MODE === "true" : mode === "development"
      ),
      // The start of the hash of the commit the build was made of. It is given in the previews of pull requests.
      __COMMIT__: JSON.stringify((process.env.COMMIT_SHA ?? "").slice(0, 6)),
      // The website of Umami that the game is counted in. Only a production build at the root of the site
      // counts: not development, and not the previews of pull requests (client/analyticsConfig.ts).
      __UMAMI_WEBSITE_ID__: JSON.stringify(umamiWebsiteId),
      // The version of the game, which the reports of errors are told as their release
      __VERSION__: JSON.stringify(packageJson.version),
      // Where the errors of the page are reported: only from a production build at the root of the site
      // (see client/errorReportsConfig.mts)
      __SENTRY_DSN__: JSON.stringify(sentryDsn),
      // The ads of AdSense: only in a production build at the root of the site, never in development or in
      // the previews of pull requests (see client/ads/config.ts)
      __ADS__: JSON.stringify(ads)
    },
    build: {
      outDir: "../dist",
      emptyOutDir: true,
      // Made only to be uploaded to Sentry, which removes them from the build after it
      sourcemap: uploadSourceMaps ? "hidden" : false
    },
    server: {
      // The phones that are used as controllers must reach the development server
      host: true,
      port: 4100,
      strictPort: true,
      // ngrok sends its own Host header; Vite blocks unknown hosts by default.
      allowedHosts: [".ngrok-free.app", ".ngrok-free.dev", ".ngrok.app", ".ngrok.io"]
    },
    test: {
      globals: true,
      environment: "jsdom",
      // The root is the frontend; the tests of the backend, the shared code and the tools are next to them
      include: [
        "**/*.{test,spec}.?(c|m)[jt]s?(x)",
        "../server/**/*.test.ts",
        "../shared/**/*.test.ts",
        "../tools/**/*.test.mjs",
        "../desktop/*.test.mjs",
        "../site/*.test.ts"
      ],
      setupFiles: fileURLToPath(new URL("./test/setup.ts", import.meta.url)),
      css: false
    }
  });
};
