import React from "react";

import { restartToUpdate, useUpdate, useUrgentUpdate } from "../desktop";
import { siteUrl } from "../routes";

interface Props {
  /** Whether the server has a newer version of the API, so that there is no playing online before the update. */
  needed: boolean;
  /** Whether an update that is ready may be told of although it is not needed yet: on the front page, never in a game. */
  offered: boolean;
}

/** The update of the application (client/desktop.ts): that one is needed, how it is going, and the way to it. */
export default function DesktopUpdate({ needed, offered }: Props) {
  const update = useUpdate();
  useUrgentUpdate(needed);
  if (!needed && !(offered && update.status === "ready")) return null;

  return (
    <p className="app__mismatch" role={needed ? "alert" : "status"}>
      {update.status === "ready" ? (
        <>
          Version {update.version} is ready{needed ? ", and is needed to play online" : ""}.{" "}
          <button className="button button--small" onClick={restartToUpdate}>
            Restart to update
          </button>
        </>
      ) : (
        <>
          The game has been updated, and this version can no longer play online.{" "}
          {update.status === "downloading" ? (
            // The percents are not read out one by one: the alert would tell each of them
            <span aria-hidden="true">Downloading the new version: {Math.floor(update.percent)} %.</span>
          ) : update.status === "failed" ? (
            <>
              The new version could not be downloaded. It is tried again, or{" "}
              <a href={siteUrl("download/")} target="_blank" rel="noreferrer">
                download it yourself
              </a>
              .
            </>
          ) : (
            "The new version is downloaded as soon as it is out."
          )}{" "}
          Single player works all the same.
        </>
      )}
    </p>
  );
}
