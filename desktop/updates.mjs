/** How often an update is looked for while the application is open, in milliseconds. */
export const CHECK_INTERVAL = 60 * 60 * 1000;

/**
 * The updates of the application. A new version is downloaded in the background, and is installed when the player
 * asks for it or closes the application: never by itself in the middle of a game.
 *
 * @param updater The autoUpdater of electron-updater.
 * @param tell Called with each change of the state (UpdateState in client/desktop.ts).
 */
export function createUpdates(updater, tell) {
  let state = { status: "idle" };
  const change = (next) => {
    // What is ready stays ready, whatever is told after it
    if (state.status === "ready") return;
    state = next;
    tell(state);
  };

  updater.on("checking-for-update", () => change({ status: "checking" }));
  updater.on("update-not-available", () => change({ status: "idle" }));
  updater.on("update-available", () => change({ status: "downloading", percent: 0 }));
  updater.on("download-progress", ({ percent }) => change({ status: "downloading", percent }));
  updater.on("update-downloaded", ({ version }) => change({ status: "ready", version }));
  updater.on("error", () => change({ status: "failed" }));

  const check = async () => {
    if (["checking", "downloading", "ready"].includes(state.status)) return;
    try {
      const result = await updater.checkForUpdates();
      await result?.downloadPromise;
    } catch {
      // No network, for example. The game goes on, and it is tried again
      change({ status: "failed" });
    }
  };

  return {
    state: () => state,
    check,
    restart: () => {
      // Without the windows of the installer, and the game opens again after it
      if (state.status === "ready") updater.quitAndInstall(true, true);
    }
  };
}
