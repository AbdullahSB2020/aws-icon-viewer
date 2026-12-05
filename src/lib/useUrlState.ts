import { useCallback, useEffect, useRef, useState } from 'react'

export type UrlState = Record<string, string>

function read(): UrlState {
  return Object.fromEntries(new URLSearchParams(window.location.search))
}

/**
 * Query-string state, so every view is linkable and the back button works.
 * ~30 lines instead of react-router for a single-page tool.
 */
export function useUrlState(defaults: UrlState) {
  const fromUrl = (): UrlState => ({ ...defaults, ...read() })
  const [state, setState] = useState<UrlState>(fromUrl)
  // The latest state, so `patch` can write history outside a state updater:
  // React may run updaters twice (StrictMode), which pushed every entry twice.
  const latest = useRef(state)

  useEffect(() => {
    const onPop = () => {
      latest.current = fromUrl()
      setState(latest.current)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
    // `defaults` is a literal declared at the call site; re-subscribing on every
    // render would thrash the listener for no benefit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const patch = useCallback(
    (next: Partial<UrlState>, { push = false } = {}) => {
      const merged: UrlState = { ...latest.current }
      for (const [k, v] of Object.entries(next)) merged[k] = v ?? ''
      const params = new URLSearchParams()
      for (const [k, v] of Object.entries(merged)) {
        if (v && v !== defaults[k]) params.set(k, v)
      }
      const qs = params.toString()
      const url = qs ? `?${qs}` : window.location.pathname
      window.history[push ? 'pushState' : 'replaceState'](null, '', url)
      latest.current = merged
      setState(merged)
    },
    [defaults],
  )

  return [state, patch] as const
}
