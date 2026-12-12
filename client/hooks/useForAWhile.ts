import { useEffect, useState } from "react";

/**
 * Whether something that has become true is still shown: from the moment it becomes true for the given time,
 * and not after it, even while it stays true. When it becomes false and true again, it is shown again.
 *
 * @param on Whether the thing is so now.
 * @param time For how many milliseconds it is shown.
 */
export function useForAWhile(on: boolean, time: number) {
  const [shown, setShown] = useState(on);

  useEffect(() => {
    setShown(on);
    if (!on) return;
    const timer = window.setTimeout(() => setShown(false), time);
    return () => window.clearTimeout(timer);
  }, [on, time]);

  return on && shown;
}
