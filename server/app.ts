import express, { json } from "express";
import { createServer } from "http";
import cors from "cors";
import * as Sentry from "@sentry/node";

import robots from "./robots";
import { createSocketServer, SocketOptions } from "./socket";

export interface AppOptions extends SocketOptions {
  /**
   * A folder of a build of the frontend to serve. The frontend is deployed separately, but the server
   * can still serve it, e.g. to try the whole app locally. Nothing is served if this is not given.
   */
  frontend?: string;
}

/** The backend: the HTTP API and the WebSocket API on the same server, which is not listening yet. */
export function createApp(options: AppOptions = {}) {
  const { allowedOrigins = [], frontend } = options;
  const app = express();
  const server = createServer(app);

  // Middlewares
  app.use(cors(allowedOrigins.length > 0 ? { origin: allowedOrigins } : undefined));
  app.use(json());

  // Controllers
  app.get("/health", (request, response) => {
    // The numbers tell whether a deploy, which ends the games, would be in anyone's way
    response.set("Cache-Control", "no-store").send({ status: "ok", ...stats() });
  });
  app.get("/robots.txt", robots);

  if (frontend) {
    // Server static files
    app.use(express.static(frontend, { index: false }));

    // SPA controller (e.g. serve index.html for all unknown paths). With a root only the part under it is
    // checked for dotfiles, so that a checkout under a dot-folder such as .claude/worktrees works too (#424).
    app.use((req, res) => {
      res.sendFile("index.html", { root: frontend });
    });
  }

  // The errors of the requests go to Sentry, when it is set up (errorReports.ts); otherwise this does nothing
  Sentry.setupExpressErrorHandler(app);

  // WebSocket API
  const { sockets, stats } = createSocketServer(server, options);

  return { app, server, sockets };
}
