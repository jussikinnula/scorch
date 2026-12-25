/**
 * The colours of the light under each sky and of each ground, as in the experiment in Godot (godot/field.gd on the branch
 * of pull request 531), so that the two can be compared.
 */
import type { Mountain, Scenery, Sky } from "../../shared/protocol";

export type Triple = [number, number, number];

/** A colour as the light is counted: twice as large a number is twice as much light, which it is not in #rrggbb. */
export function linear(hex: string): Triple {
  return [1, 3, 5].map((at) => linearPart(parseInt(hex.slice(at, at + 2), 16) / 255)) as Triple;
}

export const linearPart = (value: number) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);

export interface SkyLook {
  /** The colours from the top down. */
  top: string;
  middle: string;
  low: string;
  /** The light of the sun, and of everything else. */
  sun: string;
  ambient: string;
  /** How far down the field the sun is, from 0 to 1. */
  height: number;
  clouds: number;
  stars: number;
  /** Whether the sun itself is seen, and shines past the edges of the hills. */
  bare: boolean;
}

export const SKY_LOOKS: Record<Sky, SkyLook> = {
  sunset: {
    top: "#1c1f52",
    middle: "#7a3f78",
    low: "#f0793a",
    sun: "#ff9a4a",
    ambient: "#8a78a8",
    height: 0.7,
    clouds: 0.72,
    stars: 0.25,
    bare: true
  },
  plain: {
    top: "#2463b0",
    middle: "#6fa8dc",
    low: "#cfe2ee",
    sun: "#fff0d0",
    ambient: "#9fb8d8",
    height: 0.16,
    clouds: 0.62,
    stars: 0,
    bare: true
  },
  shaded: {
    top: "#20385c",
    middle: "#557a9c",
    low: "#b9c4c4",
    sun: "#ffe2b0",
    ambient: "#a8b8cc",
    height: 0.3,
    clouds: 0.8,
    stars: 0,
    bare: true
  },
  stars: {
    top: "#03050f",
    middle: "#0b1430",
    low: "#26345c",
    sun: "#b8c8f0",
    ambient: "#7484b8",
    height: 0.2,
    clouds: 0.42,
    stars: 1,
    bare: true
  },
  storm: {
    top: "#0d1118",
    middle: "#2a323e",
    low: "#56606a",
    sun: "#8fa0b4",
    ambient: "#8492a4",
    height: 0.3,
    clouds: 1.05,
    stars: 0,
    bare: false
  },
  cavern: {
    top: "#0a0706",
    middle: "#1c1210",
    low: "#4a2616",
    sun: "#ff8a40",
    ambient: "#8c7468",
    height: 0.8,
    clouds: 0,
    stars: 0,
    bare: false
  },
  black: {
    top: "#000000",
    middle: "#010103",
    low: "#04050a",
    sun: "#90a0c8",
    ambient: "#7078a0",
    height: 0.25,
    clouds: 0,
    stars: 0,
    bare: false
  }
};

/** The light and the dark layers of each ground; a scanned mountain is of its own kind. */
export const GROUND_LOOKS: Record<Scenery["ground"] | Mountain, [string, string]> = {
  earth: ["#a8744c", "#6a4430"],
  sand: ["#e6b47c", "#8a5434"],
  grass: ["#d8c8a0", "#80684c"],
  snow: ["#eef2f8", "#8296b4"],
  rock: ["#9a9690", "#46444a"],
  ice: ["#cfe6f4", "#5f86ac"]
};

export const groundLook = (scenery?: Scenery) => GROUND_LOOKS[scenery?.mountain ?? scenery?.ground ?? "earth"];

/** Where the sun is on the field: somewhere between its sides by the seed of the round, the same on every screen. */
export function sunPlace(field: { width: number; height: number; scenery?: Scenery }) {
  const across = ((field.scenery?.seed ?? 0) * 0.618034) % 1;
  return {
    x: field.width * (0.2 + 0.6 * across),
    y: field.height * SKY_LOOKS[field.scenery?.sky ?? "plain"].height
  };
}
