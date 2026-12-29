import React from "react";

/**
 * Small pictures for the buttons of a round, drawn in the colour of the text: they take less room
 * than words, so that the field has more. Each button that shows one has its name in words for
 * those who cannot see it.
 */
const Icon = ({ children }: { children: React.ReactNode }) => (
  <svg className="icon" viewBox="0 0 16 16" width="1em" height="1em" aria-hidden="true" focusable="false">
    {children}
  </svg>
);

/** An X: closes what is open over the page. */
export const CloseIcon = () => (
  <Icon>
    <path d="M3.8 2.2 8 6.4l4.2-4.2 1.6 1.6L9.6 8l4.2 4.2-1.6 1.6L8 9.6l-4.2 4.2-1.6-1.6L6.4 8 2.2 3.8z" />
  </Icon>
);

/** Three bars, one under another: a menu. */
export const MenuIcon = () => (
  <Icon>
    <path d="M2 3h12v2H2zM2 7h12v2H2zM2 11h12v2H2z" fill="currentColor" />
  </Icon>
);

/** Two sliders for device settings. */
export const SettingsIcon = () => (
  <Icon>
    <path d="M1 5h14M1 11h14" stroke="currentColor" strokeWidth="1.5" />
    <path d="M4 2h3v6H4zm5 6h3v6H9z" fill="currentColor" />
  </Icon>
);

/** An eraser on its edge, over the line it wipes: Clear the traces. */
export const ClearIcon = () => (
  <Icon>
    <path d="M9.5 1.5l5 5-6.5 6.5H5L2 10z" fill="currentColor" />
    <path d="M1 14.5h14" stroke="currentColor" strokeWidth="1.3" />
  </Icon>
);

/** A white flag on its pole: retreating from the round. */
export const RetreatIcon = () => (
  <Icon>
    <path d="M2.5 1h1.5v14H2.5z" fill="currentColor" />
    <path d="M4.5 2.5h9l-2 3 2 3h-9" stroke="currentColor" strokeWidth="1.3" fill="none" />
  </Icon>
);

/** A skull: every tank that is left is destroyed. */
export const MassKillIcon = () => (
  <Icon>
    <path
      d="M8 1a6 6 0 0 0-6 6c0 2 .9 3.2 2 3.8V14h8v-3.2c1.1-.6 2-1.8 2-3.8a6 6 0 0 0-6-6zM4.5 6h2.5v2.5H4.5zM9 6h2.5v2.5H9zM7 12h.8v2H7zM8.2 12h.8v2h-.8z"
      fill="currentColor"
      fillRule="evenodd"
    />
  </Icon>
);

/** Two arrows that pass each other: who plays a tank is swapped. */
export const ReassignIcon = () => (
  <Icon>
    <path d="M2 4.5h8.5V2l3.5 3.5-3.5 3.5V6.5H2z" fill="currentColor" />
    <path d="M14 11.5H5.5V14L2 10.5 5.5 7v2.5H14z" fill="currentColor" />
  </Icon>
);

/** A speech bubble, struck through: muting a player. */
export const MuteIcon = () => (
  <Icon>
    <path d="M2 2.5h12v8H7l-3 3v-3H2z" stroke="currentColor" strokeWidth="1.3" fill="none" strokeLinejoin="round" />
    <path d="M1.5 14.5l13-13" stroke="currentColor" strokeWidth="1.5" />
  </Icon>
);

/** Two upright bars: the game is paused. */
export const PauseIcon = () => (
  <Icon>
    <path d="M3.5 2h3v12h-3zM9.5 2h3v12h-3z" fill="currentColor" />
  </Icon>
);

/** A triangle to the right: the paused game goes on. */
export const ContinueIcon = () => (
  <Icon>
    <path d="M4 1.5l10 6.5-10 6.5z" fill="currentColor" />
  </Icon>
);

/** A door with an arrow out of it. */
export const LeaveIcon = () => (
  <Icon>
    <path d="M2 2h7v3H8V3H3v10h5v-2h1v3H2z" fill="currentColor" />
    <path d="M7 7.5h5V5l3 3-3 3V8.5H7z" fill="currentColor" />
  </Icon>
);

/** A note of music, struck through when the music is off. */
export const MusicIcon = ({ off }: { off: boolean }) => (
  <Icon>
    <path d="M6 2l8-1.5v10a2.5 2 0 1 1-1.5-1.8V4L7.5 5v7.5a2.5 2 0 1 1-1.5-1.8z" fill="currentColor" />
    {off && <path d="M1 1l14 14" stroke="currentColor" strokeWidth="1.6" />}
  </Icon>
);

/** A loudspeaker with its waves, or with a cross when the sound effects are off. */
export const EffectsIcon = ({ off }: { off: boolean }) => (
  <Icon>
    <path d="M1 5.5h3L8 2v12l-4-3.5H1z" fill="currentColor" />
    {off ? (
      <path d="M10 5.5l5 5M15 5.5l-5 5" stroke="currentColor" strokeWidth="1.6" />
    ) : (
      <path d="M10 5a4 4 0 0 1 0 6M12 3a7 7 0 0 1 0 10" stroke="currentColor" strokeWidth="1.4" fill="none" />
    )}
  </Icon>
);

/** A ring with a knob in it: the thumb stick of a phone held sideways, struck through when it is off. */
export const StickIcon = ({ off }: { off: boolean }) => (
  <Icon>
    <circle cx="8" cy="8" r="6.3" stroke="currentColor" strokeWidth="1.4" fill="none" />
    <circle cx="8" cy="8" r="3" fill="currentColor" />
    {off && <path d="M2 14L14 2" stroke="currentColor" strokeWidth="1.6" />}
  </Icon>
);

/** The path of a shot with a wave of sound under it, struck through when the flight sounds are off. */
export const FlightToneIcon = ({ off }: { off: boolean }) => (
  <Icon>
    <path d="M1.5 9Q8 -3 14.5 9" stroke="currentColor" strokeWidth="1.6" fill="none" />
    <path d="M1.5 13q1.6-3 3.2 0t3.3 0 3.2 0 3.3 0" stroke="currentColor" strokeWidth="1.3" fill="none" />
    {off && <path d="M1 1l14 14" stroke="currentColor" strokeWidth="1.6" />}
  </Icon>
);

/** Four corners: the whole screen, or turned inwards to leave it. */
export const FullScreenIcon = ({ full }: { full: boolean }) => (
  <Icon>
    <path
      d={full ? "M5 1v4H1M11 1v4h4M5 15v-4H1M11 15v-4h4" : "M1 5V1h4M15 5V1h-4M1 11v4h4M15 11v4h-4"}
      stroke="currentColor"
      strokeWidth="1.8"
      fill="none"
    />
  </Icon>
);

/** The field extends between both sides of a wide display. */
export const WidescreenIcon = () => (
  <Icon>
    <path
      d="M1 3.5h14v9H1zM4 8h8M6 6 4 8l2 2m4-4 2 2-2 2"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Icon>
);

/** A sun for the day look, a moon for the night look, and half of each for the look that follows the device. */
export const ThemeIcon = ({ choice }: { choice: "auto" | "day" | "night" }) => (
  <Icon>
    {choice === "day" && (
      <>
        <circle cx="8" cy="8" r="3.2" fill="currentColor" />
        <path
          d="M8 .8v2.4M8 12.8v2.4M.8 8h2.4M12.8 8h2.4M2.9 2.9l1.7 1.7M11.4 11.4l1.7 1.7M2.9 13.1l1.7-1.7M11.4 4.6l1.7-1.7"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      </>
    )}
    {choice === "night" && <path d="M10.5 1.5A6.7 6.7 0 1 0 14.5 11 5.4 5.4 0 0 1 10.5 1.5z" fill="currentColor" />}
    {choice === "auto" && (
      <>
        <circle cx="8" cy="8" r="6.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path d="M8 1.8a6.2 6.2 0 0 1 0 12.4z" fill="currentColor" />
      </>
    )}
  </Icon>
);

/** Bars of a meter, as many filled as the quality of the graphics is high: one, two or three. */
export const QualityIcon = ({ level }: { level: "performance" | "balanced" | "ultra" }) => {
  const filled = level === "performance" ? 1 : level === "balanced" ? 2 : 3;
  return (
    <Icon>
      {[0, 1, 2].map((bar) => (
        <rect
          key={bar}
          x={1.5 + bar * 5}
          y={10 - bar * 4}
          width="3.4"
          height={5 + bar * 4}
          rx="0.6"
          fill={bar < filled ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth="1.1"
        />
      ))}
    </Icon>
  );
};

/** A tree, struck through when the trees of the field are off (issue 386). */
export const TreeIcon = ({ off }: { off: boolean }) => (
  <Icon>
    <path d="M8 1L3 8h2.5L2.5 12H7v3h2v-3h4.5L10.5 8H13z" fill="currentColor" />
    {off && <path d="M1 1l14 14" stroke="currentColor" strokeWidth="1.6" />}
  </Icon>
);

/**
 * A turn of the turret, as an arrow round a circle: to the left against the clock, and to the right with it. Drawn
 * rather than written, as the arrows of a font sit off the middle of a key.
 */
export const TurnIcon = ({ way }: { way: "left" | "right" }) => (
  <Icon>
    <g transform={way === "right" ? "matrix(-1 0 0 1 16 0)" : undefined}>
      <path d="M8 3A5.5 5.5 0 1 1 2.5 8.5" stroke="currentColor" strokeWidth="1.8" fill="none" />
      <path d="M4.6 3l4.2-2.6v5.2z" fill="currentColor" />
    </g>
  </Icon>
);

/**
 * The Cast icon of Google Cast, as its guidelines want it on the button that casts: a screen with the waves of a
 * signal in its corner, filled in while casting. The shapes are those of the Material icons "cast" and
 * "cast_connected" (Apache License 2.0), on their own grid of 24.
 */
export const CastIcon = ({ connected = false }: { connected?: boolean }) => (
  <svg className="icon" viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true" focusable="false">
    <path
      d="M21 3H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm0-4v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11z"
      fill="currentColor"
    />
    {connected && <path d="M19 7H5v1.63c3.96 1.28 7.09 4.41 8.37 8.37H19V7z" fill="currentColor" />}
  </svg>
);
