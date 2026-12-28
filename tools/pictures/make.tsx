/**
 * Makes the pictures of client/public that are drawn from the logo of the game:
 *
 *   client/public/favicon.svg           -> favicon.png (32x32)
 *   the mark of client/components/LogoArt.tsx
 *                                        -> apple-touch-icon.png (180x180), and icon-192.png and icon-512.png of
 *                                           the web app manifest
 *
 * and the logo as pictures of its own in docs/logo, for where the game is told of outside it (an ad network, a
 * store page, a press kit), on a transparent background:
 *
 *   scorch-logo-on-white-{600,1200,2400}.png   for a white or light page: without the glow, with a thin dark outline
 *   scorch-logo-on-dark-1200.png               as in the game, with its glow, for a dark page
 *
 * The logo is drawn with SVG filters, which only a browser draws as the game does, so the pictures are
 * screenshots of a headless Chromium. That needs Playwright, which is not a dependency of the project:
 *
 *   npm install --no-save playwright && npx playwright install chromium
 *   npx esbuild tools/pictures/make.tsx --bundle --platform=node --external:playwright | node -
 *
 * from the root of the repository (npx fetches esbuild when it is not there).
 *
 * Run it again after the logo or the favicon has changed, and commit the pictures.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

import LogoArt from "../../client/components/LogoArt";

// The script is run from the root of the repository
const ROOT = process.cwd();
const PUBLIC = resolve(ROOT, "client/public");
const LOGOS = resolve(ROOT, "docs/logo");

const page = (body: string, style = "") =>
  `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}svg{display:block}${style}</style></head><body>${body}</body></html>`;

/**
 * The logo for a white page. The glow around the letters shows as a smudge on white, so it is left out, and the
 * white-hot drips and the light upper edges of the steel would be lost in the white, so the whole gets a thin
 * dark outline.
 */
function logoOnWhite() {
  const logo = renderToStaticMarkup(<LogoArt />);
  const bare = logo
    .replace(/<g filter="url\(#[^"]*-halo\)"[^>]*>.*?<\/g>/s, "")
    .replace(/<g filter="url\(#[^"]*-near\)"[^>]*>.*?<\/g>/s, "");
  if (bare.length === logo.length) throw new Error("The glow of the logo was not found: has LogoArt changed?");
  return bare;
}

/** The logo in a picture of a width: the word is 0.86 of it, with room for its depth, glow and drips. */
const logoPage = (logo: string, width: number, outline: number) => {
  const height = Math.round(width * 0.24);
  // Four hard shadows, one to each side, make the outline
  const line = outline
    ? [`${outline}px 0`, `-${outline}px 0`, `0 ${outline}px`, `0 -${outline}px`].map(
        (at) => `drop-shadow(${at} 0 #1c1612)`
      )
    : [];
  return page(
    `<div class="logo">${logo}</div>`,
    `.logo{display:flex;align-items:center;justify-content:center;box-sizing:border-box;width:${width}px;height:${height}px;padding-bottom:${Math.round(height * 0.06)}px}
    .logo svg{width:${Math.round(width * 0.86)}px;${line.length ? `filter:${line.join(" ")}` : ""}}`
  );
};

async function main() {
  // Not a dependency of the project: see the top of the file
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  const shoot = async (html: string, width: number, height: number, file: string, folder = PUBLIC) => {
    const tab = await browser.newPage({ viewport: { width, height } });
    await tab.setContent(html);
    await tab.evaluate("document.fonts.ready");
    const jpeg = file.endsWith(".jpg");
    await tab.screenshot({
      path: resolve(folder, file),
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
  mkdirSync(LOGOS, { recursive: true });
  const onWhite = logoOnWhite();
  for (const [width, outline] of [
    [600, 1],
    [1200, 1.5],
    [2400, 1.5]
  ] as const) {
    await shoot(
      logoPage(onWhite, width, outline),
      width,
      Math.round(width * 0.24),
      `scorch-logo-on-white-${width}.png`,
      LOGOS
    );
  }
  await shoot(logoPage(renderToStaticMarkup(<LogoArt />), 1200, 0), 1200, 288, "scorch-logo-on-dark-1200.png", LOGOS);
  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
