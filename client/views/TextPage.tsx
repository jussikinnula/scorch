import React, { useMemo } from "react";

import TornCorner from "../components/TornCorner";
import ViewTop from "../components/ViewTop";
import { textPage } from "../pages/inApp";
import { TextView } from "../routes";

/** A page of text of the site (How to play, History, Privacy) in the application, in the look of What's new. */
export default function TextPage({ view }: { view: TextView }) {
  const { title, html } = useMemo(() => textPage(view), [view]);
  return (
    <section className="view changelog">
      <TornCorner />
      <ViewTop title={title} close />
      <div key={view} className="changelog__list text-page">
        {view === "privacy" && (
          <p>
            <strong>
              The application has no ads, counts nothing and sends no reports of errors: what is told of them here is
              about the website.
            </strong>{" "}
            It looks for its new versions in GitHub when it starts and every hour, and GitHub sees the address of your
            network then, as any site you visit does. What it remembers is kept in its own storage on this device, apart
            from that of your browser.
          </p>
        )}
        <div dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </section>
  );
}
