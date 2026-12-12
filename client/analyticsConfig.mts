/**
 * The website id of Umami that a build counts with, or "" when it counts nothing. It is read by the Vite
 * configuration, so it must not use what only the browser has.
 *
 * Only a production build at the root of the site counts: not the development server, and not the previews
 * of pull requests, which are at /pr-N/ of previews.scorch.mobile and would otherwise mix with the real players.
 */
export function analyticsWebsiteId(options: { websiteId?: string; mode: string; base: string }): string {
  const id = options.websiteId?.trim() ?? "";
  if (!id || options.mode !== "production" || options.base !== "/") return "";
  return id;
}
