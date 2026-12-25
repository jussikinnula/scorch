// What the rules use of QuickJS-ng beyond the language
declare module "qjs:os" {
  export const setTimeout: (callback: () => void, delay: number) => unknown;
  export const clearTimeout: (timer: unknown) => void;
  export const setInterval: (callback: () => void, delay: number) => unknown;
  export const clearInterval: (timer: unknown) => void;
  export class Worker {
    constructor(module: string);
    static parent: Worker;
    onmessage: ((event: { data: unknown }) => void) | null;
    postMessage(message: unknown): void;
  }
}
declare module "qjs:std" {
  interface File {
    getline(): string | null;
    puts(text: string): void;
    flush(): void;
  }
  const input: File;
  const output: File;
  export { input as in, output as out };
  export const exit: (code: number) => never;
}
