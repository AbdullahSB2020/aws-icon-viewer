import { useCallback, useEffect, useState } from 'react'

export type UrlState = Record<string, string>

function read(): UrlState {
  return Object.fromEntries(new URLSearchParams(window.location.search))
}

/**
 * Query-string state, so every view is linkable and the back button works.
 * ~30 lines instead of react-router for a single-page tool.
 */
export function useUrlState(defaults: UrlState) {
  const [state, setState] = useState<UrlState>(() => ({ ...defaults, ...read() }))

  useEffect(() => {
    const onPop = () => setState({ ...defaults, ...read() })
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
    // `defaults` is a literal declared at the call site; re-subscribing on every
    // render would thrash the listener for no benefit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const patch = useCallback(
    (next: Partial<UrlState>, { push = false } = {}) => {
      setState((prev) => {
        const merged: UrlState = { ...prev }
        for (const [k, v] of Object.entries(next)) merged[k] = v ?? ''
        const params = new URLSearchParams()
        for (const [k, v] of Object.entries(merged)) {
          if (v && v !== defaults[k]) params.set(k, v)
        }
        const qs = params.toString()
        const url = qs ? `?${qs}` : window.location.pathname
        window.history[push ? 'pushState' : 'replaceState'](null, '', url)
        return merged
      })
    },
    [defaults],
  )

  return [state, patch] as const
}
