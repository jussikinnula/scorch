import { AdsConfig } from "../ads/config";
import { REFERENCE_ITEMS, ENTRIES, GROUPS } from "../arsenal/entries";
import { factsOf } from "../arsenal/facts";
import { Release } from "../releases";
import { addressOf, LINKED_PAGES, SitePage } from "./site";

/**
 * What the build puts into a page of the site (client/pages/site.ts) in the place of its marks: what is the same
 * on every page (the links between them, the foot, the lines of the head) and what is written from the data of
 * the game (the weapons, the releases), so that a page cannot tell something else than the game does.
 */

export interface PageOptions {
  /** The ads of the build: with none, a page has no ad and no script of the ads. */
  ads: AdsConfig;
  /** The website of Umami the pages are counted in, or "" when the build does not count. */
  umamiWebsiteId: string;
  /** The releases of the game, the newest first. */
  releases: readonly Release[];
}

const ADS_SCRIPT = "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js";
const UMAMI_SCRIPT = "https://cloud.umami.is/script.js";

/** A text as it is written into a page. */
export const escapeHtml = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

/**
 * The lines of the head that are the same on every page: its whole address in production, whose the site is in
 * AdSense, and, only in a build that has them, the scripts of the ads and of the counting. The script of the ads
 * also brings the consent message of Google, as in the game.
 */
export function headOf(page: SitePage, options: PageOptions): string {
  const lines = [`<link rel="canonical" href="${addressOf(page.path)}" />`];
  if (page.hidden) lines.push('<meta name="robots" content="noindex" />');
  if (options.ads.client) {
    lines.push(
      `<script async src="${ADS_SCRIPT}?client=${encodeURIComponent(options.ads.client)}" crossorigin="anonymous"></script>`
    );
  }
  if (options.umamiWebsiteId) {
    // A page has an address of its own, so the script counts it by itself, unlike the views of the game
    lines.push(
      `<script defer src="${UMAMI_SCRIPT}" data-website-id="${escapeHtml(options.umamiWebsiteId)}" data-exclude-search="true" data-exclude-hash="true"></script>`
    );
  }
  return lines.join("\n    ");
}

/** The links between the pages, at the top of each: the game first. The paths are relative, as the previews are at /pr-N/. */
export function navOf(page: SitePage): string {
  const links = LINKED_PAGES.map(
    (each) =>
      `<a href="../${each.path}/"${each.path === page.path ? ' aria-current="page"' : ""}>${escapeHtml(each.name)}</a>`
  );
  return [
    '<header class="site">',
    '      <a class="site__name" href="../">Scorch</a>',
    '      <nav aria-label="Pages">',
    ...links.map((link) => `        ${link}`),
    "      </nav>",
    '      <a class="site__play" href="../">Play the game</a>',
    "    </header>"
  ].join("\n");
}

/** The foot of each page: an ad, in a build that has banners, and the way to the game and to the privacy policy. */
export function footOf(options: PageOptions): string {
  const { client, slot } = options.ads;
  const ad =
    client && slot
      ? [
          '<aside class="ad" aria-label="Advertisement">',
          '      <p class="ad__label">Advertisement</p>',
          `      <ins class="adsbygoogle" style="display:block" data-ad-client="${escapeHtml(client)}" data-ad-slot="${escapeHtml(slot)}" data-ad-format="auto" data-full-width-responsive="true"></ins>`,
          "      <script>",
          "        (window.adsbygoogle = window.adsbygoogle || []).push({});",
          "      </script>",
          "    </aside>",
          "    "
        ].join("\n")
      : "";
  return `${ad}<footer class="site-foot">
      <p>
        Scorch is a free artillery game for the browser, after Scorched Earth. It needs no installing and no account.
      </p>
      <p><a href="../">Play the game</a> · <a href="../privacy/">Privacy</a></p>
    </footer>`;
}

/** Every weapon and accessory, group by group: the words of the reference of the game and the numbers of the game. */
export function arsenalOf(): string {
  const index = GROUPS.map((group) => `<li><a href="#${group.id}">${escapeHtml(group.title)}</a></li>`);
  const groups = GROUPS.map((group) => {
    const items = group.items.map((id) => {
      const item = REFERENCE_ITEMS.find((each) => each.id === id)!;
      const entry = ENTRIES[id];
      const facts = factsOf(item).map(
        (fact) =>
          `<div><dt>${escapeHtml(fact.label)}</dt><dd>${escapeHtml(fact.value)}${
            fact.note ? ` <small>${escapeHtml(fact.note)}</small>` : ""
          }</dd></div>`
      );
      return [
        `<article id="${id}">`,
        `<h3>${escapeHtml(item.name)}</h3>`,
        `<p class="summary">${escapeHtml(entry.summary)}</p>`,
        ...entry.use.map((line) => `<p>${escapeHtml(line)}</p>`),
        entry.compare ? `<p>${escapeHtml(entry.compare)}</p>` : "",
        `<dl class="facts">${facts.join("")}</dl>`,
        "</article>"
      ]
        .filter(Boolean)
        .join("\n");
    });
    return [
      `<section id="${group.id}">`,
      `<h2>${escapeHtml(group.title)}</h2>`,
      `<p class="about">${escapeHtml(group.about)}</p>`,
      ...items,
      "</section>"
    ].join("\n");
  });
  return [`<ul class="index">${index.join("")}</ul>`, ...groups].join("\n");
}

/** The releases of the game, the newest first: CHANGELOG.md as a page. */
export function releasesOf(releases: readonly Release[]): string {
  return releases
    .map((release) =>
      [
        `<section id="v${release.version}">`,
        `<h2>${release.version} <time datetime="${release.date}">${release.date}</time></h2>`,
        ...release.groups.map(
          (group) =>
            `<h3>${escapeHtml(group.title)}</h3>\n<ul>${group.items.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`
        ),
        "</section>"
      ].join("\n")
    )
    .join("\n");
}

/** What is written into a page from the data of the game, by the name of its mark. */
const CONTENT: Record<string, (options: PageOptions) => string> = {
  arsenal: () => arsenalOf(),
  releases: (options) => releasesOf(options.releases),
  version: (options) => options.releases[0]?.version ?? ""
};

/**
 * A page of the site with its marks filled: `<!--page:head-->`, `<!--page:nav-->` and `<!--page:foot-->`, which
 * every page has, and `<!--page:arsenal-->`, `<!--page:releases-->` and `<!--page:version-->` where a page has
 * them. A mark that is not known is an error, so that none is published as it is.
 */
export function renderPage(html: string, page: SitePage, options: PageOptions): string {
  return html.replace(/<!--page:([a-z]+)-->/g, (_, mark: string) => {
    if (mark === "head") return headOf(page, options);
    if (mark === "nav") return navOf(page);
    if (mark === "foot") return footOf(options);
    const content = CONTENT[mark];
    if (!content) throw new Error(`The page ${page.path} has a mark that is not known: ${mark}`);
    return content(options);
  });
}
