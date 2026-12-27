// Sends only what changed: the connection is reliable and ordered, so what did not change is
// already on the other side. Pure: tested in tests/net.test.js.

/** Remembers what was sent last under each key. */
export function createChanges() {
  /** @type {Map<unknown, string>} */
  const sent = new Map();
  /** Whether this value is new under its key (it then counts as sent). @param {unknown} key @param {unknown} value */
  const isNew = (key, value) => {
    const text = JSON.stringify(value);
    if (sent.get(key) === text) return false;
    sent.set(key, text);
    return true;
  };
  return {
    isNew,
    /**
     * The entries that changed. Each one starts with its id.
     * @template {any[]} T
     * @param {T[]} entries
     */
    of: (entries) => entries.filter((e) => isNew(e[0], e)),
    /** Everything counts as new again. */
    reset: () => sent.clear()
  };
}
