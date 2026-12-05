import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { IconSize, SidebarView } from './types'
import { icons as ALL_ICONS, manifest } from './data/manifest'
import { searchIcons } from './lib/search'
import { useUrlState } from './lib/useUrlState'
import { favoritesStore, useFavorites } from './lib/favorites'
import { Header } from './components/Header'
import { Sidebar } from './components/Sidebar'
import { Toolbar } from './components/Toolbar'
import { IconGrid } from './components/IconGrid'
import { FavoritesEmpty } from './components/FavoritesEmpty'
import { IconDetail } from './components/IconDetail'
import { SelectionBar } from './components/SelectionBar'

const THEME_KEY = 'aws-icons:theme'

function initialTheme(): 'light' | 'dark' {
  const saved = localStorage.getItem(THEME_KEY)
  if (saved === 'light' || saved === 'dark') return saved
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const START_THEME = initialTheme()

const SIDEBAR_KEY = 'aws-icons:sidebar'
const START_SIDEBAR_OPEN = localStorage.getItem(SIDEBAR_KEY) !== '0'

// Module-level so the reference is stable across renders.
const DEFAULTS = {
  family: 'all',
  cat: 'all',
  q: '',
  size: 'auto',
  // Icon artwork starts matching the UI theme, but stays independently togglable.
  dark: START_THEME === 'dark' ? '1' : '0',
  darkOnly: '0',
  group: '1',
  icon: '',
}

export default function App() {
  const [url, setUrl] = useUrlState(DEFAULTS)
  const [theme, setTheme] = useState<'light' | 'dark'>(START_THEME)
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const favorites = useFavorites()
  const [sidebarOpen, setSidebarOpen] = useState(START_SIDEBAR_OPEN)
  const searchRef = useRef<HTMLInputElement>(null)
  const anchorRef = useRef<string | null>(null)

  // The URL keeps its `family` key, but the value can also be 'all' or 'favorites'.
  const view = url.family as SidebarView
  const category = url.cat
  const sizePref = (url.size === 'auto' ? 'auto' : Number(url.size)) as IconSize | 'auto'
  const preferDark = url.dark === '1'
  const darkOnly = url.darkOnly === '1'
  const groupByCategory = url.group === '1'

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
    localStorage.setItem(THEME_KEY, theme)
  }, [theme])

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, sidebarOpen ? '1' : '0')
  }, [sidebarOpen])

  // Known Icons only: ids from another AWS icon release stay stored but never show.
  // Already in "All icons" order, so the Favorites view groups exactly like it.
  const favoriteIcons = useMemo(() => ALL_ICONS.filter((i) => favorites.has(i.id)), [favorites])
  // Null outside the Favorites view, so toggling a Favorite elsewhere doesn't
  // rebuild the search haystack.
  const favoritesPool = view === 'favorites' ? favoriteIcons : null

  // Narrow first, so the search haystack only rebuilds when the bucket changes.
  const pool = useMemo(() => {
    const inView =
      favoritesPool ?? (view === 'all' ? ALL_ICONS : ALL_ICONS.filter((i) => i.family === view))
    return inView.filter(
      (i) =>
        (category === 'all' || i.categoryId === category) &&
        (!darkOnly || i.variants.includes('dark')),
    )
  }, [favoritesPool, view, category, darkOnly])
  const haystack = useMemo(() => pool.map((i) => i.terms), [pool])

  const deferredQuery = useDeferredValue(url.q)
  const results = useMemo(
    () => searchIcons(pool, haystack, deferredQuery),
    [pool, haystack, deferredQuery],
  )

  // Keep the latest result order available to shift-click without re-creating the handler.
  const resultsRef = useRef(results)
  resultsRef.current = results

  const toggle = useCallback((id: string, shiftKey: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev)
      const list = resultsRef.current
      const anchor = anchorRef.current
      if (shiftKey && anchor) {
        const a = list.findIndex((i) => i.id === anchor)
        const b = list.findIndex((i) => i.id === id)
        if (a !== -1 && b !== -1) {
          const [lo, hi] = a < b ? [a, b] : [b, a]
          const adding = !prev.has(id)
          for (let k = lo; k <= hi; k++) {
            if (adding) next.add(list[k].id)
            else next.delete(list[k].id)
          }
          anchorRef.current = id
          return next
        }
      }
      if (next.has(id)) next.delete(id)
      else next.add(id)
      anchorRef.current = id
      return next
    })
  }, [])

  const open = useCallback((id: string) => setUrl({ icon: id }), [setUrl])
  // A new history entry per view change, so Back returns to the previous view.
  // Re-choosing the current view only clears the search, in place.
  const selectView = useCallback(
    (next: SidebarView, cat: string) =>
      setUrl({ family: next, cat, q: '' }, { push: next !== view || cat !== category }),
    [setUrl, view, category],
  )
  const closeDetail = useCallback(() => setUrl({ icon: '' }), [setUrl])

  const openIcon = useMemo(
    () => (url.icon ? (ALL_ICONS.find((i) => i.id === url.icon) ?? null) : null),
    [url.icon],
  )

  const selectedIcons = useMemo(
    () => ALL_ICONS.filter((i) => selected.has(i.id)),
    [selected],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing =
        e.target instanceof HTMLElement &&
        (e.target.tagName === 'INPUT' || e.target.isContentEditable)
      if (e.key === '/' && !typing) {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
      } else if (e.key === 'Escape' && typing) {
        setUrl({ q: '' })
        ;(e.target as HTMLElement).blur()
      } else if (e.key === 'Escape' && selected.size) {
        setSelected(new Set())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setUrl, selected.size])

  return (
    <div className="flex h-dvh flex-col">
      <Header
        query={url.q}
        resultCount={results.length}
        total={manifest.counts.total}
        theme={theme}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        searchRef={searchRef}
        onQuery={(q) => setUrl({ q })}
        onTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
      />

      <div className="flex min-h-0 flex-1">
        {/* Stays mounted so the width can animate; `inert` keeps the clipped links out of tab order. */}
        <div
          inert={!sidebarOpen}
          className={`flex shrink-0 overflow-hidden transition-[width] duration-300 ease-in-out motion-reduce:transition-none ${
            sidebarOpen ? 'w-60' : 'w-0'
          }`}
        >
          <Sidebar
            view={view}
            category={category}
            total={manifest.counts.total}
            favoriteCount={favoriteIcons.length}
            onSelect={selectView}
          />
        </div>

        <main className="flex min-w-0 flex-1 flex-col">
          <div className="border-b border-zinc-200 px-4 py-2 dark:border-zinc-800">
            <Toolbar
              sizePref={sizePref}
              preferDark={preferDark}
              darkOnly={darkOnly}
              groupByCategory={groupByCategory}
              sizeDisabled={view === 'resource' || view === 'group'}
              onChange={(p) =>
                setUrl({
                  ...(p.sizePref !== undefined && { size: String(p.sizePref) }),
                  ...(p.preferDark !== undefined && { dark: p.preferDark ? '1' : '0' }),
                  ...(p.darkOnly !== undefined && { darkOnly: p.darkOnly ? '1' : '0' }),
                  ...(p.groupByCategory !== undefined && {
                    group: p.groupByCategory ? '1' : '0',
                  }),
                })
              }
            />
          </div>

          <div className="flex-1 overflow-y-auto px-4 pb-24 pt-3">
            <IconGrid
              icons={results}
              selected={selected}
              favorites={favorites}
              preferDark={preferDark}
              sizePref={sizePref}
              onToggle={toggle}
              onOpen={open}
              onToggleFavorite={favoritesStore.toggle}
              empty={
                favoritesPool?.length === 0 ? (
                  <FavoritesEmpty onShowAll={() => selectView('all', 'all')} />
                ) : undefined
              }
              // Grouping headings only make sense while more than one category is in view.
              groupByCategory={groupByCategory && !deferredQuery && category === 'all'}
            />
          </div>
        </main>

        {openIcon && (
          <IconDetail
            icon={openIcon}
            preferDark={preferDark}
            favorite={favorites.has(openIcon.id)}
            onToggleFavorite={favoritesStore.toggle}
            onClose={closeDetail}
          />
        )}
      </div>

      <SelectionBar
        selectedIcons={selectedIcons}
        resultCount={results.length}
        preferDark={preferDark}
        sizePref={sizePref}
        allFavorite={selectedIcons.every((i) => favorites.has(i.id))}
        // Only adds: the Selection stays, so the same Icons can still be zipped.
        onFavorite={() => favoritesStore.addMany(selectedIcons.map((i) => i.id))}
        onSelectAll={() => setSelected(new Set(results.map((i) => i.id)))}
        onClear={() => setSelected(new Set())}
      />
    </div>
  )
}
