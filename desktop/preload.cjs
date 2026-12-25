/* global require */
/* eslint-disable @typescript-eslint/no-require-imports */
// What the page may ask of the application: DesktopBridge in client/desktop.ts, and nothing else. A preload script of
// a page in the sandbox cannot be a module.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("scorchDesktop", {
  updateState: () => ipcRenderer.invoke("update-state"),
  onUpdate: (listener) => {
    const handler = (_, state) => listener(state);
    ipcRenderer.on("update", handler);
    return () => ipcRenderer.removeListener("update", handler);
  },
  checkForUpdate: () => ipcRenderer.send("update-check"),
  restart: () => ipcRenderer.send("update-restart"),
  exit: () => ipcRenderer.send("exit")
});
