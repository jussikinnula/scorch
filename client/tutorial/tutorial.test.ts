import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RoomState, ServerMessage } from "../../shared/protocol";
import { createJudge, missFeedback, Standing } from "./judge";
import { createMissionMatch } from "./match";
import { Mission, MISSIONS, PLAYER, TARGET } from "./missions";
import { forgetDone, loadDone, markDone, nextMission } from "./progress";

/** Plays a mission with the given shots, each fired when the one before is over, as the page shows it. */
async function play(mission: Mission, aims: readonly { angle: number; power: number }[]) {
  const match = createMissionMatch(mission);
  const judge = createJudge(mission);
  const messages: ServerMessage[] = [];
  const standings: Standing[] = [];
  let room: RoomState | undefined;
  try {
    match.api.subscribe((message) => {
      messages.push(message);
      if (message.type === "room") room = message.state;
      judge.observe(message);
    });
    match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
    await vi.advanceTimersByTimeAsync(0);
    for (const aim of aims) {
      if (judge.standing().outcome !== "playing") break;
      match.api.send({ type: "aim", ...aim });
      match.api.send({ type: "fire" });
      // The flight, the explosion and the reload of a Baby Missile
      await vi.advanceTimersByTimeAsync(8000);
      standings.push(judge.standing());
    }
    return { standings, standing: judge.standing(), messages, room };
  } finally {
    match.close();
  }
}

/** A player who does what the feedback says: halves the change of power after each miss that changes the way. */
async function follow(mission: Mission, angle: number) {
  let power = 500;
  let step = 200;
  let last = 0;
  const powers: number[] = [];
  let standing: Standing = { outcome: "playing", shots: 0, feedback: null };
  for (let shot = 0; shot < mission.shots && standing.outcome === "playing"; shot++) {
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

describe("tutorial", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("sets up each mission the same every time, as its scene has it", async () => {
    for (const mission of MISSIONS) {
      const first = await play(mission, []);
      const again = await play(mission, []);
      const field = (messages: ServerMessage[]) =>
        messages.find((message): message is Extract<ServerMessage, { type: "field" }> => message.type === "field")
          ?.field;
      expect(field(again.messages)).toEqual(field(first.messages));
      const tanks = field(first.messages)!.tanks;
      expect(tanks.find((tank) => tank.id === PLAYER)!.x).toBe(Math.round(mission.scene.player * 1280));
      expect(tanks.find((tank) => tank.id === TARGET)!.x).toBe(Math.round(mission.scene.target * 1280));
      expect(field(first.messages)!.wind).toBe(mission.scene.wind);
      expect(first.room?.settings.turns).toBe("live");
      expect(first.room?.players.map((player) => player.name)).toEqual(["You", "Target"]);
    }
  });

  it.each(MISSIONS.map((mission) => [mission.id, mission] as const))(
    "%s can be won by following the feedback",
    async (_, mission) => {
      const { standing, powers } = await follow(mission, mission.id === "over-the-hill" ? 65 : 50);
      expect({ outcome: standing.outcome, powers }).toMatchObject({ outcome: "won" });
      expect(standing.shots).toBeLessThanOrEqual(mission.shots);
    }
  );

  it("fails a mission when its shots are used up without a hit, and a retry starts it over the same", async () => {
    const [mission] = MISSIONS;
    const away = Array.from({ length: mission.shots + 2 }, () => ({ angle: 150, power: 300 }));
    const failed = await play(mission, away);
    expect(failed.standing).toMatchObject({ outcome: "failed", shots: mission.shots });
    // No more shots are counted once it has failed
    expect(failed.standings).toHaveLength(mission.shots);
    expect(failed.standings.at(-2)).toMatchObject({ outcome: "playing", feedback: expect.stringMatching(/wrong way/) });
    const retry = await play(mission, []);
    expect(retry.standing).toEqual({ outcome: "playing", shots: 0, feedback: null });
  });

  it("counts a shot only when it flies: Fire while the tank reloads is not one", async () => {
    const [mission] = MISSIONS;
    const match = createMissionMatch(mission);
    const judge = createJudge(mission);
    try {
      match.api.subscribe((message) => judge.observe(message));
      match.api.send({ type: "resume", room: match.room, playerKey: match.playerKey });
      await vi.advanceTimersByTimeAsync(0);
      match.api.send({ type: "aim", angle: 150, power: 300 });
      match.api.send({ type: "fire" });
      match.api.send({ type: "fire" });
      await vi.advanceTimersByTimeAsync(8000);
      expect(judge.standing()).toMatchObject({ outcome: "playing", shots: 1 });
    } finally {
      match.close();
    }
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
