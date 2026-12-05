import { memo, useMemo, useState } from 'react'
import { Check, Copy, Download, Star } from 'lucide-react'
import type { FileKind, IconRecord, IconSize } from '../types'
import { iconUrl, rawName, resolveFile } from '../lib/urls'
import { copySvgSource, downloadFile } from '../lib/download'

interface Props {
  icon: IconRecord
  selected: boolean
  favorite: boolean
  preferDark: boolean
  sizePref: IconSize | 'auto'
  onToggle: (id: string, shiftKey: boolean) => void
  onOpen: (id: string) => void
  onToggleFavorite: (id: string) => void
}

function IconCardImpl({
  icon,
  selected,
  favorite,
  preferDark,
  sizePref,
  onToggle,
  onOpen,
  onToggleFavorite,
}: Props) {
  const [copied, setCopied] = useState(false)
  const file = useMemo(
    () => resolveFile(icon, preferDark, sizePref),
    [icon, preferDark, sizePref],
  )

  const stop = (e: React.MouseEvent) => {
    e.stopPropagation()
  }

  // The href stays for right-click "Save link as" (the untouched original); a click saves it trimmed.
  const save = (kind: FileKind) => (e: React.MouseEvent) => {
    stop(e)
    e.preventDefault()
    downloadFile(file, kind).catch(() => {})
  }

  async function handleCopy(e: React.MouseEvent) {
    stop(e)
    try {
      await copySvgSource(file)
      setCopied(true)
      setTimeout(() => setCopied(false), 1200)
    } catch {
      /* clipboard unavailable — the download buttons still work */
    }
  }

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => onOpen(icon.id)}
      onKeyDown={(e) => {
        // Only the card itself: Enter/Space on a button or link inside it must
        // reach that control, not be swallowed here and open the detail panel.
        if (e.target !== e.currentTarget) return
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen(icon.id)
        }
      }}
      className={`card-skip group relative flex cursor-pointer flex-col items-center gap-2 rounded-xl border p-3 transition
        ${
          selected
            ? 'border-aws bg-orange-50/60 ring-1 ring-aws dark:bg-orange-950/30'
            : 'border-zinc-200 bg-white hover:border-zinc-300 hover:shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:hover:border-zinc-700'
        }`}
    >
      <button
        type="button"
        aria-label={selected ? `Deselect ${icon.name}` : `Select ${icon.name}`}
        aria-pressed={selected}
        onClick={(e) => {
          stop(e)
          onToggle(icon.id, e.shiftKey)
        }}
        className={`absolute left-2 top-2 z-10 grid size-4 place-items-center rounded border transition
          ${
            selected
              ? 'border-aws bg-aws text-white'
              : 'border-zinc-300 bg-white opacity-0 group-hover:opacity-100 focus-visible:opacity-100 dark:border-zinc-600 dark:bg-zinc-800'
          }`}
      >
        {selected && <Check className="size-3" strokeWidth={3} />}
      </button>

      <button
        type="button"
        aria-label={favorite ? `Remove ${icon.name} from favorites` : `Add ${icon.name} to favorites`}
        aria-pressed={favorite}
        onClick={(e) => {
          stop(e)
          onToggleFavorite(icon.id)
        }}
        className={`absolute right-1.5 top-1.5 z-10 grid size-6 place-items-center rounded-md transition
          ${
            favorite
              ? 'text-aws'
              : 'text-zinc-400 opacity-0 hover:text-zinc-700 group-hover:opacity-100 focus-visible:opacity-100 dark:hover:text-zinc-200'
          }`}
      >
        <Star className="size-4" fill={favorite ? 'currentColor' : 'none'} />
      </button>

      <div className="checker grid size-16 shrink-0 place-items-center rounded-lg dark:bg-zinc-800/40">
        <img
          src={iconUrl(file, 'svg')}
          alt=""
          width={56}
          height={56}
          loading="lazy"
          decoding="async"
          className="size-14 object-contain"
        />
      </div>

      <p
        title={icon.name}
        className="line-clamp-2 text-center text-[11px] leading-tight text-zinc-600 dark:text-zinc-400"
      >
        {icon.name}
      </p>

      <div className="absolute inset-x-0 bottom-0 flex justify-center gap-1 rounded-b-xl bg-gradient-to-t from-white via-white/95 to-transparent p-1.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100 dark:from-zinc-900 dark:via-zinc-900/95">
        <a
          href={iconUrl(file, 'svg')}
          download={rawName(file.stem, 'svg')}
          onClick={save('svg')}
          title={`Download ${rawName(file.stem, 'svg')}`}
          className="rounded bg-zinc-900 px-1.5 py-0.5 text-[10px] font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-white"
        >
          SVG
        </a>
        <a
          href={iconUrl(file, 'png')}
          download={rawName(file.stem, 'png')}
          onClick={save('png')}
          title={`Download ${rawName(file.stem, 'png')}`}
          className="rounded bg-zinc-200 px-1.5 py-0.5 text-[10px] font-medium text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100 dark:hover:bg-zinc-600"
        >
          PNG
        </a>
        <button
          type="button"
          onClick={handleCopy}
          title="Copy SVG source"
          className="rounded bg-zinc-200 px-1 py-0.5 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-600"
        >
          {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
        </button>
        {file.hi5x && (
          <a
            href={iconUrl(file, 'png5x')}
            download={rawName(file.stem, 'png5x')}
            onClick={save('png5x')}
            title={`Download ${rawName(file.stem, 'png5x')} (high resolution)`}
            className="rounded bg-zinc-200 px-1 py-0.5 text-zinc-700 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-200 dark:hover:bg-zinc-600"
          >
            <Download className="size-3" />
          </a>
        )}
      </div>
    </div>
  )
}

// Without this, one keystroke re-renders 800 cards and re-requests their images.
export const IconCard = memo(IconCardImpl)
