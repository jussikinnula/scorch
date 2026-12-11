import React, { useEffect, useRef } from "react";

import { ADS, pushAd } from "../ads/ads";
import { AdsConfig } from "../ads/config";

interface Props {
  /** The ads of the build; a test gives its own. */
  config?: AdsConfig;
  push?: (item: unknown) => void;
}

/**
 * A banner of AdSense, for the pauses of the game: the front page, the lobbies and the shop of the big screen.
 * Never on a hotseat phone and never over the field. Without ads in the build it is nothing at all.
 */
export default function AdBanner({ config = ADS, push = pushAd }: Props) {
  const unit = useRef<HTMLModElement>(null);
  const on = config.client !== "" && config.slot !== "";

  useEffect(() => {
    const element = unit.current;
    // A unit is filled once: AdSense refuses one that already has its ad, e.g. when an effect runs twice
    if (!on || !element || element.dataset.requested) return;
    element.dataset.requested = "true";
    push({});
  }, [on, push]);

  if (!on) return null;
  return (
    <aside className="ad" aria-label="Advertisement">
      <p className="ad__label">Advertisement</p>
      <ins
        ref={unit}
        className="adsbygoogle ad__unit"
        style={{ display: "block" }}
        data-ad-client={config.client}
        data-ad-slot={config.slot}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </aside>
  );
}
