import process from "node:process";
import { fileURLToPath } from "node:url";

import { defineConfig } from "astro/config";

const base = process.env.SITE_BASE ?? "/";

// The site: static pages at the root of scorch.mobile. tools/build-web.mjs builds it together with the game, which is
// at /play/ under the same base (/pr-N/ in the previews of pull requests).
export default defineConfig({
  site: "https://scorch.mobile",
  base,
  outDir: fileURLToPath(new URL("../dist-web", import.meta.url)),
  trailingSlash: "always",
  // The styles are small, and in the page they are there at the first paint
  build: { inlineStylesheets: "always" },
  devToolbar: { enabled: false },
  vite: {
    // The screen of the weapons draws the field of the game without its sounds, and the music does not come along
    resolve: {
      alias: [
        {
          find: /^.*\/sound\/sound$/,
          replacement: fileURLToPath(new URL("../client/weaponScreen/silence.ts", import.meta.url))
        }
      ]
    },
    // The weapons, the changelog, the fonts and the screenshots are those of the game, outside this folder
    server: { fs: { allow: [".."] } }
  }
});
