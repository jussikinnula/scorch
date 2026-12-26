import { readFileSync } from "node:fs";

import { marked } from "marked";
import type { Plugin } from "vite";

/** What a page of text is imported as: `import page from "../../site/src/content/pages/history.md?text"`. */
export interface TextSource {
  title: string;
  html: string;
}

/** A page of the site (site/src/content/pages) as HTML: the title of its head, its first paragraph and its text. */
export function textSource(markdown: string): TextSource {
  const [, head, body] = /^---\r?\n(.*?)\r?\n---\r?\n(.*)$/s.exec(markdown)!;
  // The head is YAML, with each value on a line of its own in quotes. Prettier takes single ones, where a quote is
  // written twice, when the text has double quotes in it; the double ones are as in JSON
  const value = (name: string): string => {
    const written = new RegExp(`^${name}: (".*"|'.*')\\r?$`, "m").exec(head)?.[1];
    if (!written) throw new Error(`The page has no ${name} in quotes`);
    return written.startsWith("'") ? written.slice(1, -1).replaceAll("''", "'") : JSON.parse(written);
  };
  return { title: value("title"), html: `<p>${value("lead")}</p>\n${marked.parse(body, { async: false })}` };
}

/**
 * The part of the build that reads a page of text of the site, which is Markdown, for the application for Windows and
 * Mac: it shows some of them as views of its own (client/pages/inApp.ts).
 */
export function textPages(): Plugin {
  return {
    name: "scorch-text-pages",
    enforce: "pre",
    load(id) {
      const [file, query] = id.split("?");
      if (query !== "text") return;
      this.addWatchFile(file);
      return `export default ${JSON.stringify(textSource(readFileSync(file, "utf8")))};`;
    }
  };
}
