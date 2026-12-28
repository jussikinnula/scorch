import * as Sentry from "@sentry/node";

import Metrics from "./metrics";

/** How often the numbers are sent, in milliseconds. */
export const REPORT_INTERVAL = 60 * 1000;

/**
 * Sends the numbers of the server to Sentry once a minute, when it is set up (errorReports.ts); otherwise nothing is
 * done. What Node itself tells (the memory, the processor and the delay of the event loop) is sent by an integration
 * of Sentry, which is set up there too.
 */
export function reportMetrics(metrics: Metrics) {
  if (!Sentry.isEnabled()) return;
  // Each start is counted: one that no deploy explains is a crash
  Sentry.metrics.count("server.started");
  setInterval(() => {
    for (const { name, kind, value, unit, attributes } of metrics.take())
      Sentry.metrics[kind](name, value, { unit, attributes });
  }, REPORT_INTERVAL).unref();
}
