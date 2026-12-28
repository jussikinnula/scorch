/** Counts how many times something has happened to each key lately, e.g. how many connections an address has opened. */
export default class Recent<Key> {
  private readonly times = new Map<Key, number[]>();

  /** @param period How long a time is remembered, in milliseconds. */
  constructor(private readonly period: number) {}

  add(key: Key) {
    this.times.set(key, [...this.of(key), Date.now()]);
  }

  count(key: Key) {
    return this.of(key).length;
  }

  forget(key: Key) {
    this.times.delete(key);
  }

  /** Forgets the keys to which nothing has happened lately, so that the map does not grow. */
  prune() {
    for (const key of this.times.keys()) if (this.count(key) === 0) this.times.delete(key);
  }

  private of(key: Key) {
    const since = Date.now() - this.period;
    return (this.times.get(key) ?? []).filter((at) => at > since);
  }
}
