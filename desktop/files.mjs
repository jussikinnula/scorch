import { isAbsolute, join, relative } from "node:path";

/**
 * The page of the application has an address of its own, scorch://app/, and its files are those of the build of the
 * frontend. It is an origin as that of a website is: the settings of the player are kept under it, and the backend is
 * told it and allows it (ALLOWED_ORIGINS in render.yaml). So it must never change.
 */
export const SCHEME = "scorch";
export const ORIGIN = `${SCHEME}://app`;

const TYPES = {
  css: "text/css",
  html: "text/html",
  jpg: "image/jpeg",
  js: "text/javascript",
  json: "application/json",
  mp3: "audio/mpeg",
  mp4: "video/mp4",
  ogg: "audio/ogg",
  png: "image/png",
  svg: "image/svg+xml",
  txt: "text/plain",
  wav: "audio/wav",
  webmanifest: "application/manifest+json",
  webp: "image/webp",
  woff2: "font/woff2",
  xml: "application/xml"
};

export const typeOf = (file) => TYPES[file.split(".").pop().toLowerCase()] ?? "application/octet-stream";

/** Whether an address is of the page of the application, and not of a site, which opens in the browser of the player. */
export function isOwn(address) {
  try {
    const url = new URL(address);
    return url.protocol === `${SCHEME}:` && url.host === "app";
  } catch {
    return false;
  }
}

/** Whether an address may be opened in the browser of the player: a site, and nothing else that the system would open. */
export function isSite(address) {
  try {
    return ["https:", "http:"].includes(new URL(address).protocol);
  } catch {
    return false;
  }
}

/** The file of an address of the page in the folder of the build, or null for one outside the folder. */
export function fileOf(address, folder) {
  if (!isOwn(address)) return null;
  let path;
  try {
    path = decodeURIComponent(new URL(address).pathname);
  } catch {
    return null;
  }
  const file = join(folder, path.endsWith("/") ? `${path}index.html` : path);
  const inside = relative(folder, file);
  return inside.startsWith("..") || isAbsolute(inside) || path.includes("\0") ? null : file;
}

/**
 * What the page may load and connect to: its own files, and the backend, whose address is in the build. The styles
 * of the elements are written by React.
 */
export const POLICY = [
  "default-src 'self'",
  "connect-src 'self' https: wss: http://localhost:* ws://localhost:*",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "frame-src 'none'"
].join("; ");
