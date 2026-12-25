/**
 * What is kept of the pictures that were made, up to a number of them: when one more is put in, the one that was
 * used the longest ago is let go. A long game makes more pictures than are worth keeping (a projectile has one for
 * each direction it points in), and letting them all go at once when they are too many also lets go those on the
 * screen, which are then made anew in the frames that need them (issue 511).
 *
 * @param most How many are kept.
 */
export function keptOf<Key, Value>(most: number) {
  const of = new Map<Key, Value>();
  return {
    /** The one kept under a key, which is used by that. */
    get(key: Key) {
      const value = of.get(key);
      if (value !== undefined) {
        // The order of a Map is that of putting in: the first is the one used the longest ago
        of.delete(key);
        of.set(key, value);
      }
      return value;
    },
    has: (key: Key) => of.has(key),
    set(key: Key, value: Value) {
      of.delete(key);
      of.set(key, value);
      while (of.size > most) of.delete(of.keys().next().value as Key);
    },
    /** Lets go of everything. */
    clear: () => of.clear(),
    get size() {
      return of.size;
    }
  };
}
