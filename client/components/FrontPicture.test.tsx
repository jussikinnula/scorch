import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import FrontPicture from "./FrontPicture";

function preferences(reduced = false, saveData = false) {
  const motion = Object.assign(new EventTarget(), { matches: reduced });
  vi.stubGlobal("matchMedia", () => motion);
  const network = Object.assign(new EventTarget(), { saveData });
  Object.defineProperty(navigator, "connection", { configurable: true, value: network });
  return { motion, network };
}

function hideTab(hidden: boolean) {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  fireEvent(document, new Event("visibilitychange"));
}

describe("the picture of the front page", () => {
  beforeEach(() => {
    preferences();
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
    vi.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "connection");
  });

  it.each([
    [390, "720"],
    [1920, "1080"]
  ])("shows the poster before playing a silent loop at a window width of %i", (width, size) => {
    vi.stubGlobal("innerWidth", width);
    const { container } = render(<FrontPicture />);
    const backdrop = container.querySelector(".front-picture")!;
    expect(backdrop).toHaveAttribute("aria-hidden", "true");
    const poster = backdrop.querySelector("img")!;
    expect(poster.src).toContain("hero.jpg");
    expect(backdrop.querySelector("video")).toBeNull();

    fireEvent.load(poster);
    const film = backdrop.querySelector("video")!;
    expect(film.src).toContain(`hero-${size}.h264.mp4`);
    expect(film.muted && film.loop && film.playsInline).toBe(true);
    expect(film).not.toHaveClass("front-picture__film--shown");
    fireEvent.playing(film);
    expect(film).toHaveClass("front-picture__film--shown");
    fireEvent.error(film);
    expect(film).not.toHaveClass("front-picture__film--shown");
  });

  it("keeps the poster if autoplay is blocked", async () => {
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValue(new Error("Autoplay blocked"));
    const { container } = render(<FrontPicture />);
    fireEvent.load(container.querySelector("img")!);
    await waitFor(() => expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce());
    expect(container.querySelector("video")).not.toHaveClass("front-picture__film--shown");
  });

  it.each(["motion", "data"])("follows the %s preference, including changes while the page is open", (setting) => {
    const { motion, network } = preferences(setting === "motion", setting === "data");
    const { container } = render(<FrontPicture />);
    fireEvent.load(container.querySelector("img")!);
    expect(container.querySelector("video")).toBeNull();
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();

    const update = (still: boolean) => {
      if (setting === "motion") motion.matches = still;
      else network.saveData = still;
      act(() => {
        (setting === "motion" ? motion : network).dispatchEvent(new Event("change"));
      });
    };
    update(false);
    const film = container.querySelector("video")!;
    expect(film).toHaveAttribute("src");
    update(true);
    expect(container.querySelector("video")).toBeNull();
    expect(film).not.toHaveAttribute("src");
    expect(film.load).toHaveBeenCalledOnce();
  });

  it.each([
    [30, true],
    [31, false]
  ])("keeps playing only when at least 20 frames per second are shown (%i dropped)", (dropped, playing) => {
    const { container } = render(<FrontPicture />);
    fireEvent.load(container.querySelector("img")!);
    const film = container.querySelector("video")!;
    Object.defineProperty(film, "getVideoPlaybackQuality", {
      value: () => ({ totalVideoFrames: 90, droppedVideoFrames: dropped })
    });
    film.currentTime = 3;
    fireEvent.timeUpdate(film);
    expect(Boolean(container.querySelector("video"))).toBe(playing);
    expect(container.querySelector("img")).not.toBeNull();
  });

  it("waits in a hidden tab, pauses and resumes the same film, and releases it on leaving", () => {
    hideTab(true);
    const { container, unmount } = render(<FrontPicture />);
    fireEvent.load(container.querySelector("img")!);
    const film = container.querySelector("video")!;
    expect(film).not.toHaveAttribute("src");
    hideTab(false);
    expect(film.play).toHaveBeenCalledOnce();
    film.currentTime = 3;
    hideTab(true);
    expect(film.pause).toHaveBeenCalled();
    hideTab(false);
    expect(film.play).toHaveBeenCalledTimes(2);
    expect(film.currentTime).toBe(3);
    unmount();
    expect(film).not.toHaveAttribute("src");
    hideTab(false);
    expect(film.play).toHaveBeenCalledTimes(2);
  });
});
