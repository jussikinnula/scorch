import * as Sentry from "@sentry/node";

/**
 * Reports the errors of the server to Sentry, when SENTRY_DSN is set (on Render). Imported first in index.ts,
 * so that it is set up before anything else is loaded. Not imported by rooms.ts, which runs in the browser too.
 *
 * No personal data is sent: not the addresses of the clients, nor their headers or what they send.
 */
const dsn = process.env.SENTRY_DSN?.trim();
if (dsn) {
  Sentry.init({
    dsn,
    // The backend has no version of its own: Render tells the commit that it runs
    release: process.env.RENDER_GIT_COMMIT ? `scorch-server@${process.env.RENDER_GIT_COMMIT}` : undefined,
    environment: process.env.SENTRY_ENVIRONMENT || "production",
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
    // The warnings and errors that the server writes to the console go to Sentry's logs too
    integrations: [
      Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
      // The memory, the processor and the delay of the event loop, once a minute as the other numbers (metricReports.ts)
      Sentry.nodeRuntimeMetricsIntegration({
        collectionIntervalMs: 60 * 1000,
        collect: { eventLoopDelayMax: true, memExternal: true }
      })
    ]
  });
}
