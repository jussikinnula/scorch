/**
 * Makes the pictures of client/public that are drawn from the logo of the game:
 *
 *   client/public/favicon.svg           -> favicon.png (32x32)
 *   the mark of client/components/LogoArt.tsx
 *                                        -> apple-touch-icon.png (180x180), and icon-192.png and icon-512.png of
 *                                           the web app manifest
 *   the logo over client/assets/front.jpg
 *                                        -> preview.jpg (1200x630), the picture that a shared link shows
 *
 * The logo is drawn with SVG filters, which only a browser draws as the game does, so the pictures are
 * screenshots of a headless Chromium. That needs Playwright, which is not a dependency of the project:
 *
 *   npm install --no-save playwright && npx playwright install chromium
 *   npx esbuild tools/pictures/make.tsx --bundle --platform=node --external:playwright | node -
 *
 * from the root of the repository (npx fetches esbuild when it is not there).
 *
 * Run it again after the logo, the favicon or the front page picture has changed, and commit the pictures.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import LogoArt from "../../client/components/LogoArt";

// The script is run from the root of the repository
const ROOT = process.cwd();
const PUBLIC = resolve(ROOT, "client/public");

const dataUrl = (file: string, type: string) =>
  `data:${type};base64,${readFileSync(resolve(ROOT, file)).toString("base64")}`;

const page = (body: string, style = "") =>
  `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}svg{display:block}${style}</style></head><body>${body}</body></html>`;

/** The picture of a shared link: the front page as it is, its picture under the same darkening, the name and a line. */
const PREVIEW = page(
  `<div class="preview">${renderToStaticMarkup(<LogoArt />)}<p>An artillery game between friends</p></div>`,
  `@font-face{font-family:"Oxanium";font-weight:700;src:url(${dataUrl("client/assets/fonts/oxanium-700.woff2", "font/woff2")})}
  .preview{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:104px;width:1200px;height:630px;
    background:linear-gradient(rgba(16,16,24,.3),rgba(16,16,24,.8)),url(${dataUrl("client/assets/front.jpg", "image/jpeg")}) center/cover}
  .preview svg{width:940px}
  .preview p{margin:0;color:#fff;font:700 50px "Oxanium";letter-spacing:.02em;text-shadow:0 3px 0 #000,0 0 24px #000}`
);

async function main() {
  // Not a dependency of the project: see the top of the file
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  const shoot = async (html: string, width: number, height: number, file: string) => {
    const tab = await browser.newPage({ viewport: { width, height } });
    await tab.setContent(html);
    await tab.evaluate("document.fonts.ready");
    const jpeg = file.endsWith(".jpg");
    await tab.screenshot({
      path: resolve(PUBLIC, file),
      type: jpeg ? "jpeg" : "png",
      ...(jpeg ? { quality: 86 } : { omitBackground: true })
    });
    await tab.close();
    console.info(`${file}: ${width}x${height}`);
  };
  const sized = (svg: string, size: number) => page(svg, `svg{width:${size}px;height:${size}px}`);

  await shoot(sized(readFileSync(resolve(PUBLIC, "favicon.svg"), "utf8"), 32), 32, 32, "favicon.png");
  // The icons that a device cuts to its own shape fill their square, with no corners of their own. The letter is
  // drawn without the holes and the scratches: on a letter alone they hide its shape
  for (const [size, file] of [
    [180, "apple-touch-icon.png"],
    [192, "icon-192.png"],
    [512, "icon-512.png"]
  ] as const) {
    await shoot(sized(renderToStaticMarkup(<LogoArt kind="mark" plain bleed />), size), size, size, file);
  }
  await shoot(PREVIEW, 1200, 630, "preview.jpg");
  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
