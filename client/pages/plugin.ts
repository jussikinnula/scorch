import { createReadStream, existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";

import type { Plugin } from "vite";

import { PageOptions, renderPage } from "./render";
import { PAGES, sitemap } from "./site";

/**
 * The part of the build that makes the pages of the site (client/pages/site.ts): it fills the marks of each page
 * (client/pages/render.ts), in the development server as in a build, and adds the sitemap to a build. The pages
 * themselves are entries of the build (vite.config.mts), so that Vite handles their styles and pictures.
 */
export function sitePages(options: PageOptions & { screenshots: string }): Plugin {
  return {
    name: "scorch-site-pages",
    transformIndexHtml: {
      // Before Vite reads the page, so that what is written into it is handled as the rest of it
      order: "pre",
      handler(html, context) {
        const folder = basename(dirname(context.filename));
        const page = PAGES.find((each) => each.path === folder);
        return page ? renderPage(html, page, options) : html;
      }
    },
    // The pages show the screenshots of docs/screenshots, which is outside the root of the frontend. A build
    // takes them from there by itself; the development server is given them here, at the address the path of
    // a page leads to.
    configureServer(server) {
      server.middlewares.use("/docs/screenshots", (request, response, next) => {
        const file = join(options.screenshots, basename((request.url ?? "").split("?")[0]));
        if (!file.endsWith(".jpg") || !existsSync(file)) return next();
        response.setHeader("Content-Type", "image/jpeg");
        createReadStream(file).pipe(response);
      });
    },
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "sitemap.xml",
        source: sitemap(options.releases[0]?.date ?? new Date().toISOString().slice(0, 10))
      });
    }
  };
}
