// The application for Windows and Mac: the build of the frontend in a window of its own (README.md, "The application
// for Windows and Mac"). The game itself is not here: this opens its page, and keeps the application up to date.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";

import { app, BrowserWindow, ipcMain, Menu, protocol, session, shell } from "electron";
import electronUpdater from "electron-updater";

import { fileOf, isOwn, isSite, ORIGIN, POLICY, SCHEME, typeOf } from "./files.mjs";
import { CHECK_INTERVAL, createUpdates } from "./updates.mjs";

const MAC = process.platform === "darwin";
/** The build of the frontend: in a package beside this file, otherwise where the build leaves it. */
const WEB = app.isPackaged ? join(import.meta.dirname, "web") : join(import.meta.dirname, "..", "dist");

/** What the page may use of what a browser asks the player about. */
const PERMISSIONS = ["fullscreen", "keyboardLock", "screen-wake-lock", "clipboard-sanitized-write"];

/** @type {BrowserWindow | null} */
let window = null;

// Before the application is ready: the page is one of a secure site with a storage of its own
protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }
]);

async function serve(request) {
  const file = fileOf(request.url, WEB);
  if (!file) return new Response(null, { status: 404 });
  try {
    return new Response(await readFile(file), {
      headers: { "Content-Type": typeOf(file), "Content-Security-Policy": POLICY }
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

const openSite = (address) => {
  if (isSite(address)) void shell.openExternal(address);
};

function openWindow() {
  window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 360,
    minHeight: 360,
    title: "SCORCH",
    backgroundColor: "#101018",
    webPreferences: {
      preload: join(import.meta.dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      spellcheck: false
    }
  });
  window.on("closed", () => (window = null));
  void window.loadURL(`${ORIGIN}/`);
}

// The window shows the game and nothing else: every other address opens in the browser of the player
app.on("web-contents-created", (_, contents) => {
  contents.setWindowOpenHandler(({ url }) => {
    openSite(url);
    return { action: "deny" };
  });
  contents.on("will-navigate", (event) => {
    if (isOwn(event.url)) return;
    event.preventDefault();
    openSite(event.url);
  });
  contents.on("will-attach-webview", (event) => event.preventDefault());
});

/** On a Mac the keys for quitting and copying are those of the menu. In Windows a menu would only take Alt from the game. */
const menu = () =>
  MAC ? Menu.buildFromTemplate([{ role: "appMenu" }, { role: "editMenu" }, { role: "windowMenu" }]) : null;

function start() {
  Menu.setApplicationMenu(menu());
  protocol.handle(SCHEME, serve);
  session.defaultSession.setPermissionRequestHandler((_, permission, answer) =>
    answer(PERMISSIONS.includes(permission))
  );
  session.defaultSession.setPermissionCheckHandler((_, permission) => PERMISSIONS.includes(permission));

  const updates = createUpdates(electronUpdater.autoUpdater, (state) => window?.webContents.send("update", state));
  // Only a package knows where its updates are
  const check = () => app.isPackaged && void updates.check();
  ipcMain.handle("update-state", () => updates.state());
  ipcMain.on("update-check", check);
  ipcMain.on("update-restart", () => updates.restart());
  // On a Mac too, where closing the window alone leaves the application running
  ipcMain.on("exit", () => app.quit());

  openWindow();
  check();
  setInterval(check, CHECK_INTERVAL);
  app.on("activate", () => {
    if (!window) openWindow();
  });
}

// One at a time: a second one would share the storage of the first
if (app.requestSingleInstanceLock()) {
  app.on("second-instance", () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.on("window-all-closed", () => {
    if (!MAC) app.quit();
  });
  void app.whenReady().then(start);
} else app.quit();
