import type { Breadcrumb, ErrorEvent } from "@sentry/react";

import { scrubUrl } from "./scrub";

/** The rate of the replays of sessions that had an error: all of them, as errors are few. None of the others. */
const REPLAYS_ON_ERROR = 1;

/** What Sentry is told of an error: the codes of rooms and the tokens of invitations taken out of the addresses. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  if (event.request?.url) event.request.url = scrubUrl(event.request.url);
  if (event.request?.headers?.Referer) event.request.headers.Referer = scrubUrl(event.request.headers.Referer);
  return event;
}

/** A breadcrumb with the addresses in it scrubbed (navigations, requests). */
export function scrubBreadcrumb(breadcrumb: Breadcrumb): Breadcrumb {
  const data = breadcrumb.data;
  if (data) {
    for (const key of ["from", "to", "url"]) {
      if (typeof data[key] === "string") data[key] = scrubUrl(data[key]);
    }
  }
  if (breadcrumb.message) breadcrumb.message = scrubUrl(breadcrumb.message);
  return breadcrumb;
}

/**
 * Starts reporting the errors of the page to Sentry, when the build has a DSN for it (see
 * errorReportsConfig.mts). The SDK is loaded only then, so that a build without it does not carry it.
 *
 * No personal data is sent: no address on the network, and the codes of rooms are taken out of the addresses.
 * A replay of the page is kept only of a session that had an error, with every text masked and every picture
 * left out; the field is a canvas, which a replay does not record.
 */
export async function startErrorReports(dsn = __SENTRY_DSN__) {
  if (!dsn) return;
  const Sentry = await import("@sentry/react");
  Sentry.init({
    dsn,
    release: `scorch@${__VERSION__}`,
    environment: "production",
    // Nothing that tells who the player is: no user or address, no cookies, headers or bodies, no query
    // parameters, and no values of variables
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      stackFrameVariables: false
    },
    integrations: [
      Sentry.replayIntegration({ maskAllText: true, blockAllMedia: true }),
      // The warnings and errors that the game writes to the console go to Sentry's logs too
      Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] })
    ],
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: REPLAYS_ON_ERROR,
    beforeSend: scrubEvent,
    beforeBreadcrumb: scrubBreadcrumb
  });
}
