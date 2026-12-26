/**
 * Checks the site as it was built (npm run build:web), before it is published: that every link and picture leads to
 * something, that each page tells a search engine what it has to, and that the old links to the game still work.
 *
 *   node site/check.mjs [<the path it is served at>]
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";

const DIST = fileURLToPath(new URL("../dist-web", import.meta.url));
const BASE = process.argv[2] ?? "/";
const SITE = "https://scorch.mobile/";
const wrong = [];

const files = readdirSync(DIST, { recursive: true, withFileTypes: true })
  .filter((each) => each.isFile())
  .map((each) => relative(DIST, join(each.parentPath, each.name)).split(sep).join("/"));
const pages = files.filter((file) => file.endsWith(".html") && !file.startsWith("play/"));
const html = Object.fromEntries(pages.map((page) => [page, readFileSync(join(DIST, page), "utf8")]));
const all = (text, pattern) => [...text.matchAll(pattern)].map((match) => match[1].replaceAll("&amp;", "&"));

const expect = (page, right, what) => right || wrong.push(`${page}: ${what}`);
const titles = new Map();
const sitemap = readFileSync(join(DIST, "sitemap.xml"), "utf8");
const listed = all(sitemap, /<loc>(.*?)<\/loc>/g);

for (const page of pages) {
  const text = html[page];
  const path = page.replace(/index\.html$/, "");
  const [title] = all(text, /<title>(.*?)<\/title>/g);
  const [description = ""] = all(text, /<meta name="description" content="(.*?)"/g);
  const hidden = text.includes('<meta name="robots" content="noindex"');
  expect(page, all(text, /<(h1)[ >]/g).length === 1, "it has one h1");
  expect(page, title && !titles.has(title), `the title is its own: ${title}`);
  titles.set(title, page);
  expect(page, text.includes(`<link rel="canonical" href="${SITE}${path}"`), "the canonical address is its own");
  expect(page, listed.includes(SITE + path) !== hidden, "it is in the sitemap, or hidden");
  if (!hidden)
    expect(page, description.length >= 80 && description.length <= 175, `the description: ${description.length}`);
  for (const data of all(text, /<script type="application\/ld\+json">(.*?)<\/script>/gs)) JSON.parse(data);

  const addresses = [
    ...all(text, /(?:href|src|action|data-play)="([^"]*)"/g),
    ...all(text, /srcset="([^"]*)"/g).flatMap((set) => set.split(",").map((each) => each.trim().split(" ")[0])),
    ...all(text, /data-(?:large|small)="([^"]*)"/g).flatMap((list) =>
      JSON.parse(list.replaceAll("&quot;", '"').replaceAll("&#34;", '"'))
    )
  ];
  for (const address of addresses) {
    const url = new URL(address, `https://site.test${BASE}${path}`);
    if (url.host !== "site.test") continue;
    if (!url.pathname.startsWith(BASE)) {
      wrong.push(`${page}: ${address} is outside the site`);
      continue;
    }
    const target = decodeURIComponent(url.pathname.slice(BASE.length));
    const file = target === "" || target.endsWith("/") ? `${target}index.html` : target;
    expect(page, existsSync(join(DIST, file)) && statSync(join(DIST, file)).size > 0, `${address} leads nowhere`);
    if (url.hash && html[file])
      expect(page, html[file].includes(`id="${url.hash.slice(1)}"`), `${address}: no such place`);
  }
  for (const picture of all(text, /(<img [^>]*>)/g))
    expect(
      page,
      /alt="[^"]+"/.test(picture) && /width="\d+"/.test(picture),
      `a picture without words or size: ${picture}`
    );
}

for (const address of listed)
  expect("sitemap.xml", existsSync(join(DIST, address.slice(SITE.length), "index.html")), `${address} is not there`);
// Whoever comes by an old QR code or link must get to the game before anything else is loaded
const front = html["index.html"];
expect(
  "index.html",
  front.includes("location.replace(play") && front.indexOf("location.replace(play") < front.indexOf("<title>"),
  "the old links go on to the game"
);
// Without scripts the gallery shows its first picture, and the others are not fetched before they are asked for
const gallery = all(front, /<figure class="gallery"(.*?)<\/figure>/gs).flatMap((text) => all(text, /(<img [^>]*>)/g));
expect(
  "index.html",
  gallery.length > 1 && gallery.every((picture, index) => / hidden/.test(picture) === index > 0),
  "only the first picture of the gallery is shown"
);
expect(
  "index.html",
  gallery.every((picture) => picture.includes('loading="lazy"')),
  "the pictures of the gallery are fetched when they are needed"
);
expect(
  "privacy/index.html",
  !/<script[^>]* src=/.test(html["privacy/index.html"]),
  "the privacy policy has no scripts"
);
// The screen beside the weapons (client/weaponScreen): each item has its scene, what draws it is loaded only by the
// script, and the sounds of the game do not come along
const weapons = html["weapons/index.html"];
const items = all(weapons, /(<article [^>]*class="item"[^>]*>)/g);
expect("weapons/index.html", items.length > 0 && items.every((item) => / data-scene="[^"]+"/.test(item)), "the scenes");
expect("weapons/index.html", !weapons.includes("ItemScreen"), "what draws the screen waits until it is seen");
expect(
  "_astro",
  files.some((file) => /^_astro\/ItemScreen\..*\.js$/.test(file)) &&
    !files.some((file) => /^_astro\/.*\.mp3$/.test(file)),
  "the screen is there, without the sounds of the game"
);
expect(
  "play/index.html",
  readFileSync(join(DIST, "play/index.html"), "utf8").includes(`<base href="${BASE}play/"`),
  "the game knows its path"
);
for (const file of ["robots.txt", "ads.txt", "preview.jpg", "favicon.svg", "404.html"])
  expect(file, existsSync(join(DIST, file)), "it is there");

if (wrong.length) {
  console.error(wrong.join("\n"));
  process.exit(1);
}
console.info(`${pages.length} pages of the site are right.`);
