import { useEffect, useMemo, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import type { IconRecord } from '../types'
import { icons } from '../data/manifest'
import { searchIcons } from '../lib/search'
import { iconUrl, resolveFile } from '../lib/urls'

const haystack = icons.map((i) => i.terms)
const LIMIT = 90

export function IconPicker({
  title,
  onPick,
  onClose,
}: {
  title: string
  onPick: (icon: IconRecord) => void
  onClose: () => void
}) {
  const [q, setQ] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const results = useMemo(() => searchIcons(icons, haystack, q), [q])

  useEffect(() => {
    inputRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-6 pt-16" onMouseDown={onClose}>
      <div
        className="flex max-h-[80dvh] w-full max-w-3xl flex-col rounded-xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-700 dark:bg-zinc-900"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-zinc-200 p-3 dark:border-zinc-800">
          <Search className="size-4 text-zinc-400" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={`${title} — search, e.g. server, database, queue…`}
            spellCheck={false}
            className="flex-1 bg-transparent text-sm focus:outline-none"
          />
          <span className="text-xs tabular-nums text-zinc-500">{results.length} icons</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded p-1 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2 overflow-y-auto p-3">
          {results.slice(0, LIMIT).map((icon) => (
            <button
              key={icon.id}
              type="button"
              onClick={() => onPick(icon)}
              title={icon.name}
              className="checker flex flex-col items-center gap-1.5 rounded-lg border border-zinc-200 p-2 text-center hover:border-aws dark:border-zinc-700"
            >
              <img src={iconUrl(resolveFile(icon, false, 'auto'), 'svg')} alt="" className="size-10" loading="lazy" />
              <span className="line-clamp-2 text-[11px] leading-tight text-zinc-600 dark:text-zinc-300">{icon.name}</span>
            </button>
          ))}
          {results.length > LIMIT && (
            <p className="col-span-full py-2 text-center text-xs text-zinc-500">
              Showing {LIMIT} of {results.length} — keep typing to narrow it down.
            </p>
          )}
          {!results.length && <p className="col-span-full py-8 text-center text-sm text-zinc-500">No icons match.</p>}
        </div>
      </div>
    </div>
  )
}
