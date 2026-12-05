import { useState } from 'react'
import { FileArchive, Loader2, Star, X } from 'lucide-react'
import type { FileKind, IconRecord, IconSize } from '../types'
import { rawName, resolveFile } from '../lib/urls'
import { copyText, downloadZipOf, type ZipEntry } from '../lib/download'

interface Props {
  selectedIcons: IconRecord[]
  resultCount: number
  preferDark: boolean
  sizePref: IconSize | 'auto'
  /** Every selected Icon is already a Favorite, so the action has nothing left to add. */
  allFavorite: boolean
  onFavorite: () => void
  onSelectAll: () => void
  onClear: () => void
}

export function SelectionBar({
  selectedIcons,
  resultCount,
  preferDark,
  sizePref,
  allFavorite,
  onFavorite,
  onSelectAll,
  onClear,
}: Props) {
  const [busy, setBusy] = useState<FileKind | null>(null)
  const [done, setDone] = useState(0)

  const files = selectedIcons.map((i) => resolveFile(i, preferDark, sizePref))
  const all5x = files.length > 0 && files.every((f) => f.hi5x)

  async function zip(kind: FileKind) {
    if (busy) return
    setBusy(kind)
    setDone(0)
    // Throttle progress to one paint per frame instead of one setState per file.
    let pending = 0
    let queued = false
    const onProgress = (n: number) => {
      pending = n
      if (queued) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        setDone(pending)
      })
    }
    try {
      const entries: ZipEntry[] = files.map((file) => ({ file, kind }))
      const suffix = kind === 'png5x' ? 'png-5x' : kind
      await downloadZipOf(entries, `aws-icons-${suffix}-${files.length}.zip`, onProgress)
    } finally {
      setBusy(null)
      setDone(0)
    }
  }

  if (!selectedIcons.length) return null

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center p-4">
      <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-white/95 p-2 pl-4 shadow-lg backdrop-blur dark:border-zinc-700 dark:bg-zinc-900/95">
        <span className="text-xs font-medium tabular-nums">
          {busy ? (
            <span className="flex items-center gap-1.5 text-zinc-500">
              <Loader2 className="size-3.5 animate-spin" />
              Zipping {done}/{files.length}…
            </span>
          ) : (
            <>
              {selectedIcons.length} selected
              {selectedIcons.length < resultCount && (
                <button
                  type="button"
                  onClick={onSelectAll}
                  className="ml-2 font-normal text-aws hover:underline"
                >
                  Select all {resultCount}
                </button>
              )}
            </>
          )}
        </span>

        <span className="mx-1 h-5 w-px bg-zinc-200 dark:bg-zinc-700" />

        <OutlineButton
          onClick={onFavorite}
          disabled={allFavorite}
          title={
            allFavorite
              ? 'Every selected icon is already a Favorite'
              : 'Make every selected icon a Favorite (none are removed)'
          }
          // Disabled here means done, not unavailable: shown in the Favorite colour.
          className="disabled:cursor-default disabled:text-aws disabled:hover:bg-transparent"
        >
          <Star className="size-3.5" fill={allFavorite ? 'currentColor' : 'none'} />
          {allFavorite ? 'Favorited' : 'Favorite'}
        </OutlineButton>

        <ZipButton onClick={() => zip('svg')} disabled={!!busy}>
          <FileArchive className="size-3.5" /> SVGs
        </ZipButton>
        <ZipButton onClick={() => zip('png')} disabled={!!busy}>
          <FileArchive className="size-3.5" /> PNGs
        </ZipButton>
        <ZipButton
          onClick={() => zip('png5x')}
          disabled={!!busy || !all5x}
          title={
            all5x
              ? 'High-resolution PNGs'
              : 'Only 64px service and category icons ship a @5x PNG'
          }
        >
          <FileArchive className="size-3.5" /> PNGs @5x
        </ZipButton>

        <OutlineButton onClick={() => copyText(files.map((f) => rawName(f.stem, 'svg')).join('\n'))}>
          Copy names
        </OutlineButton>
        <button
          type="button"
          onClick={onClear}
          aria-label="Clear selection"
          className="rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}

function ZipButton({
  children,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className="flex items-center gap-1.5 rounded-md bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-zinc-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
    >
      {children}
    </button>
  )
}

// The bar's secondary actions; `className` adds state styles on top.
function OutlineButton({
  children,
  className = '',
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={`flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800 ${className}`}
    >
      {children}
    </button>
  )
}
