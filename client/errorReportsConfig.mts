/**
 * The DSN of Sentry that a build reports its errors to, or "" when it reports none. It is read by the Vite
 * configuration, so it must not use what only the browser has.
 *
 * As with the counting of the game (analyticsConfig.mts), only a production build at the root of the site
 * reports: not the development server, and not the previews of pull requests at /pr-N/.
 */
export function errorReportsDsn(options: { dsn?: string; mode: string; base: string }): string {
  const dsn = options.dsn?.trim() ?? "";
  if (!dsn || options.mode !== "production" || options.base !== "/") return "";
  return dsn;
}
