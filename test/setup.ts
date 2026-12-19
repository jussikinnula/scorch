import { afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";

// What a test stores in the browser is not there for the next one
afterEach(() => {
  if (typeof window === "undefined") return;
  window.localStorage?.clear();
  window.sessionStorage?.clear();
});

// The test environment cannot draw: a canvas has no context there, and what draws on one skips the drawing
if (typeof HTMLCanvasElement !== "undefined") HTMLCanvasElement.prototype.getContext = () => null;
