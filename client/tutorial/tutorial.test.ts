import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FieldState, RoomState, ServerMessage, TankState } from "../../shared/protocol";
import { createJudge, missFeedback, Standing } from "./judge";
import { createMissionMatch } from "./match";
import { Mission, MISSIONS, PLAYER, SHIELD_DELAY, spotOf, TARGET } from "./missions";
import { forgetDone, loadDone, markDone, nextMission } from "./progress";

const missionOf = (id: string) => MISSIONS.find((mission) => mission.id === id)!;

/** A mission as the page plays it: its match, its judge, and what the page was told. */
async function start(mission: Mission) {
  const match = createMissionMatch(mission);
  const judge = createJudge(mission);
  const messages: ServerMessage[] = [];
  let room: RoomState | undefined;
  match.api.subscribe((message) => {
    messages.push(message);
    if (message.type === "room") room = message.state;
    judge.observe(message);
  });
  match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
  await vi.advanceTimersByTimeAsync(0);
  const field = () =>
    messages.find((message): message is Extract<ServerMessage, { type: "field" }> => message.type === "field")?.field;
  return { match, judge, messages, room: () => room, field };
}

/** Plays a mission with the given shots, each fired when the one before is over, as the page shows it. */
async function play(mission: Mission, aims: readonly { angle: number; power: number }[]) {
  const game = await start(mission);
  const standings: Standing[] = [];
  try {
    for (const aim of aims) {
      if (game.judge.standing().outcome !== "playing") break;
      game.match.api.send({ type: "aim", ...aim });
      game.match.api.send({ type: "fire" });
      // The flight, the explosion and the reload of a Baby Missile
      await vi.advanceTimersByTimeAsync(8000);
      standings.push(game.judge.standing());
    }
    return { standings, standing: game.judge.standing() };
  } finally {
    game.match.close();
  }
}

/** A player who does what the feedback says: halves the change of power after each miss that changes the way. */
async function follow(mission: Mission, angle: number) {
  let power = 500;
  let step = 200;
  let last = 0;
  const powers: number[] = [];
  let standing: Standing = { outcome: "playing", shots: 0, feedback: null };
  for (let shot = 0; shot < mission.shots! && standing.outcome === "playing"; shot++) {
    powers.push(power);
    standing = (
      await play(
        mission,
        powers.map((p) => ({ angle, power: p }))
      )
    ).standing;
    const more = standing.feedback?.includes("more power") ?? false;
    const way = more ? 1 : -1;
    if (last !== 0 && way !== last) step = Math.max(10, Math.round(step / 2));
    last = way;
    power = Math.max(50, Math.min(1000, power + way * step));
  }
  return { standing, powers };
}

/** A minimal field for feeding the judge by hand. */
const fieldOf = (tanks: Partial<TankState>[]): FieldState =>
  ({
    width: 1280,
    height: 720,
    terrain: [],
    wind: 0,
    walls: "none",
    tanks: tanks.map((tank, id) => ({ id, x: 0, y: 500, angle: 45, power: 500, energy: 100, shield: 0, ...tank }))
  }) as FieldState;

describe("tutorial", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sets up each mission the same every time, as its scene has it", async () => {
    for (const mission of MISSIONS) {
      const first = await start(mission);
      const again = await start(mission);
      try {
        // The shop of the shopping mission is the player's own: the round comes after it
        if (mission.id === "shop")
          for (const game of [first, again]) {
            game.match.api.send({ type: "ready" });
            await vi.advanceTimersByTimeAsync(0);
          }
        expect(again.field()).toEqual(first.field());
        const field = first.field()!;
        const scene = mission.scene;
        if (scene) {
          expect(field.tanks.find((tank) => tank.id === PLAYER)!.x).toBe(Math.round(scene.player * 1280));
          expect(field.tanks.find((tank) => tank.id === TARGET)!.x).toBe(Math.round(scene.target * 1280));
          expect(field.wind).toBe(scene.wind);
        }
        expect(first.room()?.phase).toBe("playing");
        expect(first.room()?.settings.turns).toBe(mission.fights ? "classic" : "live");
        expect(first.room()?.players.map((player) => player.name)).toEqual(
          mission.fights ? ["You", "Moron 1"] : ["You", "Target"]
        );
      } finally {
        first.match.close();
        again.match.close();
      }
    }
  });

  it.each(["first-shot", "over-the-hill", "wind"])("%s can be won by following the feedback", async (id) => {
    const mission = missionOf(id);
    const { standing, powers } = await follow(mission, id === "over-the-hill" ? 65 : 50);
    expect({ outcome: standing.outcome, powers }).toMatchObject({ outcome: "won" });
    expect(standing.shots).toBeLessThanOrEqual(mission.shots!);
  });

  it("fails a mission when its shots are used up without a hit, and a retry starts it over the same", async () => {
    const mission = missionOf("first-shot");
    const away = Array.from({ length: mission.shots! + 2 }, () => ({ angle: 150, power: 300 }));
    const failed = await play(mission, away);
    expect(failed.standing).toMatchObject({ outcome: "failed", shots: mission.shots, feedback: /Out of shots/ });
    // No more shots are counted once it has failed
    expect(failed.standings).toHaveLength(mission.shots!);
    expect(failed.standings.at(-2)).toMatchObject({ outcome: "playing", feedback: expect.stringMatching(/wrong way/) });
    const retry = await play(mission, []);
    expect(retry.standing).toEqual({ outcome: "playing", shots: 0, feedback: null });
  });

  it("counts a hit with the last shot as done, though the explosion hurts the target after the flight is over", async () => {
    const mission = missionOf("first-shot");
    // The power that hits the target on the untouched field
    let hit: number | undefined;
    for (let power = 300; power <= 420 && hit === undefined; power += 5)
      if ((await play(mission, [{ angle: 50, power }])).standing.outcome === "won") hit = power;
    expect(hit).toBeDefined();
    const misses = Array.from({ length: mission.shots! - 1 }, () => ({ angle: 150, power: 300 }));
    const last = await play(mission, [...misses, { angle: 50, power: hit! }]);
    expect(last.standing).toMatchObject({ outcome: "won", shots: mission.shots });
  });

  it("counts a shot only when it flies: Fire while the tank reloads is not one", async () => {
    const game = await start(missionOf("first-shot"));
    try {
      game.match.api.send({ type: "aim", angle: 150, power: 300 });
      game.match.api.send({ type: "fire" });
      game.match.api.send({ type: "fire" });
      await vi.advanceTimersByTimeAsync(8000);
      expect(game.judge.standing()).toMatchObject({ outcome: "playing", shots: 1 });
    } finally {
      game.match.close();
    }
  });

  it("opens the shop of the shopping mission with its money, and a Roller from the slope hits the target in the pit", async () => {
    const game = await start(missionOf("shop"));
    try {
      expect(game.room()).toMatchObject({ phase: "shop", players: [{ money: 10000 }, {}] });
      game.match.api.send({ type: "buy", weapon: "roller" });
      game.match.api.send({ type: "ready" });
      await vi.advanceTimersByTimeAsync(0);
      expect(game.room()?.phase).toBe("playing");
      // Anywhere on a wide stretch of the slope will do
      game.match.api.send({ type: "weapon", weapon: "roller" });
      game.match.api.send({ type: "aim", angle: 45, power: 300 });
      game.match.api.send({ type: "fire" });
      await vi.advanceTimersByTimeAsync(15000);
      expect(game.judge.standing()).toMatchObject({ outcome: "won", shots: 1 });
    } finally {
      game.match.close();
    }
  });

  it("does not count a hit with another weapon where the mission wants a Roller", async () => {
    const judge = createJudge(missionOf("shop"));
    judge.observe({ type: "field", field: fieldOf([{ x: 150 }, { x: 920 }]) });
    judge.observe({ type: "shots", shots: [{ id: 1, owner: PLAYER, weapon: "baby-missile", x: 900, y: 500 }] });
    judge.observe({ type: "explode", x: 915, y: 500, radius: 20, weapon: "baby-missile" });
    judge.observe({ type: "shots", shots: [] });
    judge.observe({ type: "terrain", changes: [], tanks: fieldOf([{ x: 150 }, { x: 920, energy: 80 }]).tanks });
    await vi.advanceTimersByTimeAsync(1000);
    expect(judge.standing()).toMatchObject({ outcome: "playing", feedback: expect.stringMatching(/wants a Roller/) });
  });

  it("is done when the tank has driven to the mark, and fails when the fuel runs out before it", async () => {
    const mission = missionOf("fuel");
    /** Drives the tank some steps away from the mark first, then to it. */
    const drive = async (away: number) => {
      const game = await start(mission);
      try {
        expect(game.judge.standing().fuel).toBe(100);
        for (let step = 0; step < 200 && game.judge.standing().outcome === "playing"; step++) {
          game.match.api.send({ type: "move", direction: step < away ? -1 : 1 });
          await vi.advanceTimersByTimeAsync(60);
        }
        await vi.advanceTimersByTimeAsync(1000);
        return game.judge.standing();
      } finally {
        game.match.close();
      }
    };
    expect(await drive(0)).toMatchObject({ outcome: "won", fuel: expect.any(Number) });
    expect(await drive(30)).toMatchObject({ outcome: "failed", fuel: 0, feedback: /fuel ran out/ });
    expect(spotOf(mission, { width: 1280, height: 720 })!.x).toBe(Math.round(0.27 * 1280));
  });

  it("is done when a shield takes the shot of the target, and fails when the shot hits the tank", async () => {
    const mission = missionOf("shield");
    const wait = async (shield: boolean) => {
      const game = await start(mission);
      try {
        if (shield) game.match.api.send({ type: "use", item: "shield" });
        await vi.advanceTimersByTimeAsync(SHIELD_DELAY - 1000);
        expect(game.judge.standing().outcome).toBe("playing");
        expect(game.messages.some((message) => message.type === "shots" && message.shots.length > 0)).toBe(false);
        await vi.advanceTimersByTimeAsync(12000);
        return game.judge.standing();
      } finally {
        game.match.close();
      }
    };
    expect(await wait(true)).toMatchObject({ outcome: "won" });
    expect(await wait(false)).toMatchObject({ outcome: "failed", feedback: /hit your tank/ });
  });

  it("plays the battle in turns against a Moron that fires back, won or lost as the rules end the round", async () => {
    const battle = missionOf("battle");
    const game = await start(battle);
    try {
      await vi.advanceTimersByTimeAsync(60000);
      // Whoever had the first turn, the Moron has fired by now: the player has let its turns pass
      const fired = game.messages.some(
        (message) => message.type === "shots" && message.shots.some((shot) => shot.owner === TARGET)
      );
      expect(fired).toBe(true);
    } finally {
      game.match.close();
    }
    const won = createJudge(battle);
    won.observe({ type: "roundOver", round: 1, winner: PLAYER });
    expect(won.standing().outcome).toBe("won");
    const lost = createJudge(battle);
    lost.observe({ type: "roundOver", round: 1, winner: TARGET });
    expect(lost.standing()).toMatchObject({ outcome: "failed", feedback: /destroyed/ });
  });

  it("tells after a miss what to change, never the aim", () => {
    const shooter = { x: 200, y: 560 };
    const target = { x: 800, y: 560 };
    expect(missFeedback(shooter, target, { x: 500, y: 560 }, 0)).toMatch(/Too short. Give it more power/);
    expect(missFeedback(shooter, target, { x: 1000, y: 560 }, 0)).toBe("Too far. Use less power.");
    expect(missFeedback(shooter, target, { x: 770, y: 560 }, 0)).toBe("Close! Just a little more power.");
    expect(missFeedback(shooter, target, { x: 840, y: 560 }, 0)).toBe("Close! Just a little less power.");
    expect(missFeedback(shooter, target, { x: 500, y: 300 }, 0)).toMatch(/hit the hill/);
    expect(missFeedback(shooter, target, undefined, 0)).toMatch(/off the field/);
    expect(missFeedback(shooter, target, { x: 100, y: 560 }, 0)).toMatch(/wrong way/);
    expect(missFeedback(shooter, target, { x: 500, y: 560 }, -40)).toMatch(/wind holds it back/);
    expect(missFeedback(shooter, target, { x: 1000, y: 560 }, 40)).toMatch(/wind carries it on/);
    // The other way round: the target on the left
    expect(missFeedback(target, shooter, { x: 500, y: 560 }, 0)).toMatch(/Too short/);
  });

  it("tells the page when the standing changes, and nothing once it is disposed of", async () => {
    const told: Standing[] = [];
    const judge = createJudge(missionOf("battle"), (standing) => told.push(standing));
    judge.observe({ type: "field", field: fieldOf([{ x: 150 }, { x: 920 }]) });
    judge.observe({ type: "shots", shots: [{ id: 1, owner: PLAYER, weapon: "baby-missile", x: 300, y: 300 }] });
    await vi.advanceTimersByTimeAsync(0);
    expect(told).toEqual([{ outcome: "playing", shots: 1, feedback: null }]);
    judge.dispose();
    judge.observe({ type: "roundOver", round: 1, winner: PLAYER });
    await vi.advanceTimersByTimeAsync(1000);
    expect(told).toHaveLength(1);
  });

  it("remembers the missions done on the device, and forgets them for a new start", () => {
    forgetDone();
    const ids = MISSIONS.map((mission) => mission.id);
    expect(nextMission(ids, loadDone())).toBe("first-shot");
    markDone("first-shot");
    markDone("first-shot");
    expect(loadDone()).toEqual(["first-shot"]);
    expect(nextMission(ids, loadDone())).toBe("over-the-hill");
    for (const id of ids) markDone(id);
    expect(nextMission(ids, loadDone())).toBeUndefined();
    forgetDone();
    expect(loadDone()).toEqual([]);
  });
});
