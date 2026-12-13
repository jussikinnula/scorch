/**
 * Showing the big screen of a hotseat game on a TV with the Presentation API (a trial for issue 248).
 *
 * The device that is the screen asks the browser for a display (a Chromecast, for example) and has its own screen
 * page opened there. The page on the TV has a storage of its own, so it does not know the host key: the device
 * that started the cast sends it over the connection of the presentation, never in the address. With the key the
 * page on the TV takes the room over as its screen (`host`), the device that started it is told `replaced`, and
 * becomes a player instead.
 *
 * The types of the Presentation API are not in the DOM types of TypeScript, so the little that is used is here.
 */

interface Connection extends EventTarget {
  readonly state: "connecting" | "connected" | "closed" | "terminated";
  send(message: string): void;
  terminate(): void;
}

interface Request {
  start(): Promise<Connection>;
}

interface Receiver {
  readonly connectionList: Promise<EventTarget & { readonly connections: readonly Connection[] }>;
}

interface Presentation {
  receiver?: Receiver | null;
}

/** What the device that started the cast tells the page on the TV. */
interface HostMessage {
  type: "scorch-host";
  room: string;
  hostKey: string;
}

const presentation = () => (navigator as Navigator & { presentation?: Presentation }).presentation;

/** Whether this browser can try to show a page on another display. Only a secure page can (HTTPS or localhost). */
export function canCast() {
  return typeof window !== "undefined" && window.isSecureContext && "PresentationRequest" in window;
}

/** Whether this page is shown on another display by the device that started it. */
export function isCastReceiver() {
  return Boolean(presentation()?.receiver);
}

// The connection is kept, so that it is not collected while the page moves on to being a controller
let current: Connection | null = null;

/** Why a cast did not start, in words for the player. */
export function castProblem(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "AbortError") return null;
  if (name === "NotFoundError") return "No display was found that can show this page.";
  return "This browser cannot show the game on a TV.";
}

/**
 * Opens the screen of a room on a display the player chooses, and gives it the host key. Resolves when the
 * display has the key, and rejects as PresentationRequest.start does, e.g. when the player cancels.
 */
export async function castScreen(screenUrl: string, room: string, hostKey: string, onEnd: () => void) {
  const Constructor = (window as unknown as { PresentationRequest: new (urls: string[]) => Request })
    .PresentationRequest;
  const connection = await new Constructor([screenUrl]).start();
  current = connection;
  // Casting can also be stopped on the TV or from the cast menu of the browser
  connection.addEventListener("terminate", () => {
    if (current !== connection) return;
    current = null;
    onEnd();
  });
  const message: HostMessage = { type: "scorch-host", room, hostKey };
  if (connection.state === "connected") connection.send(JSON.stringify(message));
  else
    await new Promise<void>((resolve, reject) => {
      connection.addEventListener("connect", () => {
        connection.send(JSON.stringify(message));
        resolve();
      });
      connection.addEventListener("close", () => reject(new DOMException("closed", "AbortError")));
    });
}

/** Ends the cast that this page started: the page on the TV is closed. */
export function stopCasting() {
  const connection = current;
  current = null;
  if (connection && connection.state !== "terminated") connection.terminate();
}

/** Whether this page started a cast that is still going. */
export function isCasting() {
  return current !== null && current.state !== "closed" && current.state !== "terminated";
}

/** On the TV: waits for the host key of a room from the device that started the cast. */
export async function receiveHostKey(room: string): Promise<string> {
  const receiver = presentation()?.receiver;
  if (!receiver) throw new Error("This page is not shown by another device");
  const list = await receiver.connectionList;
  return new Promise((resolve) => {
    const listen = (connection: Connection) =>
      connection.addEventListener("message", (event) => {
        try {
          const message = JSON.parse(String((event as MessageEvent).data)) as Partial<HostMessage>;
          if (message.type === "scorch-host" && message.room === room && typeof message.hostKey === "string")
            resolve(message.hostKey);
        } catch {
          // Not a message of ours
        }
      });
    list.connections.forEach(listen);
    list.addEventListener("connectionavailable", (event) =>
      listen((event as Event & { connection: Connection }).connection)
    );
  });
}
