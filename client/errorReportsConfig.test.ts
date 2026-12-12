import { describe, expect, it } from "vitest";

import { errorReportsDsn } from "./errorReportsConfig.mjs";

describe("errorReportsDsn", () => {
  const dsn = "https://key@o1.ingest.de.sentry.io/2";

  it("reports only from a production build at the root of the site", () => {
    expect(errorReportsDsn({ dsn, mode: "production", base: "/" })).toBe(dsn);
    expect(errorReportsDsn({ dsn, mode: "development", base: "/" })).toBe("");
    expect(errorReportsDsn({ dsn, mode: "production", base: "/pr-12/" })).toBe("");
  });

  it("reports nothing without a DSN", () => {
    expect(errorReportsDsn({ mode: "production", base: "/" })).toBe("");
    expect(errorReportsDsn({ dsn: "  ", mode: "production", base: "/" })).toBe("");
  });
});
