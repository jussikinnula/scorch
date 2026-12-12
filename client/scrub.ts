/**
 * An address with the code of a room or the token of an invitation taken out of its route, e.g.
 * https://scorch.mobile/#/join/abc123 -> https://scorch.mobile/#/join/:code. What is sent to Sentry is
 * scrubbed with it, so that a report never holds the way into someone's game.
 */
export function scrubUrl(url: string): string {
  return url.replace(/#\/(join|play|screen|controller)\/[^/?#\s]+/g, "#/$1/:code");
}
