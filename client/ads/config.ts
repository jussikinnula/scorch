/**
 * What of the ads a build shows. It is read by the Vite configuration, so it must not use what only the
 * browser has.
 */
export interface AdsConfig {
  /** The publisher id of AdSense, e.g. ca-pub-…, or "" when the build shows no ads at all. */
  client: string;
  /** The id of the ad unit of the banners, or "" when there are no banners. */
  slot: string;
  /** Whether a full-screen ad may be shown after the shop (the H5 Games Ads of AdSense, which need an approval of their own). */
  interstitials: boolean;
}

export const NO_ADS: AdsConfig = { client: "", slot: "", interstitials: false };

/**
 * The ads of a build from its variables. Only a production build at the root of the site shows ads: not the
 * development server, and not the previews of pull requests, which are at /pr-N/ of previews.scorch.mobile.
 */
export function adsConfig(options: {
  client?: string;
  slot?: string;
  interstitials?: string;
  mode: string;
  base: string;
}): AdsConfig {
  const client = options.client?.trim() ?? "";
  if (!client || options.mode !== "production" || options.base !== "/") return NO_ADS;
  return {
    client,
    slot: options.slot?.trim() ?? "",
    interstitials: options.interstitials === "true"
  };
}
