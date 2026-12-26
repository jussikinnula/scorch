import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** The icons of the game are those of the site too, at the root, where search engines look for them. */
const ICONS = { "favicon.svg": "image/svg+xml", "favicon.png": "image/png", "apple-touch-icon.png": "image/png" };

export const getStaticPaths = () => Object.keys(ICONS).map((icon) => ({ params: { icon } }));

export function GET({ params }: { params: { icon: keyof typeof ICONS } }) {
  // The build is run in the folder of the site
  const file = readFileSync(resolve(process.cwd(), "../client/public", params.icon));
  return new Response(new Uint8Array(file), { headers: { "Content-Type": ICONS[params.icon] } });
}
