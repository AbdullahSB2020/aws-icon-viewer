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
  subscribe(onChange: () => void): () => void
}

export function createFavoritesStore(storage: Storage, key = FAVORITES_KEY): FavoritesStore {
  let current: ReadonlySet<string> = load(storage, key)
  const listeners = new Set<() => void>()

  function commit(next: ReadonlySet<string>) {
    current = next
    try {
      storage.setItem(key, JSON.stringify([...next]))
    } catch {
      // Storage full or blocked: keep working for this visit rather than crash.
    }
    for (const l of listeners) l()
  }

  return {
    getSnapshot: () => current,
    has: (id) => current.has(id),
    toggle(id) {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      commit(next)
    },
    subscribe(onChange) {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
  }
}

/**
 * Anything unreadable means "no Favorites" instead of an error. Ids the current
 * icon pack doesn't know are kept: a later pack may bring them back, so hiding
 * them is the view's job, not the store's.
 */
function load(storage: Storage, key: string): ReadonlySet<string> {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(key) ?? '[]')
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((id): id is string => typeof id === 'string'))
  } catch {
    return new Set()
  }
}

export const favorites = createFavoritesStore(window.localStorage)

export function useFavorites(): ReadonlySet<string> {
  return useSyncExternalStore(favorites.subscribe, favorites.getSnapshot)
}
