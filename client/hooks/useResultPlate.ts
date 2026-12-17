import { useEffect, useState } from "react";

import { RESULT_APPEARS, RESULT_LATEST } from "../components/standingsMotion";

/**
 * When the plate with the result of a round is shown over the field: RESULT_APPEARS after the end of the round, but not
 * before the explosions that are still drawn have been seen, and at the latest after RESULT_LATEST. A round that is
 * hurried (Fast Computers) is over long before its last explosion is, as that is drawn at the usual pace.
 *
 * @param result The result of the round that ended, the same object for as long as it is shown.
 * @param seenUntil Until when an explosion is seen on the field, on the clock of performance.now() (explosionsUntil).
 * @returns How long after the end of the round the plate came, in milliseconds, or null while it is not to be shown.
 */
export function useResultPlate(result: object | null, seenUntil?: () => number): number | null {
  const [shown, setShown] = useState<{ result: object; waited: number } | null>(null);

  useEffect(() => {
    if (!result) return;
    const over = performance.now();
    let timer: ReturnType<typeof setTimeout>;
    const look = () => {
      const now = performance.now();
      const left = Math.min(seenUntil?.() ?? 0, over + RESULT_LATEST) - now;
      // What is drawn is asked again then: a tank can have blown up in between
      if (left > 0) timer = setTimeout(look, Math.ceil(left));
      else setShown({ result, waited: now - over });
    };
    timer = setTimeout(look, RESULT_APPEARS);
    return () => clearTimeout(timer);
  }, [result]);

  return result && shown?.result === result ? shown.waited : null;
}
