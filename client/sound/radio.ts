/**
 * The sound of a speech bubble (issue 316): a radio whose channel opens. Static swells up, and a short beep ends it. It
 * is the same for every tank, and all of it is our own. The static is a smooth, soft hiss with no crackle in it, and what
 * is heard is above 1,000 Hz, which small speakers play too.
 */

/** How loud it is, before the volume of all the effects: well below an explosion and an ordinary shot (measured after the limiter). */
const LEVEL = 0.036;
/** The static: how long it is and when it is at its loudest, in seconds, the middle of its band, in hertz, and how loud it is. */
const STATIC = { time: 0.2, peak: 0.16, pitch: 2800, width: 0.7, volume: 1.5 };
/** The beep: when it starts and how long it is, in seconds, its pitch, in hertz, and how loud it is. */
const BEEP = { at: 0.18, time: 0.075, pitch: 1750, volume: 1.23 };
/** How long the beep takes to come, in seconds, and half of how long it takes to go: not a click. */
const EDGE = 0.006;

/**
 * Makes the sound of a speech bubble.
 *
 * @param share How loud it is, from 0 to 1: less when other bubbles have just been heard.
 */
export function openChannel(context: BaseAudioContext, out: AudioNode, noise: AudioBuffer, share = 1) {
  const now = context.currentTime;
  const level = context.createGain();
  level.gain.value = LEVEL * share;
  level.connect(out);

  const hiss = context.createBufferSource();
  hiss.buffer = noise;
  hiss.loop = true;
  const band = context.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = STATIC.pitch;
  band.Q.value = STATIC.width;
  const swell = context.createGain();
  swell.gain.setValueAtTime(0, now);
  swell.gain.linearRampToValueAtTime(STATIC.volume, now + STATIC.peak);
  swell.gain.linearRampToValueAtTime(0, now + STATIC.time);
  hiss.connect(band).connect(swell).connect(level);
  // From anywhere in the second of noise, so that no two are the same
  hiss.start(now, Math.random() * 0.9);
  hiss.stop(now + STATIC.time + 0.02);

  const start = now + BEEP.at;
  const end = start + BEEP.time;
  const beep = context.createOscillator();
  beep.type = "sine";
  beep.frequency.setValueAtTime(BEEP.pitch, start);
  const edges = context.createGain();
  edges.gain.setValueAtTime(0, start);
  edges.gain.linearRampToValueAtTime(BEEP.volume, start + EDGE);
  edges.gain.setValueAtTime(BEEP.volume, end - 2 * EDGE);
  edges.gain.linearRampToValueAtTime(0, end);
  beep.connect(edges).connect(level);
  beep.start(start);
  beep.stop(end + 0.02);
  // The beep is the last to end: all of it is let go with it
  beep.onended = () => level.disconnect();
}
