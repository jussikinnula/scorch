import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";

import largeFilm from "../front/hero-1080.h264.mp4";
import smallFilm from "../front/hero-720.h264.mp4";
import poster from "../front/hero.jpg";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

function connection() {
  return (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
}

function wantsMotion() {
  return !window.matchMedia?.(REDUCED_MOTION)?.matches && !connection()?.saveData;
}

function followPreferences(changed: () => void) {
  const motion = window.matchMedia?.(REDUCED_MOTION);
  const network = connection();
  motion?.addEventListener?.("change", changed);
  network?.addEventListener?.("change", changed);
  return () => {
    motion?.removeEventListener?.("change", changed);
    network?.removeEventListener?.("change", changed);
  };
}

function Film({ onSlow }: { onSlow: () => void }) {
  const measured = useRef(false);
  const video = useRef<HTMLVideoElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const film = video.current!;
    function syncPlayback() {
      if (document.hidden) {
        film.pause();
        return;
      }
      // Choose once so rotating a phone or resizing a window does not restart the film.
      if (!film.hasAttribute("src")) film.src = window.innerWidth <= 1280 ? smallFilm : largeFilm;
      void film.play().catch(() => {
        if (film.paused) setShown(false);
      });
    }
    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);
    return () => {
      document.removeEventListener("visibilitychange", syncPlayback);
      film.removeAttribute("src");
      film.load();
    };
  }, []);

  return (
    <video
      ref={video}
      muted
      loop
      playsInline
      preload="none"
      className={shown ? "front-picture__film--shown" : undefined}
      onPlaying={() => setShown(true)}
      onError={() => setShown(false)}
      onTimeUpdate={({ currentTarget: film }) => {
        if (measured.current || document.hidden || film.currentTime < 3) return;
        measured.current = true;
        const quality = film.getVideoPlaybackQuality?.();
        // Both films run at 30 fps. Keep the still if fewer than 20 fps made it to the screen at startup.
        if (quality && quality.droppedVideoFrames * 3 > quality.totalVideoFrames) onSlow();
      }}
    />
  );
}

/** The first frame is also the backdrop when the browser cannot play the film or the player prefers the still. */
export default function FrontPicture() {
  const animate = useSyncExternalStore(followPreferences, wantsMotion);
  const [posterReady, setPosterReady] = useState(false);
  const [tooSlow, setTooSlow] = useState(false);
  return (
    <div className="front-picture" aria-hidden="true">
      <img
        src={poster}
        alt=""
        fetchPriority="high"
        onLoad={() => setPosterReady(true)}
        onError={() => setPosterReady(true)}
      />
      {posterReady && animate && !tooSlow && <Film onSlow={() => setTooSlow(true)} />}
    </div>
  );
}
