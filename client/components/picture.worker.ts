/**
 * Makes the pictures of a round that take long to work out beside the page (pictureJobs.ts), so that the first frame
 * of the round does not wait for them (issue 508).
 */
import { mountainFace, mountainRelief } from "./mountainPicture";
import type { PictureAsked, PictureJob, PictureMade } from "./pictureJobs";
import { moonPixels } from "./skyBodies";
import { snowCloudShape } from "./snowCloud";
import { starPixels, starsOf } from "./stars";

/** Makes what a job asks for, as the page does where there is no worker. */
export function pictureOf(job: PictureJob): unknown {
  switch (job.t) {
    case "moon":
      return moonPixels(job.radius, job.phase);
    case "stars":
      return starPixels(starsOf(job.seed, job.columns), job.width, job.height, job.size);
    case "mountain":
      return {
        face: mountainFace(job.kind, job.seed, job.columns, job.rows),
        relief: mountainRelief(job.seed, job.fine, job.wide, job.high)
      };
    case "snowCloud":
      return snowCloudShape(job.seed, job.across);
  }
}

/** The memory of the pixels of what was made, to hand over without copying. */
export function buffersOf(made: unknown, found: ArrayBufferLike[] = []): ArrayBufferLike[] {
  if (ArrayBuffer.isView(made)) found.push(made.buffer);
  else if (made && typeof made === "object") Object.values(made).forEach((value) => buffersOf(value, found));
  return found;
}

const scope = self as unknown as {
  onmessage: (event: MessageEvent<PictureAsked>) => void;
  postMessage: (message: PictureMade, transfer: Transferable[]) => void;
};

// Not where the file is only read for pictureOf, as in a test
if (typeof document === "undefined" && typeof self !== "undefined")
  scope.onmessage = ({ data }) => {
    const made = pictureOf(data.job);
    scope.postMessage({ key: data.key, made }, buffersOf(made) as Transferable[]);
  };
