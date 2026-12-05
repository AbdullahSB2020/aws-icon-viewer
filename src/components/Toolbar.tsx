import { Contrast } from 'lucide-react'
import type { IconSize } from '../types'

const SIZES: (IconSize | 'auto')[] = ['auto', 16, 32, 48, 64]

interface Props {
  sizePref: IconSize | 'auto'
  preferDark: boolean
  darkOnly: boolean
  groupByCategory: boolean
  sizeDisabled: boolean
  onChange: (patch: {
    sizePref?: IconSize | 'auto'
    preferDark?: boolean
    darkOnly?: boolean
    groupByCategory?: boolean
  }) => void
}

export function Toolbar({
  sizePref,
  preferDark,
  darkOnly,
  groupByCategory,
  sizeDisabled,
  onChange,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-3 text-xs">
      <div
        className="flex items-center gap-1"
        title={
          sizeDisabled
            ? 'This family ships at a single size'
            : 'Preferred size — icons without it fall back to their largest'
        }
      >
        <span className="text-zinc-500">Size</span>
        <div
          className={`flex overflow-hidden rounded-md border border-zinc-200 dark:border-zinc-700 ${sizeDisabled ? 'opacity-40' : ''}`}
        >
          {SIZES.map((s) => (
            <button
              key={s}
              type="button"
              disabled={sizeDisabled}
              onClick={() => onChange({ sizePref: s })}
              className={`px-2 py-1 font-medium transition ${
                sizePref === s
                  ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                  : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
              }`}
            >
              {s === 'auto' ? 'Auto' : s}
            </button>
          ))}
        </div>
      </div>

      <Toggle
        active={preferDark}
        onClick={() => onChange({ preferDark: !preferDark })}
        title="Show the dark-background artwork where an icon ships one"
      >
        <Contrast className="size-3.5" />
        Dark artwork
      </Toggle>

      <Toggle
        active={darkOnly}
        onClick={() => onChange({ darkOnly: !darkOnly })}
        title="Only icons that ship a dark variant"
      >
        Has dark only
      </Toggle>

      <Toggle
        active={groupByCategory}
        onClick={() => onChange({ groupByCategory: !groupByCategory })}
        title="Group results under category headings"
      >
        Group by category
      </Toggle>
    </div>
  )
}

function Toggle({
  active,
  onClick,
  title,
  children,
}: {
  active: boolean
  onClick: () => void
  title: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={active}
      className={`flex items-center gap-1.5 rounded-md border px-2 py-1 font-medium transition ${
        active
          ? 'border-aws bg-aws text-white'
          : 'border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800'
      }`}
    >
      {children}
    </button>
  )
}
