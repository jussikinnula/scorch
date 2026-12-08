/**
 * The icons of the weapons and the accessories, read pixel by pixel from the shop of the original
 * (docs/ORIGINAL.md, "The shop"). Each is drawn in a cell of ICON_WIDTH by ICON_HEIGHT pixels of the
 * original, where `x` and `y` are the place of its top left corner, so that the icons line up as they
 * do there. A row is a string with a letter for each pixel: `a` is the first of the colours, `b` the
 * second and so on, and a dot is a pixel that shows what is behind the icon.
 */
export interface Icon {
  x: number;
  y: number;
  colors: string[];
  rows: string[];
}

/** The size of the cell an icon is drawn in, in pixels of the original. */
export const ICON_WIDTH = 15;
export const ICON_HEIGHT = 13;

export const ICONS: Record<string, Icon> = {
  "baby-missile": {
    x: 4,
    y: 4,
    colors: ["#000000"],
    rows: ["aaa....", ".aaaaaa", "aaa...."]
  },
  missile: {
    x: 2,
    y: 3,
    colors: ["#000000"],
    rows: ["aaaa......", ".aaaaaaaa.", ".aaaaaaaaa", ".aaaaaaaa.", "aaaa......"]
  },
  "baby-nuke": {
    x: 3,
    y: 3,
    colors: ["#000000", "#ff0000"],
    rows: ["a...aaa.", "aaaaaaab", "aaaaaaab", "aaaaaaab", "a...aaa."]
  },
  nuke: {
    x: 2,
    y: 3,
    colors: ["#000000", "#ff0000"],
    rows: ["aaa..aabb.", ".aaaaaabbb", ".aaaaaabbb", ".aaaaaabbb", "aaa..aabb."]
  },
  "leap-frog": {
    x: 2,
    y: 2,
    colors: ["#000000"],
    rows: [
      "aa.........",
      "..a........",
      "...a....aa.",
      "....a..a..a",
      "....a.a....",
      ".....aa....",
      ".....a.....",
      ".....a....."
    ]
  },
  "funky-bomb": {
    x: 2,
    y: 0,
    colors: ["#ff0079", "#ff8228", "#ff0000", "#ff00ff", "#ff3030"],
    rows: [
      ".a.......b.",
      "aaa.....bbb",
      ".a.......b.",
      ".....c.....",
      "....ccc....",
      "...ccccc...",
      "....ccc....",
      ".....c.....",
      ".d.......e.",
      "ddd.....eee",
      ".d.......e."
    ]
  },
  mirv: {
    x: 2,
    y: 0,
    colors: ["#000000", "#ff0000"],
    rows: [
      "....aaa....",
      "...a.a.a...",
      "..a..a..a..",
      "..a..a..a..",
      ".a...a...a.",
      ".a...a...a.",
      ".a...a...a.",
      "...........",
      ".b...b...b.",
      "bbb.bbb.bbb",
      ".b...b...b."
    ]
  },
  "deaths-head": {
    x: 4,
    y: 1,
    colors: ["#200400"],
    rows: [".aaaaa.", "aaaaaaa", "aa.a.aa", "aa.a.aa", ".aaaaa.", "..a.a..", "..aaa..", ".......", "..aaa.."]
  },
  napalm: {
    x: 5,
    y: 2,
    colors: ["#ffff00", "#ff0000", "#200400"],
    rows: ["..a...", "...a..", ".a.a..", ".a.ba.", "aababb", "bcbbab", "bbccbb", ".bbb.."]
  },
  "hot-napalm": {
    x: 3,
    y: 1,
    colors: ["#ffff00", "#ff0000", "#200400"],
    rows: [
      "...aa.....",
      "....bc....",
      "..a.ab..a.",
      ".aa.ac.aa.",
      ".ab..b.ba.",
      ".cbaabbba.",
      "abccbbccba",
      "abcbbcbbba",
      "bcbcbbbbcb",
      ".bbbcbbcb."
    ]
  },
  tracer: {
    x: 7,
    y: 5,
    colors: ["#000000"],
    rows: ["a"]
  },
  "smoke-tracer": {
    x: 6,
    y: 4,
    colors: ["#000000"],
    rows: [".a.", "aaa", ".a."]
  },
  "baby-roller": {
    x: 5,
    y: 3,
    colors: ["#000000", "#f3f3f3", "#3c3c3c", "#797979"],
    rows: [".ab.", "c...", "d.bd", "..ac", "b...", ".acd"]
  },
  roller: {
    x: 5,
    y: 1,
    colors: ["#f3f3f3", "#797979", "#3c3c3c", "#000000"],
    rows: ["a.bc..", "....d.", ".cd..a", "b..a..", "..d..b", "a.cb.c", "d....d", ".cb.a."]
  },
  "heavy-roller": {
    x: 3,
    y: 1,
    colors: ["#000000", "#f3f3f3", "#797979", "#3c3c3c"],
    rows: [
      "..ab.c...",
      ".d....d..",
      "c..cd..a.",
      ".....a.b.",
      "b.b.db...",
      "a.a.c..c.",
      "d.d....d.",
      "c..c.ba..",
      "........a",
      "..badc.b."
    ]
  },
  "riot-charge": {
    x: 5,
    y: 1,
    colors: ["#a23c3c"],
    rows: ["....a", "...a.", "...aa", ".aaa.", "a.aaa", ".aa.a", "...a.", "...aa", "....a"]
  },
  "riot-blast": {
    x: 4,
    y: 0,
    colors: ["#a23c3c"],
    rows: [
      ".....aa",
      "....aaa",
      "...a.a.",
      "...aa.a",
      ".aaa.aa",
      "a.aaa.a",
      ".aa.a.a",
      "...a.a.",
      "...aa.a",
      "....aaa",
      ".....aa"
    ]
  },
  "riot-bomb": {
    x: 5,
    y: 3,
    colors: ["#a23c3c"],
    rows: ["..a.a..", ".a.aaa.", "aaaa.aa", "a.a.aaa", "aaa.a.a", ".a.aaa.", "..aaa.."]
  },
  "heavy-riot-bomb": {
    x: 4,
    y: 2,
    colors: ["#a23c3c"],
    rows: [
      "...aaa...",
      "..aa..a..",
      "aaa.aaaa.",
      "a.aaa.aaa",
      ".a.a.aa.a",
      "aaaa.a.aa",
      ".a..aaaa.",
      "..aaa.a..",
      "....aa..."
    ]
  },
  "baby-digger": {
    x: 2,
    y: 0,
    colors: ["#9a6545"],
    rows: [
      "aa.aaaaaaaa",
      "aaa.a.aaaaa",
      "aa.a..aaaaa",
      "a.aa.aaaaaa",
      "a.a.a.aaaaa",
      "aaaaaaaaaaa",
      "aaaaaaaaaaa",
      "aaaaaaaaaaa",
      "aaaaaaaaaaa",
      "aaaaaaaaaaa",
      "aaaaaaaaaaa"
    ]
  },
  digger: {
    x: 2,
    y: 0,
    colors: ["#9a6545"],
    rows: [
      "aa.aaaa.aaa",
      "aaa.a..aaaa",
      "aa.a..a.aaa",
      "a.aa.a.aaaa",
      "a.a.a..aaaa",
      ".a.a.aa.aaa",
      "a.a.aa..aaa",
      "aa.aa..aaaa",
      "aaaaaaaaaaa",
      "aaaaaaaaaaa",
      "aaaaaaaaaaa"
    ]
  },
  "heavy-digger": {
    x: 2,
    y: 0,
    colors: ["#9a6545"],
    rows: [
      "aa.aaaa.aaa",
      "aaa.a..a..a",
      "aa.a..a.aa.",
      "a.aa.a.aa.a",
      "a.a.a..a..a",
      ".a.a.aa.aa.",
      "a.a.aa..aa.",
      "aa.aa.aaa.a",
      "a.a.aa..aaa",
      ".aaa..aa.aa",
      "aaa.aa.aa.a"
    ]
  },
  "baby-sandhog": {
    x: 2,
    y: 0,
    colors: ["#9a6545"],
    rows: [
      "aaaaaaaaaaa",
      ".aaaaaaaaaa",
      "a.aaaaaaaaa",
      "aa.aaaaaaaa",
      "aaa.a......",
      "aaaa.aaaaaa",
      "aaa.a.aaaaa",
      "aa.aa.aaaaa",
      "a.aaaa.aaaa",
      ".aaaaaa.aaa",
      "aaaaaaaa.aa"
    ]
  },
  sandhog: {
    x: 2,
    y: 0,
    colors: ["#9a6545"],
    rows: [
      "aaa.aaaaaaa",
      ".aaa.aaaaa.",
      "a.a.aaaaa.a",
      "aa.aaa.a.aa",
      "aaa.a.a.aaa",
      "aaaa.aaa...",
      "aaa.a.aaaaa",
      "aa.aa.aaaaa",
      "a.aaaa.aaaa",
      ".aaaaaa.aaa",
      "aaaaaaaa.aa"
    ]
  },
  "heavy-sandhog": {
    x: 2,
    y: 0,
    colors: ["#9a6545"],
    rows: [
      "aaa.aaaaaaa",
      ".aaa.......",
      "a.a.a.aaaaa",
      "aa.aaa.aaaa",
      "a.a.a.a.a..",
      ".aaa.aaa.aa",
      "aaa..aaaa.a",
      "aa.a..aaaa.",
      "a.aa.a.aa.a",
      ".aaa.aa.a.a",
      "a.a..aaa..a"
    ]
  },
  "dirt-clod": {
    x: 5,
    y: 3,
    colors: ["#9a6545"],
    rows: [".aa.", "aaaa", "aaaa", ".aa."]
  },
  "dirt-ball": {
    x: 5,
    y: 3,
    colors: ["#9a6545"],
    rows: [".aaa.", "aaaaa", "aaaaa", "aaaaa", ".aaa."]
  },
  "ton-of-dirt": {
    x: 4,
    y: 3,
    colors: ["#9a6545"],
    rows: ["..aaa..", ".aaaaa.", "aaaaaaa", "aaaaaaa", "aaaaaaa", ".aaaaa.", "..aaa.."]
  },
  "liquid-dirt": {
    x: 6,
    y: 3,
    colors: ["#9a6545"],
    rows: [".a..", ".aa.", "aaaa", "aaaa", ".aa."]
  },
  "dirt-charge": {
    x: 2,
    y: 1,
    colors: ["#9a6545"],
    rows: [
      "aa.aaa.a.aa",
      "a.a.a.aaa.a",
      ".a.aaa.aaa.",
      "..aaaaa.a..",
      "...a.a.a...",
      "....a.a....",
      "....aa.....",
      ".....a....."
    ]
  },
  "plasma-blast": {
    x: 2,
    y: 0,
    colors: ["#000000", "#ffff00"],
    rows: [
      "...aaaaa...",
      "..aaaaaaa..",
      ".abbaaabba.",
      "abbbbabbbba",
      "abbbbabbbba",
      "aaaaabaaaaa",
      "aaaabbbaaaa",
      ".aabbbbbaa.",
      "..abbbbba..",
      "...aaaaa..."
    ]
  },
  laser: {
    x: 4,
    y: 3,
    colors: ["#ff0000", "#000000", "#797979", "#3c3c3c", "#f3f3f3"],
    rows: ["...a..bb", "a..a..bb", "acdabebb", "a..a..bb", "...a..bb"]
  },
  "heat-guidance": {
    x: 2,
    y: 1,
    colors: ["#000000"],
    rows: [
      "a..........",
      ".a.........",
      "..a........",
      "...a.......",
      "....a.a....",
      ".....aa....",
      "....aaa....",
      "........aaa",
      ".......aaaa",
      "......aaaaa"
    ]
  },
  "ballistic-guidance": {
    x: 2,
    y: 1,
    colors: ["#000000"],
    rows: [
      "....aa.....",
      "...a..a....",
      "..a....a...",
      "..a....a...",
      ".a......a..",
      ".a......a..",
      ".a....a.a.a",
      "a......aaa.",
      "a.......a..",
      "a.........."
    ]
  },
  "horz-guidance": {
    x: 2,
    y: 3,
    colors: ["#000000"],
    rows: ["..a.....a..", ".a.......a.", "aaaaaaaaaaa", ".a.......a.", "..a.....a.."]
  },
  "vert-guidance": {
    x: 5,
    y: 0,
    colors: ["#000000"],
    rows: ["..a..", ".aaa.", "a.a.a", "..a..", "..a..", "..a..", "..a..", "..a..", "a.a.a", ".aaa.", "..a.."]
  },
  "lazy-boy": {
    x: 2,
    y: 2,
    colors: ["#000000"],
    rows: [
      "..........a",
      ".........a.",
      ".........a.",
      ".....aa..a.",
      "...aa..aa..",
      "..a........",
      "..a........",
      "aa........."
    ]
  },
  parachute: {
    x: 2,
    y: 2,
    colors: ["#ffffff", "#000000"],
    rows: ["...aaaaa...", ".aaaaaaaaa.", "aaa..b..aaa", "a....b....a", ".b...b...b.", "..b..b..b..", "...b.b.b..."]
  },
  battery: {
    x: 2,
    y: 2,
    colors: ["#000000", "#ff0000"],
    rows: [
      ".aa.....aa.",
      "aaaaaaaaaaa",
      "a.........a",
      "a..b......a",
      "a.bbb.aaa.a",
      "a..b......a",
      "a.........a",
      "aaaaaaaaaaa"
    ]
  },
  "mag-deflector": {
    x: 2,
    y: 3,
    colors: ["#000000"],
    rows: [".....a.....", "....aaa....", "...aaaaa...", ".....a.....", ".a...a...a.", "aaa..a..aaa"]
  },
  shield: {
    x: 2,
    y: 0,
    colors: ["#ffffff"],
    rows: [
      "....aaa....",
      "..aa...aa..",
      ".a.......a.",
      ".a.......a.",
      "a.........a",
      "a.........a",
      "a.........a",
      ".a.......a.",
      ".a.......a.",
      "..aa...aa..",
      "....aaa...."
    ]
  },
  "force-shield": {
    x: 2,
    y: 0,
    colors: ["#ff5dff", "#000000"],
    rows: [
      "....aaa....",
      "..aa...aa..",
      ".a...b...a.",
      ".a..bbb..a.",
      "a..bbbbb..a",
      "a....b....a",
      "a....b....a",
      ".a...b...a.",
      ".a.......a.",
      "..aa...aa..",
      "....aaa...."
    ]
  },
  "heavy-shield": {
    x: 2,
    y: 0,
    colors: ["#ffffff"],
    rows: [
      "...aaaaa...",
      "..aaaaaaa..",
      ".aaa...aaa.",
      "aaa.....aaa",
      "aa.......aa",
      "aa.......aa",
      "aa.......aa",
      "aaa.....aaa",
      ".aaa...aaa.",
      "..aaaaaaa..",
      "...aaaaa..."
    ]
  },
  "super-mag": {
    x: 2,
    y: 0,
    colors: ["#ff5dff", "#000000", "#ffffff"],
    rows: [
      "...aaaaa...",
      "..abbbbba..",
      ".abb...bba.",
      "abb.ccc.bba",
      "ab..c....ba",
      "ab..ccc..ba",
      "ab....c..ba",
      "abb.ccc.bba",
      ".abb...bba.",
      "..abbbbba..",
      "...aaaaa..."
    ]
  },
  "auto-defense": {
    x: 2,
    y: 1,
    colors: ["#000000", "#282879", "#ffffff"],
    rows: [
      "..aaaaaaa..",
      "..abbbbba..",
      "..abbbbba..",
      "..abbbbba..",
      "..aaaaaaa..",
      ".aacaaacaa.",
      "acaaacaaaca",
      "aaaaaaaaaaa",
      "aaaaaaaaaaa"
    ]
  },
  fuel: {
    x: 4,
    y: 1,
    colors: ["#000000", "#3c3c3c"],
    rows: [".aaaaa.", ".a...a.", "aaaaaaa", "abbbbba", "abababa", "abbabba", "abababa", "abbbbba", "aaaaaaa"]
  },
  "contact-trigger": {
    x: 4,
    y: 4,
    colors: ["#000000", "#3c3c3c"],
    rows: ["..aaa..", ".abbba.", "aaaaaaa"]
  }
};

/**
 * The runs of an icon: each is a row of pixels of one colour, as a rectangle a pixel high. Drawing the
 * runs draws the icon with far fewer shapes than its pixels.
 */
export function iconRuns(icon: Icon): { x: number; y: number; width: number; color: string }[] {
  const runs: { x: number; y: number; width: number; color: string }[] = [];
  icon.rows.forEach((row, dy) => {
    let start = 0;
    for (let i = 1; i <= row.length; i++) {
      if (i < row.length && row[i] === row[start]) continue;
      if (row[start] !== ".") {
        runs.push({
          x: icon.x + start,
          y: icon.y + dy,
          width: i - start,
          color: icon.colors[row.charCodeAt(start) - 97]
        });
      }
      start = i;
    }
  });
  return runs;
}
