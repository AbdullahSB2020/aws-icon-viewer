import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createFavoritesStore, FAVORITES_KEY } from './favorites'

const LAMBDA = 'service:Arch_Compute:AWS-Lambda'
const EC2 = 'service:Arch_Compute:Amazon-EC2'

const saved = () => JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? 'null')
const seed = (raw: string) => localStorage.setItem(FAVORITES_KEY, raw)
const loadStore = () => createFavoritesStore(localStorage)

beforeEach(() => localStorage.clear())

describe('loading', () => {
  it('starts empty when nothing is saved', () => {
    expect([...loadStore().getSnapshot()]).toEqual([])
  })

  it('starts empty when the saved value is not JSON', () => {
    seed('{not json')
    expect([...loadStore().getSnapshot()]).toEqual([])
  })

  it('starts empty when the saved value is not a list', () => {
    seed('{"0":"service:Arch_Compute:AWS-Lambda"}')
    expect([...loadStore().getSnapshot()]).toEqual([])
  })

  it('keeps only the text entries of a mixed list, in order, once each', () => {
    seed(JSON.stringify([EC2, 42, null, { id: LAMBDA }, LAMBDA, EC2]))
    expect([...loadStore().getSnapshot()]).toEqual([EC2, LAMBDA])
  })

  it('keeps ids no Icon in the current AWS icon release has', () => {
    seed(JSON.stringify(['service:Arch_Gone:Retired-Service', LAMBDA]))
    const store = loadStore()
    expect(store.has('service:Arch_Gone:Retired-Service')).toBe(true)

    store.toggle(EC2)
    expect(saved()).toEqual(['service:Arch_Gone:Retired-Service', LAMBDA, EC2])
  })
})

describe('toggle', () => {
  it('adds an Icon that is not a Favorite and saves it', () => {
    const store = loadStore()
    store.toggle(LAMBDA)

    expect(store.has(LAMBDA)).toBe(true)
    expect(saved()).toEqual([LAMBDA])
  })

  it('removes an Icon that is a Favorite and saves that', () => {
    seed(JSON.stringify([LAMBDA, EC2]))
    const store = loadStore()
    store.toggle(LAMBDA)

    expect(store.has(LAMBDA)).toBe(false)
    expect(saved()).toEqual([EC2])
  })

  it('is what a fresh load sees next time', () => {
    loadStore().toggle(LAMBDA)
    expect(loadStore().has(LAMBDA)).toBe(true)
  })

  it('keeps Favorites in the order they were added', () => {
    const store = loadStore()
    store.toggle(EC2)
    store.toggle(LAMBDA)
    expect([...store.getSnapshot()]).toEqual([EC2, LAMBDA])
  })

  it('still works for this visit when saving fails', () => {
    const full = { ...localStorage, getItem: () => null, setItem: () => { throw new Error('QuotaExceededError') } }
    const store = createFavoritesStore(full as Storage)
    store.toggle(LAMBDA)
    expect(store.has(LAMBDA)).toBe(true)
  })
})

describe('addMany', () => {
  const S3 = 'service:Arch_Storage:Amazon-Simple-Storage-Service'

  it('adds only the ids that are not Favorites yet, after the existing ones, and saves them', () => {
    seed(JSON.stringify([LAMBDA]))
    const store = loadStore()

    store.addMany([EC2, LAMBDA, S3])

    expect([...store.getSnapshot()]).toEqual([LAMBDA, EC2, S3])
    expect(saved()).toEqual([LAMBDA, EC2, S3])
  })

  it('ignores ids repeated within the call', () => {
    const store = loadStore()
    store.addMany([EC2, EC2, LAMBDA, EC2])
    expect([...store.getSnapshot()]).toEqual([EC2, LAMBDA])
  })

  it('never removes a Favorite', () => {
    seed(JSON.stringify([LAMBDA, EC2]))
    const store = loadStore()

    store.addMany([LAMBDA])
    store.addMany([])

    expect([...store.getSnapshot()]).toEqual([LAMBDA, EC2])
  })

  it('notifies subscribers once per call, however many ids it adds', () => {
    const store = loadStore()
    const onChange = vi.fn()
    store.subscribe(onChange)

    store.addMany([LAMBDA, EC2, S3])

    expect(onChange).toHaveBeenCalledTimes(1)
  })

  it('neither notifies nor changes the snapshot when nothing is new', () => {
    seed(JSON.stringify([LAMBDA, EC2]))
    const store = loadStore()
    const before = store.getSnapshot()
    const onChange = vi.fn()
    store.subscribe(onChange)

    store.addMany([EC2, LAMBDA])

    expect(onChange).not.toHaveBeenCalled()
    expect(store.getSnapshot()).toBe(before)
  })
})

describe('subscribe', () => {
  it('notifies subscribers on every change, with a new snapshot', () => {
    const store = loadStore()
    const before = store.getSnapshot()
    const onChange = vi.fn()
    store.subscribe(onChange)

    store.toggle(LAMBDA)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(store.getSnapshot()).not.toBe(before)

    store.toggle(LAMBDA)
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('returns the same snapshot until something changes', () => {
    const store = loadStore()
    expect(store.getSnapshot()).toBe(store.getSnapshot())
  })

  it('stops notifying after unsubscribing', () => {
    const store = loadStore()
    const onChange = vi.fn()
    store.subscribe(onChange)()

    store.toggle(LAMBDA)
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('changes from another tab', () => {
  // What the browser does when another tab saves: the value is already in
  // storage, then this tab gets a `storage` event (the writing tab gets none).
  function otherTabSaves(ids: string[], events: EventTarget = window, key = FAVORITES_KEY) {
    localStorage.setItem(key, JSON.stringify(ids))
    events.dispatchEvent(new StorageEvent('storage', { key, storageArea: localStorage }))
  }

  it('notifies subscribers with the other tab\'s Favorites', () => {
    const store = loadStore() // listens on the real window
    const onChange = vi.fn()
    store.subscribe(onChange)

    otherTabSaves([LAMBDA, EC2])

    expect(onChange).toHaveBeenCalledTimes(1)
    expect([...store.getSnapshot()]).toEqual([LAMBDA, EC2])
  })

  it('ignores events for other keys', () => {
    const events = new EventTarget()
    const store = createFavoritesStore(localStorage, events)
    const onChange = vi.fn()
    store.subscribe(onChange)

    otherTabSaves([LAMBDA], events, 'aws-icons:sidebar')

    expect(onChange).not.toHaveBeenCalled()
    expect(store.has(LAMBDA)).toBe(false)
  })

  it('ignores the same key in another storage area', () => {
    const events = new EventTarget()
    const store = createFavoritesStore(localStorage, events)
    const onChange = vi.fn()
    store.subscribe(onChange)

    sessionStorage.setItem(FAVORITES_KEY, JSON.stringify([LAMBDA]))
    events.dispatchEvent(
      new StorageEvent('storage', { key: FAVORITES_KEY, storageArea: sessionStorage }),
    )

    expect(onChange).not.toHaveBeenCalled()
    sessionStorage.clear()
  })

  it('does not save the other tab\'s Favorites again', () => {
    const events = new EventTarget()
    createFavoritesStore(localStorage, events)
    const setItem = vi.spyOn(Storage.prototype, 'setItem')

    events.dispatchEvent(new StorageEvent('storage', { key: FAVORITES_KEY, storageArea: localStorage }))

    expect(setItem).not.toHaveBeenCalled()
    setItem.mockRestore()
  })

  it('builds the next change here on the other tab\'s list instead of overwriting it', () => {
    const events = new EventTarget()
    const store = createFavoritesStore(localStorage, events)
    store.toggle(LAMBDA)

    otherTabSaves([LAMBDA, EC2], events)
    store.toggle(LAMBDA)

    expect(saved()).toEqual([EC2])
  })

  it('empties when the other tab clears storage', () => {
    seed(JSON.stringify([LAMBDA]))
    const events = new EventTarget()
    const store = createFavoritesStore(localStorage, events)

    localStorage.clear()
    events.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }))

    expect([...store.getSnapshot()]).toEqual([])
  })

  it('neither notifies nor changes the snapshot when the saved list is the same', () => {
    seed(JSON.stringify([LAMBDA]))
    const events = new EventTarget()
    const store = createFavoritesStore(localStorage, events)
    const before = store.getSnapshot()
    const onChange = vi.fn()
    store.subscribe(onChange)

    otherTabSaves([LAMBDA], events)

    expect(onChange).not.toHaveBeenCalled()
    expect(store.getSnapshot()).toBe(before)
  })
})
