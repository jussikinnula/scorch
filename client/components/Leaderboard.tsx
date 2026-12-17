import React, { useContext, useEffect, useLayoutEffect, useRef } from "react";

import { PlayerInfo, ScoringMode, TankType } from "../../shared/protocol";
import { teamsInPlay } from "../../shared/teams";
import { playerColor } from "../colors";
import { LeaderboardTrial, Trial } from "../leaderboardTrial";
import { formatMoney } from "../money";
import { TANK_WIDTHS } from "../../shared/sim/field";
import { drawBarrels, drawTankBody } from "../tankPaint";
import { useTheme } from "../theme";
import { HaloKind, haloPictures } from "./halo";
import { ranked, rankOf, winningTeam } from "./Standings";
import TeamMark, { FineEmblem } from "./TeamMark";

const LOOKS = ["now", "lines", "plates", "board", "colours"] as const;
const HALOS: (HaloKind | null)[] = [null, "rays", "ring", "corona", "gold"];
const MOTIONS = [null, "glide", "steps", "turn"] as const;

/** When each part of the change starts and how long it is, in milliseconds from when the plate begins to appear. */
const TIMES = { read: 550, count: 800, move: 1200, moving: 750, light: 350 };

/** With Turn over: how much later the last row starts than the first, in milliseconds. */
const TURNS = 250;

const clamp = (share: number) => Math.min(1, Math.max(0, share));

/** How long the plate of a result waits before it appears, in milliseconds (index.css). */
export const APPEARS = [1500, 800];

/** The picture of a tank in a row, in pixels of the field: as wide as the widest, with its barrel low. */
const PICTURE = { width: 40, height: 22, angle: 28 };

/** The tank of a player as a small picture, with its middle in the middle of the picture. */
function TankPicture({ type, color, scale = 2 }: { type: TankType; color: string; scale?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sharp = scale * Math.ceil(window.devicePixelRatio || 1);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, PICTURE.width * sharp, PICTURE.height * sharp);
    context.save();
    context.scale(sharp, sharp);
    // The barrel is over the right half: the body is a little to the left, so that the whole is in the middle
    const x = Math.min(PICTURE.width / 2 - 2, TANK_WIDTHS[type] / 2 + 3);
    const y = PICTURE.height - 1;
    drawBarrels(context, type, x, y, PICTURE.angle, color);
    drawTankBody(context, type, x, y, color, PICTURE.angle);
    context.restore();
  }, [type, color, sharp]);
  return <canvas ref={canvas} width={PICTURE.width * sharp} height={PICTURE.height * sharp} aria-hidden="true" />;
}

/** The light behind the one who leads. */
export function Halo({ kind, still, className = "" }: { kind: HaloKind; still: boolean; className?: string }) {
  const { theme } = useTheme();
  // The lit board is dark by day too, so it has the light of the night: the styles choose between the two
  return (
    <span className={`halo halo--${kind}${still ? " halo--still" : ""} ${className}`} aria-hidden="true">
      {(["day", "night"] as const).map((look) => (
        <span key={look} className={`halo__${look}${theme === look ? " halo__own" : ""}`}>
          {haloPictures(kind, look === "night").map((url, index) => (
            <span key={index} className="halo__light" style={{ backgroundImage: `url(${url})` }} />
          ))}
          {kind === "gold" && (
            <span className="halo__metal" style={{ maskImage: `url(${haloPictures(kind, look === "night")[0]})` }}>
              <span className="halo__gleam" />
            </span>
          )}
        </span>
      ))}
    </span>
  );
}

/**
 * Those who lead: everyone who is as good as the first, and nobody before someone has won a round (with Greedy scoring,
 * before someone is worth more than another). In a game of teams against each other, the team that leads.
 */
export function leadersOf(players: PlayerInfo[], scoring: ScoringMode, teams: boolean): Set<number> {
  if (teams) {
    const team = winningTeam(players);
    return new Set(team === null ? [] : players.filter((player) => player.team === team).map(({ id }) => id));
  }
  const values = players.map((player) => rankOf(player, scoring));
  const best = Math.max(...values);
  const led = scoring === "greedy" ? best > Math.min(...values) : best > 0;
  return new Set(led ? players.filter((player) => rankOf(player, scoring) === best).map(({ id }) => id) : []);
}

/** A change of money: with its sign, in the form of the sums. */
const formatGain = (gain: number) => `${gain > 0 ? "+" : ""}${formatMoney(gain)}`;

/** About how many digits wide a sum is: a comma is narrower than a digit. */
const widthOf = (text: string) => text.replace(/,/g, "").length + (text.match(/,/g)?.length ?? 0) * 0.45;

/** The orders the list goes through: from the old to the new at once, or one player at a time. */
export function stepsOf(from: number[], to: number[], oneByOne: boolean): number[][] {
  if (!oneByOne) return [from, to];
  const steps = [from];
  let now = [...from];
  to.forEach((id, index) => {
    if (now[index] === id) return;
    now = now.filter((other) => other !== id);
    now.splice(index, 0, id);
    steps.push(now);
  });
  return steps;
}

interface Props {
  players: PlayerInfo[];
  scoring: ScoringMode;
  self?: number;
  money?: boolean;
  teams?: boolean;
  trial: Trial;
}

/** The standings as the trial of issue 317 has them: see Standings for those of the game. */
export default function Leaderboard({ players, scoring, self, money = false, teams = false, trial }: Props) {
  const { choice, first } = trial;
  const list = useRef<HTMLOListElement>(null);
  const look = LOOKS[choice.look];
  const halo = HALOS[choice.halo];
  const motion = MOTIONS[choice.motion];
  const still = choice.still === 1 || !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // The list of the shop and of the end of a game has nothing before it: it only has the look
  const before = money || choice.where > 2 ? null : trial.before;
  const moves = before !== null && !still && motion !== null;

  const order = ranked(players, scoring);
  const earlier = before ? ranked(before, scoring).map(({ id }) => id) : order.map(({ id }) => id);
  // In a Vicious game and without teams a player leads; otherwise a team
  const versus = teams && teamsInPlay("standard", players) === "standard";
  const leads = leadersOf(players, scoring, versus);
  const led = before ? leadersOf(before, scoring, versus) : leads;
  const was = new Map((before ?? []).map((player) => [player.id, player]));
  const sum = (player: PlayerInfo) => (money ? player.money : player.score);
  const slow = choice.speed === 1 ? 4 : 1;

  useLayoutEffect(() => {
    const element = list.current;
    if (!element || !moves || typeof element.animate !== "function") return;
    const start = APPEARS[choice.pause];
    // The rows turn over one after another, from the first down
    const turnsAt = (index: number) => (index / order.length) * TURNS;
    const rows = new Map(
      [...element.children].map((row) => [Number((row as HTMLElement).dataset.player), row as HTMLElement])
    );
    const running: Animation[] = [];
    const play = (of: Element | null, frames: Keyframe[], at: number, duration: number, easing = "ease-out") => {
      if (of)
        running.push(
          of.animate(frames, { delay: (start + at) * slow, duration: duration * slow, easing, fill: "backwards" })
        );
    };
    // Where the rows are in an order, from where they are laid out: their heights differ when a name takes two lines
    const ids = order.map(({ id }) => id);
    const gap =
      ids.length > 1 ? rows.get(ids[1])!.offsetTop - rows.get(ids[0])!.offsetTop - rows.get(ids[0])!.offsetHeight : 0;
    const top = rows.get(ids[0])!.offsetTop;
    const places = (of: number[]) => {
      let y = top;
      return new Map(
        of.map((id) => {
          const row = rows.get(id)!;
          const at = y - row.offsetTop;
          y += row.offsetHeight + gap;
          return [id, at];
        })
      );
    };
    const orders = stepsOf(earlier, ids, motion === "steps");
    const steps = orders.map(places);
    for (const [id, row] of rows) {
      const ways = steps.map((step) => step.get(id)!);
      if (ways.every((way) => way === 0)) continue;
      const rises = ways[0] > 0;
      row.style.zIndex = rises ? "2" : "";
      if (motion === "turn") {
        const turn = (y: number, angle: number) => `translateY(${y}px) perspective(30em) rotateX(${angle}deg)`;
        play(
          row,
          [
            { transform: turn(ways[0], 0), easing: "ease-in" },
            { transform: turn(ways[0], -90), offset: 0.5 },
            { transform: turn(0, 90), offset: 0.5, easing: "ease-out" },
            { transform: turn(0, 0) }
          ],
          TIMES.move + turnsAt(ids.indexOf(id)),
          TIMES.moving - TURNS,
          "linear"
        );
      } else {
        play(
          row,
          ways.map((way) => ({ transform: `translateY(${way}px)`, easing: "cubic-bezier(0.6, 0, 0.2, 1)" })),
          TIMES.move,
          TIMES.moving,
          "linear"
        );
        // Lifted while it passes the others, so that its text is not mixed with theirs
        play(
          row.querySelector(".board__lift"),
          [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }],
          TIMES.move - 80,
          TIMES.moving + 160
        );
      }
    }
    const arrived = TIMES.move + TIMES.moving;
    for (const [id, row] of rows) {
      for (const light of row.querySelectorAll(".board__halo, .board__lead")) {
        if (led.has(id) && !leads.has(id)) play(light, [{ opacity: 1 }, { opacity: 0 }], TIMES.move - 150, 300);
        if (!led.has(id) && leads.has(id))
          play(
            light,
            [
              { opacity: 0, transform: light.matches(".board__halo") ? "scale(0.4)" : "none" },
              { opacity: 1, transform: "none" }
            ],
            arrived - 150,
            TIMES.light
          );
      }
      play(row.querySelector(".board__gain"), [{ opacity: 0 }, { opacity: 1 }], TIMES.read - 150, 200);
      play(row.querySelector(".board__move"), [{ opacity: 0 }, { opacity: 1 }], arrived - 100, 250);
    }
    // The numbers count up in a copy that is only seen: what is read out is the new number from the start
    const counted = [...element.querySelectorAll<HTMLElement>("[data-from]")].map((number) => ({
      number,
      from: Number(number.dataset.from),
      to: Number(number.dataset.to),
      money: number.dataset.money === "true"
    }));
    // The place is that of where the row is: it changes as the row passes the others
    const numbered = [...element.querySelectorAll<HTMLElement>("[data-place]")].map((number) => {
      const id = Number(number.closest<HTMLElement>("[data-player]")!.dataset.player);
      return { number, id, from: earlier.indexOf(id) + 1, to: Number(number.dataset.place) };
    });
    const began = performance.now();
    let frame = 0;
    const count = () => {
      const t = ((performance.now() - began) / slow - start - TIMES.read) / TIMES.count;
      const share = t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3);
      for (const { number, from, to, money } of counted) {
        // The sums run in tens, as the points do, and a round won is added in the middle of the count
        const value = money
          ? share === 1
            ? to
            : Math.round((from + (to - from) * share) / 10) * 10
          : t > 0.5
            ? to
            : from;
        number.textContent = money ? formatMoney(value) : String(value);
      }
      const since = (performance.now() - began) / slow - start - TIMES.move;
      const way = since / TIMES.moving;
      const passed = way <= 0 ? 0 : way >= 1 ? 1 : way * way * (3 - 2 * way);
      for (const { number, id, from, to } of numbered) {
        let place = Math.round(from + (to - from) * passed);
        // One by one the row is where the latest step has it, and a row that turns over has its new place on the back
        if (motion === "steps") place = orders[Math.round(clamp(way) * (orders.length - 1))].indexOf(id) + 1;
        if (motion === "turn") place = since > turnsAt(to - 1) + (TIMES.moving - TURNS) / 2 ? to : from;
        number.textContent = String(place);
      }
      if (t < 1 || way < 1) frame = requestAnimationFrame(count);
    };
    count();
    return () => {
      cancelAnimationFrame(frame);
      running.forEach((animation) => animation.cancel());
    };
  }, [moves, motion, choice.pause, slow, players, before]);

  const sums = [...players, ...(before ?? [])].map((player) => widthOf(formatMoney(sum(player))));
  const gains = players.map((player) => sum(player) - (was.has(player.id) ? sum(was.get(player.id)!) : sum(player)));
  const label = money ? "Money" : scoring === "greedy" ? "Net worth" : "Score";
  const tellsMove = before !== null && !first && (choice.tells & 1) > 0;
  const tellsGain = before !== null && (choice.tells & 2) > 0;

  /** A number of a row: the one of now, and over it the one that counts up to it. */
  const number = (value: number, from: number | undefined, isMoney: boolean) =>
    moves && from !== undefined && from !== value ? (
      <>
        <span className="visually-hidden">{isMoney ? formatMoney(value) : value}</span>
        <span aria-hidden="true" data-from={from} data-to={value} data-money={isMoney} />
      </>
    ) : isMoney ? (
      formatMoney(value)
    ) : (
      value
    );

  return (
    <ol
      ref={list}
      className={`standings board board--${look}${choice.around === 1 && halo ? " board--row-halo" : ""}${
        choice.where > 3 && choice.winner === 1 ? " board--first-large" : ""
      }${tellsGain ? " board--gains" : ""}`}
      style={
        {
          "--players": players.length,
          "--sum": `${Math.max(...sums)}ch`,
          "--gain": `${Math.max(...gains.map((gain) => widthOf(formatGain(gain))))}ch`,
          "--won": `${Math.max(...players.map(({ wins }) => String(wins).length))}ch`
        } as React.CSSProperties
      }
    >
      {order.map((player, index) => {
        const old = was.get(player.id);
        const gain = old ? sum(player) - sum(old) : 0;
        const moved = earlier.indexOf(player.id) - index;
        const lead = leads.has(player.id) || (moves && led.has(player.id));
        const light = { opacity: leads.has(player.id) ? undefined : 0 };
        return (
          <li
            key={player.id}
            data-player={player.id}
            className={`board__row${leads.has(player.id) ? " board__row--leads" : ""}`}
            style={{ "--player": playerColor(player.id) } as React.CSSProperties}
          >
            <span className="board__plate" aria-hidden="true" />
            <span className="board__lift" aria-hidden="true" />
            {lead && <span className="board__lead" style={light} aria-hidden="true" />}
            {halo && lead && choice.around === 1 && (
              <span className="board__halo board__halo--row" style={light} aria-hidden="true">
                {/* A ring as wide as a row would cross it as a stripe: there it is only the rays */}
                <Halo kind={halo === "corona" ? "rays" : halo} still={still} />
              </span>
            )}
            {look !== "now" && (
              <span className="board__place" data-place={index + 1} aria-hidden="true">
                {index + 1}
              </span>
            )}
            <span className={`board__mark${choice.mark === 1 ? " board__mark--tank" : ""}`} aria-hidden="true">
              {halo && lead && choice.around === 0 && (
                <span className="board__halo" style={light}>
                  <Halo kind={halo} still={still} />
                </span>
              )}
              {choice.mark === 1 ? (
                <TankPicture type={player.tank} color={playerColor(player.id)} />
              ) : (
                <span className="players__color" style={{ background: playerColor(player.id) }} />
              )}
            </span>
            <span className="standings__name">
              {player.name}
              {/* In single player the name of the player is "You" already */}
              {player.id === self && player.name !== "You" && " (you)"}
              {teams && <TeamMark team={player.team} />}
            </span>
            {tellsMove && (
              <span className={`board__move${moved < 0 ? " board__move--down" : ""}`}>
                {moved !== 0 && (
                  <>
                    <svg viewBox="0 0 10 9" aria-hidden="true">
                      <path d={moved > 0 ? "M5 0 10 9H0Z" : "M5 9 0 0H10Z"} fill="currentColor" />
                    </svg>
                    <span aria-hidden="true">{Math.abs(moved)}</span>
                    <span className="visually-hidden">{`${moved > 0 ? "up" : "down"} ${Math.abs(moved)}`}</span>
                  </>
                )}
              </span>
            )}
            {tellsGain && (
              <span className={`board__gain${gain < 0 ? " board__gain--loss" : ""}`}>
                {gain !== 0 && formatGain(gain)}
              </span>
            )}
            <span className="standings__money" aria-label={`${label} of ${player.name}`}>
              {number(sum(player), old && sum(old), true)}
            </span>
            <span className="standings__wins" aria-label={`Rounds won by ${player.name}`}>
              {number(player.wins, old?.wins, false)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** The winner of the game in a picture: its tank, or the emblem of the team, in the halo. Only in the trial. */
export function WinnerPortrait({ tank, id, team }: { tank?: TankType; id?: number; team?: number | null }) {
  const trial = useContext(LeaderboardTrial);
  if (!trial || trial.choice.winner !== 2) return null;
  // A draw has no winner, and so no picture
  if (!tank && (team === undefined || team === null)) return null;
  const halo = HALOS[trial.choice.halo];
  return (
    <div className="portrait" aria-hidden="true">
      {halo && <Halo kind={halo} still={trial.choice.still === 1} />}
      {team !== undefined && team !== null ? (
        <FineEmblem team={team} className="portrait__emblem" />
      ) : (
        tank && <TankPicture type={tank} color={playerColor(id ?? 0)} scale={6} />
      )}
    </div>
  );
}
