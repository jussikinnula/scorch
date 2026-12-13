import React, { useEffect, useMemo, useState } from "react";

import { ExplosionScale, FieldState, PlayerInfo, Sky, TANK_TYPES } from "../../shared/protocol";
import { createField } from "../../shared/sim/field";
import { createRandom } from "../../shared/sim/random";
import { blastRadius, explosionTime, MIRV_SPREAD, SCALE_FACTORS } from "../../shared/sim/shots";
import { DEFAULT_LAND } from "../../shared/sim/terrain";
import { findWeapon } from "../../shared/weapons";
import Field, { Action, noAction } from "../components/Field";
import { FlashLook } from "../components/nukeFlash";
import { effects } from "../sound/sound";
import "./flashPreview.css";

/** The looks to choose from (issue 237), in the order of the issue, with what each is. */
const LOOKS: { id: FlashLook; letter: string; name: string; about: string }[] = [
  {
    id: "original",
    letter: "O",
    name: "The original",
    about:
      "No flash. Under the Black sky only, the sky turns red at the first nuke and stays red for the rest of the round, as the original's does (without its flicker)."
  },
  {
    id: "white",
    letter: "A",
    name: "White",
    about: "The whole field whitens for an instant and fades, under the tanks and the ball. Weaker for a Baby Nuke."
  },
  {
    id: "core",
    letter: "B",
    name: "Core",
    about: "A white-hot core at the hit that blooms out to twice the ball and fades as the ball starts to grow."
  },
  {
    id: "sky",
    letter: "C",
    name: "Sky",
    about:
      "The sky lights up from the top down, as with lightning, and the dirt and the tanks near the blast catch its light."
  },
  { id: "none", letter: "D", name: "None", about: "No flash, as now: to compare." }
];

const SHOTS = [
  { id: "baby-nuke", name: "Baby Nuke" },
  { id: "nuke", name: "Nuke" },
  { id: "deaths-head", name: "Death's Head" },
  { id: "chain", name: "Chain" }
] as const;
type ShotId = (typeof SHOTS)[number]["id"];

/** The skies: day, night, and the Black sky that the original turns red. */
const SKIES: { id: Sky; name: string }[] = [
  { id: "plain", name: "Day (Plain)" },
  { id: "shaded", name: "Shaded" },
  { id: "sunset", name: "Sunset" },
  { id: "stars", name: "Night (Stars)" },
  { id: "storm", name: "Storm" },
  { id: "black", name: "Black" }
];

const SCALES: { id: ExplosionScale; name: string }[] = [
  { id: "normal", name: "Normal" },
  { id: "medium", name: "Medium" },
  { id: "large", name: "Large" }
];

const VIEWS = [
  { id: "one", name: "One look" },
  { id: "looks", name: "All looks" },
  { id: "daynight", name: "Day and night" }
] as const;
type View = (typeof VIEWS)[number]["id"];

/** How often the shot is played again while Repeat is on, in milliseconds: far apart, as a flash must be. */
const REPEAT = 4500;

const PLAYERS: PlayerInfo[] = ["Ann", "Bo", "Cy", "Di"].map((name, id) => ({
  id,
  name,
  connected: true,
  wins: 0,
  money: 0,
  score: 0,
  interest: 0,
  tank: TANK_TYPES[id % TANK_TYPES.length],
  team: id
}));

/** A small field of four tanks, under a sky and at a Scale: the same land every time. */
function makeField(sky: Sky, scale: ExplosionScale): FieldState {
  const field = createField([0, 1, 2, 3], createRandom(237), 0, "none", {}, "small", DEFAULT_LAND, {
    sky,
    ground: "earth",
    seed: 237
  });
  return { ...field, scale };
}

/** The top of the dirt at a column. */
const groundAt = (field: FieldState, x: number) => field.terrain[Math.round(x)]?.[0] ?? field.height;

/** What goes off, and when after the start: as the field is told it by the server. */
function explosionsOf(shot: ShotId, field: FieldState, scale: ExplosionScale) {
  const size = SCALE_FACTORS[scale];
  const radius = (weapon: string) => Math.round(blastRadius(findWeapon(weapon)!) * size);
  const middle = field.width / 2;
  if (shot === "deaths-head") {
    // Nine warheads that come down side by side, a little apart in time
    return Array.from({ length: 9 }, (_, i) => {
      const x = middle + (i - 4) * MIRV_SPREAD * 0.6;
      return {
        x,
        y: groundAt(field, x),
        weapon: "deaths-head",
        radius: radius("deaths-head"),
        after: Math.abs(i - 4) * 40
      };
    });
  }
  if (shot === "chain") {
    // A Nuke, and the two tanks nearest to it blowing up as a Baby Nuke and a Nuke 1.25 seconds later, as a
    // destroyed tank does
    const near = [...field.tanks].sort((a, b) => Math.abs(a.x - middle) - Math.abs(b.x - middle)).slice(0, 2);
    return [
      { x: middle, y: groundAt(field, middle), weapon: "nuke", radius: radius("nuke"), after: 0 },
      ...near.map((tank, i) => ({
        x: tank.x,
        y: tank.y,
        weapon: i === 0 ? "baby-nuke" : "nuke",
        radius: radius(i === 0 ? "baby-nuke" : "nuke"),
        after: 1250 + i * 300
      }))
    ];
  }
  return [{ x: middle, y: groundAt(field, middle), weapon: shot, radius: radius(shot), after: 0 }];
}

/**
 * Plays a shot on the fields: their explosions come at their times, as the server tells them, heard once with the
 * game's own sounds.
 */
function play(panes: { field: FieldState; action: Action }[], shot: ShotId, scale: ExplosionScale, timers: number[]) {
  const start = performance.now();
  panes.forEach(({ field, action }, pane) => {
    for (const explosion of explosionsOf(shot, field, scale)) {
      const fire = () => {
        action.explosions.push({ ...explosion, at: performance.now() });
        if (pane > 0) return;
        if (explosion.weapon === "deaths-head") effects.explode(explosion.radius);
        else effects.nuke(explosion.radius, explosionTime(explosion.radius, explosion.weapon) / 1000);
      };
      timers.push(window.setTimeout(fire, Math.max(0, start + explosion.after - performance.now())));
    }
  });
}

/** The frames a second and the longest frame of the last second, read from requestAnimationFrame. */
function useFrameRate() {
  const [rate, setRate] = useState({ fps: 0, worst: 0 });
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let times: number[] = [];
    let shown = last;
    const tick = (now: number) => {
      times.push(now - last);
      last = now;
      if (now - shown > 1000) {
        setRate({ fps: Math.round((times.length * 1000) / (now - shown)), worst: Math.round(Math.max(...times)) });
        times = [];
        shown = now;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);
  return rate;
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange
}: {
  label: string;
  options: readonly { id: T; name: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="flash__choice" role="group" aria-label={label}>
      <span className="flash__label">{label}</span>
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          className={option.id === value ? "flash__button flash__button--on" : "flash__button"}
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
        >
          {option.name}
        </button>
      ))}
    </div>
  );
}

/**
 * A trial of the flash of a nuke (issue 237): a Baby Nuke, a Nuke, a Death's Head or a chain on a small field, drawn
 * by the game's own field, with each look of the flash. Not linked from anywhere.
 */
export default function FlashPreview() {
  const [look, setLook] = useState<FlashLook>("white");
  const [shot, setShot] = useState<ShotId>("nuke");
  const [sky, setSky] = useState<Sky>("plain");
  const [scale, setScale] = useState<ExplosionScale>("normal");
  const [view, setView] = useState<View>("looks");
  const [soft, setSoft] = useState(false);
  const [repeat, setRepeat] = useState(true);
  const [round, setRound] = useState(0);
  const rate = useFrameRate();

  // The fields that are shown: their look and sky
  const panes = useMemo(() => {
    if (view === "looks") return LOOKS.map((each) => ({ look: each.id, sky, title: `${each.letter} · ${each.name}` }));
    if (view === "daynight") {
      const chosen = LOOKS.find((each) => each.id === look)!;
      return (["plain", "stars"] as const).map((pane) => ({
        look,
        sky: pane,
        title: `${chosen.letter} · ${pane === "plain" ? "Day" : "Night"}`
      }));
    }
    const chosen = LOOKS.find((each) => each.id === look)!;
    return [{ look, sky, title: `${chosen.letter} · ${chosen.name}` }];
  }, [view, look, sky]);

  const fields = useMemo(
    () => Object.fromEntries(SKIES.map((each) => [each.id, makeField(each.id, scale)])) as Record<Sky, FieldState>,
    [scale]
  );
  // A new action for every pane at each play, so that the fields start again from nothing
  const [actions, setActions] = useState<Action[]>([]);

  useEffect(() => {
    const timers: number[] = [];
    const fire = () => {
      const fresh = panes.map(() => noAction());
      setActions(fresh);
      play(
        panes.map((pane, i) => ({ field: fields[pane.sky], action: fresh[i] })),
        shot,
        scale,
        timers
      );
    };
    timers.push(window.setTimeout(fire, 400));
    const again = repeat ? window.setInterval(fire, REPEAT) : undefined;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      window.clearInterval(again);
    };
  }, [panes, fields, shot, scale, repeat, round]);

  return (
    <section className="flash">
      <h2>The flash of a nuke</h2>
      <p className="flash__note">
        Issue 237: a flash of light as a Baby Nuke or a Nuke goes off, with the bang of the charge, before the plasma
        grows with its growl. The original does not flash for a nuke under any sky or Scale; only its Black sky turns
        red, for good, at the first one (docs/ORIGINAL.md, &quot;The flash of a nuke&quot;). Each flash here is one
        pulse of about half a second, and several nukes at once give one flash: none comes again for 3 seconds.
      </p>
      <div className="flash__controls">
        <Choice label="View" options={VIEWS} value={view} onChange={setView} />
        <Choice
          label="Look"
          options={LOOKS.map((each) => ({ id: each.id, name: `${each.letter} ${each.name}` }))}
          value={look}
          onChange={setLook}
        />
        <Choice label="Shot" options={SHOTS} value={shot} onChange={setShot} />
        <Choice label="Sky" options={SKIES} value={sky} onChange={setSky} />
        <Choice label="Scale" options={SCALES} value={scale} onChange={setScale} />
        <div className="flash__choice">
          <label className="flash__check">
            <input type="checkbox" checked={soft} onChange={(event) => setSoft(event.target.checked)} /> Reduced motion
          </label>
          <label className="flash__check">
            <input type="checkbox" checked={repeat} onChange={(event) => setRepeat(event.target.checked)} /> Repeat
          </label>
          <button type="button" className="flash__button flash__fire" onClick={() => setRound((n) => n + 1)}>
            Fire
          </button>
          <span className="flash__rate" role="status">
            {rate.fps} frames a second, longest frame {rate.worst} ms
          </span>
        </div>
      </div>
      <ul className="flash__about">
        {LOOKS.map((each) => (
          <li key={each.id}>
            <strong>
              {each.letter} · {each.name}:
            </strong>{" "}
            {each.about}
          </li>
        ))}
      </ul>
      <div className={`flash__panes flash__panes--${panes.length}`}>
        {panes.map((pane, i) => (
          <figure key={`${pane.look}-${pane.sky}`} className="flash__pane">
            <figcaption>{pane.title}</figcaption>
            <Field
              field={fields[pane.sky]}
              players={PLAYERS}
              action={actions[i]}
              boxed
              flash={{ look: pane.look, soft }}
            />
          </figure>
        ))}
      </div>
    </section>
  );
}
