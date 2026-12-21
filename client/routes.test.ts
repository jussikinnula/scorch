import { describe, expect, it } from "vitest";

import { parseRoute, Route, toHash, toUrl } from "./routes";

describe("the routes", () => {
  it("are parsed from the hash", () => {
    expect(parseRoute("")).toEqual({ view: "home" });
    expect(parseRoute("#/")).toEqual({ view: "home" });
    expect(parseRoute("#/online")).toEqual({ view: "online" });
    expect(parseRoute("#/online/")).toEqual({ view: "online" });
    expect(parseRoute("#/online/new")).toEqual({ view: "new" });
    expect(parseRoute("#/hotseat")).toEqual({ view: "hotseat" });
    expect(parseRoute("#/solo")).toEqual({ view: "solo" });
    expect(parseRoute("#/tutorial")).toEqual({ view: "tutorial" });
    expect(parseRoute("#/tutorial/x")).toEqual({ view: "home" });
    expect(parseRoute("#/changelog")).toEqual({ view: "changelog" });
    expect(parseRoute("#/reference")).toEqual({ view: "reference" });
    expect(parseRoute("#/reference/heavy-roller")).toEqual({ view: "reference", item: "heavy-roller" });
    expect(parseRoute("#/settings")).toEqual({ view: "settings" });
    expect(parseRoute("#/privacy")).toEqual({ view: "privacy" });
    expect(parseRoute("#/symbols")).toEqual({ view: "symbols" });
    expect(parseRoute("#/screen/abc")).toEqual({ view: "screen", room: "abc" });
    expect(parseRoute("#/play/abc")).toEqual({ view: "play", room: "abc" });
    expect(parseRoute("#/controller/abc")).toEqual({ view: "controller", room: "abc" });
    expect(parseRoute("#/join/t0k-en_")).toEqual({ view: "join", token: "t0k-en_" });
    expect(parseRoute("#/watch/abcdef")).toEqual({ view: "watch", token: "abcdef" });
  });

  it("fall back to the front page", () => {
    expect(parseRoute("#/screen")).toEqual({ view: "home" });
    // The trial page of the look (issue 220) is gone: the look is in the game
    expect(parseRoute("#/ui")).toEqual({ view: "home" });
    // Nor is the trial page of the tanks (issue 229): the tanks are in the game
    expect(parseRoute("#/tanks")).toEqual({ view: "home" });
    // Nor is the trial page of the hues of a Funky Bomb (issue 383): the hues are in the game
    expect(parseRoute("#/funky")).toEqual({ view: "home" });
    // Nor is the trial page of the charges (issue 454): the look is in the game
    expect(parseRoute("#/charges")).toEqual({ view: "home" });
    // Nor is the trial page of the flash of a nuke (issue 237): the flash is in the game
    expect(parseRoute("#/flash")).toEqual({ view: "home" });
    // Nor is the trial page of the storm (issue 243): the storm is in the game
    expect(parseRoute("#/storm")).toEqual({ view: "home" });
    // Nor that of the wind in the sky (issues 278, 282): the smoke and the clouds are in the game
    expect(parseRoute("#/wind")).toEqual({ view: "home" });
    // Nor is the trial page of the skies (issue 234, and of the sun, the moon and the shooting stars of issues 276, 277
    // and 281): they are in the game
    expect(parseRoute("#/skies")).toEqual({ view: "home" });
    // Nor is the trial page of the aurora (issue 281): the aurora is in the game
    expect(parseRoute("#/aurora")).toEqual({ view: "home" });
    // Nor is the trial page of the light of fires at night (issue 466): the light is in the game
    expect(parseRoute("#/glow")).toEqual({ view: "home" });
    // Nor is the trial page of the snow (issue 387): it snows in the game
    expect(parseRoute("#/snow")).toEqual({ view: "home" });
    // Nor is the trial page of the encounters of the sky (issue 389): the cyclist and the jet are in the game
    expect(parseRoute("#/encounters")).toEqual({ view: "home" });
    // Nor is the trial page of the beam of a Laser (issue 460): the thin ruby beam is in the game
    expect(parseRoute("#/laser")).toEqual({ view: "home" });
    // Nor is the trial page of the soft shadows under the tanks (issue 465): the soft look is in the game
    expect(parseRoute("#/shadows")).toEqual({ view: "home" });
    // Nor is the trial page of the stars (issue 292): the soft stars are in the game
    expect(parseRoute("#/stars")).toEqual({ view: "home" });
    // Nor is the trial page of the dust where falling dirt lands (issue 455): "Crumbs" is in the game
    expect(parseRoute("#/fall")).toEqual({ view: "home" });
    // Nor is the trial page of the dirt weapons (issues 456 to 458 and 489): their looks and the time of digging are in the game
    expect(parseRoute("#/dirt")).toEqual({ view: "home" });
    // Nor is the trial page of the flames of Napalm (issue 244): the flames are in the game
    expect(parseRoute("#/flames")).toEqual({ view: "home" });
    // Nor is the trial page of the ground (issue 275): the ground of grains and stones is in the game
    expect(parseRoute("#/terrain")).toEqual({ view: "home" });
    // Nor is the trial page of the forms of the land (issue 467): the forms are in the game
    expect(parseRoute("#/land")).toEqual({ view: "home" });
    // Nor is the trial page of the mud of Liquid Dirt (issue 459): the mud is in the game
    expect(parseRoute("#/mud")).toEqual({ view: "home" });
    // Nor is the trial page of the sparks of a tank that goes up in them (issue 461): the streaks are in the game
    expect(parseRoute("#/sparks")).toEqual({ view: "home" });
    // Nor that of the greens and the mountains: tufts, moss and smooth mountains are in the game
    expect(parseRoute("#/ground")).toEqual({ view: "home" });
    // Nor is that of the materials of the ground (issue 305): those that were chosen are in the game
    expect(parseRoute("#/materials")).toEqual({ view: "home" });
    // Nor is the trial page of the sounds of hits (issue 290)
    expect(parseRoute("#/sounds")).toEqual({ view: "home" });
    // Nor is the trial page of the destroyed tanks (issue 299): their wrecks are in the game
    expect(parseRoute("#/wrecks")).toEqual({ view: "home" });
    // Nor is the trial page of the parachutes (issue 312): the parachute of cloth is in the game
    expect(parseRoute("#/parachutes")).toEqual({ view: "home" });
    // Nor is that of the sounds of a tank that blows up (issue 315): the one that was chosen is in the game
    expect(parseRoute("#/tank-sounds")).toEqual({ view: "home" });
    // Nor is the trial page of the weapons in flight (issue 374): their pictures are in the game
    expect(parseRoute("#/projectiles")).toEqual({ view: "home" });
    // Nor is the trial page of the shields (issue 475): the bubbles of energy are in the game
    expect(parseRoute("#/shields")).toEqual({ view: "home" });
    expect(parseRoute("#/online/old")).toEqual({ view: "home" });
    expect(parseRoute("#/changelog/1.0.0")).toEqual({ view: "home" });
    expect(parseRoute("#/reference/missile/more")).toEqual({ view: "home" });
    expect(parseRoute("#/settings/sound")).toEqual({ view: "home" });
    expect(parseRoute("#/online/new/extra")).toEqual({ view: "home" });
    expect(parseRoute("#/screen/abc/extra")).toEqual({ view: "home" });
    expect(parseRoute("#/unknown/abc")).toEqual({ view: "home" });
    // The trial of the sound of a speech bubble (issue 316), which is over
    expect(parseRoute("#/bubble-sounds")).toEqual({ view: "home" });
    // The trial of the stereo of the effects (issue 411), which is over
    expect(parseRoute("#/stereo")).toEqual({ view: "home" });
    expect(parseRoute("#/join/<script>")).toEqual({ view: "home" });
  });

  it("survive a round trip", () => {
    const routes: Route[] = [
      { view: "home" },
      { view: "online" },
      { view: "new" },
      { view: "hotseat" },
      { view: "solo" },
      { view: "tutorial" },
      { view: "changelog" },
      { view: "reference" },
      { view: "reference", item: "missile" },
      { view: "settings" },
      { view: "privacy" },
      { view: "screen", room: "abc" },
      { view: "play", room: "abc" },
      { view: "controller", room: "abc" },
      { view: "join", token: "xyz" },
      { view: "watch", token: "xyz" }
    ];
    for (const route of routes) expect(parseRoute(toHash(route))).toEqual(route);
  });

  it("have an address for a QR code", () => {
    expect(toUrl({ view: "join", token: "xyz" })).toBe(`${window.location.origin}/#/join/xyz`);
  });
});
