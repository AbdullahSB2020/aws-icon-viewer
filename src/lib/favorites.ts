import { useSyncExternalStore } from 'react'

export const FAVORITES_KEY = 'aws-icons:favorites'

/**
 * The user's Favorites: Icon ids kept in the browser between visits, in the
 * order they were added. The only module that knows how they are saved.
 */
export interface FavoritesStore {
  /** Same reference until the Favorites change, as useSyncExternalStore requires. */
  getSnapshot(): ReadonlySet<string>
  has(id: string): boolean
  toggle(id: string): void
  /** Adds every id that isn't a Favorite yet and never removes one. Saves and notifies once, and only if something was added. */
  addMany(ids: Iterable<string>): void
  subscribe(onChange: () => void): () => void
}

/**
 * `events` is where the browser announces changes other tabs make to `storage`
 * (the window, unless a test passes its own).
 */
export function createFavoritesStore(
  storage: Storage,
  events: EventTarget = window,
): FavoritesStore {
  let current: ReadonlySet<string> = load(storage)
  // False once a save fails: `current` then holds changes storage doesn't.
  let savedOk = true
  const listeners = new Set<() => void>()

  const notify = () => {
    for (const l of listeners) l()
  }

  /**
   * What a change here builds on: the Favorites as saved right now, so one made
   * in another tab moments ago is kept even if its `storage` event hasn't
   * arrived yet. After a failed save, this tab's own list instead, since
   * storage no longer has it.
   */
  function latest(): ReadonlySet<string> {
    return savedOk ? load(storage) : current
  }

  function commit(next: ReadonlySet<string>) {
    current = next
    try {
      storage.setItem(FAVORITES_KEY, JSON.stringify([...next]))
      savedOk = true
    } catch {
      // Storage full or blocked: keep working for this visit rather than crash.
      savedOk = false
    }
    notify()
  }

  // Another tab saved its Favorites (the browser never tells the tab that wrote).
  // Adopt them without saving again. A null key means storage was cleared.
  // Anything this tab failed to save gives way here: the saved list wins.
  events.addEventListener('storage', (e) => {
    const { key, storageArea } = e as StorageEvent
    if (storageArea !== storage || (key !== FAVORITES_KEY && key !== null)) return
    savedOk = true
    const next = load(storage)
    if (sameIdsInOrder(next, current)) return
    current = next
    notify()
  })

  return {
    getSnapshot: () => current,
    has: (id) => current.has(id),
    toggle(id) {
      const next = new Set(latest())
      if (!next.delete(id)) next.add(id)
      commit(next)
    },
    addMany(ids) {
      const base = latest()
      const next = new Set(base)
      for (const id of ids) next.add(id)
      if (next.size !== base.size) commit(next)
    },
    subscribe(onChange) {
      listeners.add(onChange)
      return () => {
        listeners.delete(onChange)
      }
    },
  }
}

/**
 * Anything unreadable means "no Favorites" instead of an error. Ids the current
 * AWS icon release doesn't know are kept: a later release may bring them back,
 * so hiding them is the view's job, not the store's.
 */
function load(storage: Storage): ReadonlySet<string> {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(FAVORITES_KEY) ?? '[]')
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((id): id is string => typeof id === 'string'))
  } catch {
    return new Set()
  }
}

function sameIdsInOrder(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false
  const bIds = [...b]
  return [...a].every((id, i) => id === bIds[i])
}

export const favoritesStore = createFavoritesStore(window.localStorage)

export function useFavorites(): ReadonlySet<string> {
  return useSyncExternalStore(favoritesStore.subscribe, favoritesStore.getSnapshot)
}
