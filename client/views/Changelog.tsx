import React from "react";

import { RELEASES } from "../changelog";
import { toHash } from "../routes";
import TornCorner from "../components/TornCorner";

/** What is new in each version of the game, the newest first: CHANGELOG.md as a page. */
export default function Changelog() {
  return (
    <section className="view changelog">
      <TornCorner />
      <h2>What&apos;s new</h2>
      <div className="changelog__list">
        {RELEASES.map((release) => (
          <article key={release.version} className="changelog__release" aria-label={`Version ${release.version}`}>
            <h3>
              <span className="changelog__version">{release.version}</span>
              <time dateTime={release.date}>{release.date}</time>
            </h3>
            {release.groups.map((group) => (
              <React.Fragment key={group.title}>
                <h4>{group.title}</h4>
                <ul>
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </React.Fragment>
            ))}
          </article>
        ))}
      </div>
      <p className="view__back">
        <a className="button" href={toHash({ view: "home" })}>
          Back to the front page
        </a>
      </p>
    </section>
  );
}
