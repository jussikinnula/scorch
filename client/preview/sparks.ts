/** A spark in flight, in the units of the canvas: a hundred of them across it. */
interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
}

export interface Sparks {
  /** Throws sparks now, whatever the clock says: for a button of the trial. */
  burst: () => void;
  stop: () => void;
}

interface Options {
  /** Where the sparks come from, as parts of the width and the height of the canvas. */
  x: number;
  y: number;
  /** The shortest and the longest wait between two bursts, in milliseconds. */
  every: [number, number];
}

const GRAVITY = 260;

/**
 * Sparks on a small canvas, now and then: a few at a time, from one point, for less than a second. Between the
 * bursts nothing runs but one timer: the canvas is drawn only while sparks fly. There are none while the page is
 * hidden, while the canvas is out of sight, or when the player has asked for less motion.
 */
export function startSparks(canvas: HTMLCanvasElement, { x, y, every }: Options): Sparks {
  const nothing = { burst: () => {}, stop: () => {} };
  if (typeof window.matchMedia !== "function" || typeof IntersectionObserver === "undefined") return nothing;
  const context = canvas.getContext("2d");
  if (!context) return nothing;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let sparks: Spark[] = [];
  let timer = 0;
  let frame = 0;
  let last = 0;
  let seen = false;
  let flash = 0;

  const wait = () => {
    window.clearTimeout(timer);
    if (!seen || document.hidden || still.matches) return;
    timer = window.setTimeout(burst, every[0] + Math.random() * (every[1] - every[0]));
  };

  const draw = (now: number) => {
    const dt = Math.min(50, now - last) / 1000;
    last = now;
    const unit = canvas.width / 100;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.globalCompositeOperation = "lighter";
    // The light of the short circuit itself, for a blink
    flash = Math.max(0, flash - dt * 6);
    if (flash > 0) {
      const glow = context.createRadialGradient(
        x * 100 * unit,
        y * 100 * unit,
        0,
        x * 100 * unit,
        y * 100 * unit,
        14 * unit
      );
      glow.addColorStop(0, `rgba(255, 244, 200, ${0.9 * flash})`);
      glow.addColorStop(0.3, `rgba(255, 190, 70, ${0.45 * flash})`);
      glow.addColorStop(1, "rgba(255, 140, 30, 0)");
      context.fillStyle = glow;
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.lineCap = "round";
    sparks = sparks.filter((spark) => spark.age < spark.life);
    for (const spark of sparks) {
      spark.age += dt;
      spark.vy += GRAVITY * dt;
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      const left = Math.max(0, 1 - spark.age / spark.life);
      // White hot at first, then yellow, then orange as it cools
      context.strokeStyle =
        left > 0.7
          ? `rgba(255, 250, 225, ${left})`
          : left > 0.35
            ? `rgba(255, 210, 74, ${left})`
            : `rgba(255, 122, 26, ${left})`;
      context.lineWidth = (0.6 + left * 0.9) * unit;
      context.beginPath();
      context.moveTo(spark.x * unit, spark.y * unit);
      context.lineTo((spark.x - spark.vx * 0.035) * unit, (spark.y - spark.vy * 0.035) * unit);
      context.stroke();
    }
    if (sparks.length > 0 || flash > 0) {
      frame = window.requestAnimationFrame(draw);
    } else {
      context.clearRect(0, 0, canvas.width, canvas.height);
      frame = 0;
      wait();
    }
  };

  function burst() {
    if (still.matches) return;
    // As sharp as the screen, but no more than twice the size: the sparks are small
    const scale = Math.min(2, window.devicePixelRatio || 1);
    const width = Math.round(canvas.clientWidth * scale);
    if (width > 0 && canvas.width !== width) {
      canvas.width = width;
      canvas.height = Math.round(canvas.clientHeight * scale);
    }
    const count = 6 + Math.floor(Math.random() * 9);
    for (let i = 0; i < count; i++) {
      // Up and to the sides, away from the plate
      const angle = -Math.PI * (0.1 + Math.random() * 0.8);
      const speed = 35 + Math.random() * 95;
      sparks.push({
        x: x * 100,
        y: y * 100,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: 0.25 + Math.random() * 0.5
      });
    }
    flash = 1;
    if (!frame) {
      last = performance.now();
      frame = window.requestAnimationFrame(draw);
    }
  }

  const changed = () => {
    if (frame) return;
    wait();
  };
  const observer = new IntersectionObserver((entries) => {
    seen = entries[entries.length - 1].isIntersecting;
    changed();
  });
  observer.observe(canvas);
  document.addEventListener("visibilitychange", changed);
  still.addEventListener("change", changed);

  return {
    burst,
    stop: () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", changed);
      still.removeEventListener("change", changed);
      window.clearTimeout(timer);
      window.cancelAnimationFrame(frame);
      frame = 0;
      sparks = [];
    }
  };
}
