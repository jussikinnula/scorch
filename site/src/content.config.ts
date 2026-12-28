import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { z } from "astro/zod";

/**
 * The pages of text, each a Markdown file at an address of its own. The application for Windows and Mac shows some of
 * the same files as views of the game (client/pages/inApp.ts), so what they use is plain Markdown.
 */
const pages = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/pages" }),
  schema: z.object({
    /** The heading of the page. */
    title: z.string(),
    /** The title of the tab and of a search result. */
    head: z.string().max(65),
    description: z.string().min(80).max(175),
    /** The first paragraph, larger than the rest. */
    lead: z.string(),
    /** Its name in the links between the pages, and its place among them. A page without a place is not in the menu. */
    name: z.string(),
    order: z.number().optional(),
    /** An article that goes deeper into one thing. It is linked to from the foot of every page, and not in the menu. */
    guide: z.boolean().default(false)
  })
});

const faq = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/faq" }),
  schema: z.object({ question: z.string(), order: z.number() })
});

export const collections = { pages, faq };
