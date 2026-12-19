/**
 * Which missions of the tutorial this device has done. It is kept in the storage of the browser; where there is
 * none (private browsing, a full storage) nothing is remembered, and the tutorial still works.
 */
const KEY = "scorch.tutorial";

export function loadDone(): string[] {
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(stored) ? stored.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function save(done: readonly string[]) {
  try {
    if (done.length === 0) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(done));
  } catch {
    // Nothing is remembered
  }
}

/** Marks a mission done, and tells what is done now. */
export function markDone(id: string): string[] {
  const done = loadDone();
  if (!done.includes(id)) done.push(id);
  save(done);
  return done;
}

/** Forgets what was done, for starting the tutorial over. */
export function forgetDone() {
  save([]);
}

/** The mission to go on with: the first that is not done, or none when all are. */
export const nextMission = (ids: readonly string[], done: readonly string[]) => ids.find((id) => !done.includes(id));
