import * as os from "qjs:os";

// What a browser and Node have and QuickJS does not, as far as the rules use it. Imported before them
Object.assign(globalThis, {
  setTimeout: (callback: () => void, delay = 0) => os.setTimeout(callback, delay),
  clearTimeout: (timer: unknown) => timer != null && os.clearTimeout(timer),
  setInterval: (callback: () => void, delay = 0) => os.setInterval(callback, delay),
  clearInterval: (timer: unknown) => timer != null && os.clearInterval(timer),
  queueMicrotask: (callback: () => void) => void Promise.resolve().then(callback),
  // The messages of the game are JSON anyway
  structuredClone: (value: unknown) => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as unknown)),
  // Of a game that nobody else can join: its code and keys guard nothing, and need not be hard to guess
  crypto: {
    getRandomValues: (values: Uint8Array | Uint32Array) => {
      for (let i = 0; i < values.length; i++) values[i] = Math.floor(Math.random() * 2 ** 32);
      return values;
    }
  },
  // Only the address of the Worker that host.ts replaces
  URL: class {
    constructor(readonly href: string) {}
  }
});

// QuickJS knows no languages: the texts of the missions have sums of money in the way of English
Number.prototype.toLocaleString = function () {
  return String(this).replace(/\B(?=(\d{3})+$)/g, ",");
};
