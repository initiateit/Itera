// The app used to be called Kanban, and its localStorage keys were `kanban.*`
// (prefs, theme, last project, swimlanes per project). Move them to `itera.*`
// once. index.tsx imports this first: prefs and theme read their keys as soon
// as their modules load.

const OLD = 'kanban.'
const NEW = 'itera.'

try {
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(OLD)) continue
    const next = NEW + key.slice(OLD.length)
    const value = localStorage.getItem(key)
    if (value !== null && localStorage.getItem(next) === null) localStorage.setItem(next, value)
    localStorage.removeItem(key)
  }
} catch {
  // Storage unavailable: nothing to move.
}

export {}
