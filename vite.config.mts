import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

import { analyticsWebsiteId } from "./client/analyticsConfig.mjs";
import { adsConfig } from "./client/ads/config";

process.env.BASE_HREF ??= "/";
if (!process.env.BASE_HREF.endsWith("/")) {
  process.env.BASE_HREF += "/";
}

// https://vitejs.dev/config/
export default ({ mode }: { mode: string }) =>
  defineConfig({
    root: "client",
    base: process.env.BASE_HREF,
    plugins: [react({})],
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
      __UMAMI_WEBSITE_ID__: JSON.stringify(
        analyticsWebsiteId({ websiteId: process.env.UMAMI_WEBSITE_ID, mode, base: process.env.BASE_HREF! })
      ),
      // The ads of AdSense: only in a production build at the root of the site, never in development or in
      // the previews of pull requests (see client/ads/config.ts)
      __ADS__: JSON.stringify(
        adsConfig({
          client: process.env.ADSENSE_CLIENT,
          slot: process.env.ADSENSE_SLOT,
          interstitials: process.env.ADS_INTERSTITIALS,
          mode,
          base: process.env.BASE_HREF ?? "/"
        })
      )
    },
    build: {
      outDir: "../dist",
      emptyOutDir: true,
      rollupOptions: {
        // The privacy policy is a page of its own, /privacy/, as the consent message of the ads needs its address
        input: {
          main: fileURLToPath(new URL("./client/index.html", import.meta.url)),
          privacy: fileURLToPath(new URL("./client/privacy/index.html", import.meta.url))
        }
      }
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
      // The root is the frontend; the tests of the backend and of the shared code are next to it
      include: ["**/*.{test,spec}.?(c|m)[jt]s?(x)", "../server/**/*.test.ts", "../shared/**/*.test.ts"],
      setupFiles: fileURLToPath(new URL("./test/setup.ts", import.meta.url)),
      css: false
    }
  });
