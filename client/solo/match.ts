import Rooms, { RoomsOptions } from "../../server/rooms";
import { RoomSettings, RoomState, FieldState, ServerMessage } from "../../shared/protocol";
import { createRandom } from "../../shared/sim/random";
import { DEFAULT_WEAPON } from "../../shared/weapons";
import { Api } from "../hooks/useApiConnection";
import { AimRequest, Attempt, chooseAim, Difficulty } from "./aim";

const HUMAN = "human";
const BOT_DELAY = 650;
const FAST_BOT_DELAY = 180;

/** A private rules-engine instance for one browser tab. Its members never have network connections. */
export function createSoloMatch(settings: RoomSettings, difficulty: Difficulty, options?: RoomsOptions<string>) {
  const listeners = new Set<(message: ServerMessage) => void>();
  const bots = Array.from({ length: settings.maxPlayers - 1 }, (_, index) => `Computer ${index + 1}`);
  const members = [HUMAN, ...bots];
  const random = createRandom(options?.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]);
  const attempts = new Map<number, Attempt>();
  let active: { shooter: number; attempt: Attempt } | undefined;
  let state: RoomState | undefined;
  let field: FieldState | undefined;
  let identity: Extract<ServerMessage, { type: "joined" }> | undefined;
  let token = "";
  let closed = false;
  let initializing = true;
  let shopProcessed = false;
  const botWeapons = new Map<string, Record<string, number>>();
  let pending: { id: number; timer: ReturnType<typeof setTimeout>; worker?: Worker } | undefined;

  const rules = new Rooms<string>(
    (member, message) => {
      if (closed) return;
      if (member !== HUMAN) {
        if (message.type === "weapons") botWeapons.set(member, { ...message.counts });
        return;
      }
      if (message.type === "joined") identity = message;
      if (message.type === "token") token = message.token;
      if (message.type === "room") {
        if (message.state.round !== state?.round) {
          field = undefined;
          active = undefined;
          attempts.clear();
        }
        state = message.state;
        if (state.phase !== "shop") shopProcessed = false;
        queueMicrotask(advanceBots);
      }
      // Rooms owns and mutates the field. The UI gets a detached snapshot, and the worker gets its own copy.
      if (message.type === "field") field = message.field;
      if (active && message.type === "explode" && message.part === undefined) active.attempt.impactX = message.x;
      if (active && message.type === "shots") {
        const shot = message.shots.find(({ owner }) => owner === active?.shooter);
        if (shot) active.attempt.impactX = shot.x;
        else if (message.shots.length === 0) {
          attempts.set(active.shooter, active.attempt);
          active = undefined;
        }
      }

      if (!initializing) {
        const snapshot = structuredClone(message);
        queueMicrotask(() => {
          if (!closed) listeners.forEach((listener) => listener(snapshot));
        });
      }
    },
    () => {},
    options
  );

  const cancelBot = () => {
    if (pending) {
      clearTimeout(pending.timer);
      pending.worker?.terminate();
      pending = undefined;
    }
  };

  function advanceBots() {
    if (closed || !state) return;
    if (state.phase === "shop" && !shopProcessed) {
      shopProcessed = true;
      for (const bot of bots) {
        // Buy one bundle of conventional missiles per visit, if affordable.
        rules.handle(bot, { type: "buy", weapon: "missile" });
        rules.handle(bot, { type: "ready" });
      }
    }

    const turn = state.phase === "playing" && state.turn?.time ? state.turn.player : null;
    if (turn === pending?.id) return;
    cancelBot();
    if (turn === null || turn === 0 || !field) return;
    const id = turn;
    const now = field;
    const delay = now.tanks.some((tank) => tank.id === 0 && tank.energy > 0) ? BOT_DELAY : FAST_BOT_DELAY;
    const timer = setTimeout(() => {
      if (!field || closed || pending?.id !== id) return;
      const member = members[id];
      const weapon = (botWeapons.get(member)?.missile ?? 0) > 0 ? "missile" : DEFAULT_WEAPON;
      const request: AimRequest = {
        field,
        shooter: id,
        difficulty,
        weapon,
        attempt: attempts.get(id),
        seed: Math.floor(random() * 2 ** 32)
      };
      const fire = (aim: ReturnType<typeof chooseAim>) => {
        if (
          closed ||
          pending?.id !== id ||
          state?.phase !== "playing" ||
          state.turn?.player !== id ||
          !state.turn.time
        ) {
          return;
        }
        cancelBot();
        if (!aim) return;
        const { target, angle, power } = aim;
        active = {
          shooter: id,
          attempt: { target, angle, power, impactX: field?.tanks.find((t) => t.id === id)?.x ?? 0 }
        };
        rules.handle(member, { type: "weapon", weapon });
        rules.handle(member, { type: "aim", angle, power });
        rules.handle(member, { type: "fire" });
      };
      if (difficulty === "hard" && typeof Worker !== "undefined") {
        try {
          const worker = new Worker(new URL("./aim.worker.ts", import.meta.url), { type: "module" });
          pending.worker = worker;
          worker.onmessage = ({ data }: MessageEvent<ReturnType<typeof chooseAim>>) => fire(data);
          worker.onerror = () => fire(chooseAim({ ...request, difficulty: "normal" }));
          worker.postMessage(request);
          return;
        } catch {
          fire(chooseAim({ ...request, difficulty: "normal" }));
          return;
        }
      }
      fire(chooseAim({ ...request, difficulty: difficulty === "hard" ? "normal" : difficulty }));
    }, delay);
    pending = { id, timer };
  }

  rules.handle(HUMAN, { type: "create", mode: "online", name: "You", public: false, settings });
  for (const bot of bots) rules.handle(bot, { type: "join", token, name: bot });
  if (!identity) throw new Error("The local player could not be created");
  const { room, playerKey } = identity;
  initializing = false;

  const api: Api = {
    connected: true,
    mismatch: null,
    send: (message) => !closed && rules.handle(HUMAN, message),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
  return {
    api,
    room,
    playerKey,
    close() {
      closed = true;
      cancelBot();
      listeners.clear();
      rules.shutdown();
    }
  };
}
