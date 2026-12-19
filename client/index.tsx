import React from "react";
import { createRoot } from "react-dom/client";

import { startAnalytics } from "./analytics";
import App from "./App";
import { loadAds } from "./ads/ads";
import { startErrorReports } from "./errorReports";

// The errors of the page go to Sentry, when the build reports them. It sets no cookies either.
void startErrorReports();

// The ads, and with them the consent message of Google, when the build has them
loadAds();

// The counting of how the game is played: it sets no cookies, so it does not wait for the consent of the ads
startAnalytics();

// Trial of #369, to be removed when a layout has been chosen: the layouts of a page of settings on a phone held upright
// are compared on the preview with ?layout=b or ?layout=c
document.documentElement.dataset.setupLayout = new URLSearchParams(window.location.search).get("layout") ?? "a";

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  root.render(<App />);
} else {
  console.error('Cannot find <div id="root"></div> element for React');
}
