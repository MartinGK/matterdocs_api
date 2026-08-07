// A minimal in-memory localStorage stand-in for tests. Plain Node has no
// `localStorage` global by default, and several study/*.js modules read it
// at module-load time -- tests that import those modules must set
// `globalThis.localStorage` to one of these *before* importing (via a
// dynamic `await import(...)`, since static imports are hoisted ahead of
// any other top-level code in the same file).
export function createFakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key),
    clear: () => map.clear(),
    get _map() {
      return map;
    },
  };
}
