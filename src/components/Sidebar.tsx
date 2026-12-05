import { Boxes, Grid3x3, Layers, Package, Star } from 'lucide-react'
import type { Family, SidebarView } from '../types'
import { families } from '../data/manifest'

const FAMILY_ICON: Record<Family, typeof Package> = {
  service: Package,
  resource: Boxes,
  category: Grid3x3,
  group: Layers,
}

interface Props {
  view: SidebarView
  category: string
  total: number
  favoriteCount: number
  onSelect: (view: SidebarView, category: string) => void
}

export function Sidebar({ view, category, total, favoriteCount, onSelect }: Props) {
  return (
    <nav className="flex w-60 shrink-0 flex-col gap-5 overflow-y-auto border-r border-zinc-200 p-3 text-sm dark:border-zinc-800">
      <div className="space-y-0.5">
        <Row
          label="All icons"
          count={total}
          active={view === 'all'}
          onClick={() => onSelect('all', 'all')}
          bold
        />
        <Row
          label="Favorites"
          count={favoriteCount}
          active={view === 'favorites'}
          onClick={() => onSelect('favorites', 'all')}
          icon={<Star className="size-3.5 shrink-0" />}
          bold
        />
      </div>

      {families.map((f) => {
        const Icon = FAMILY_ICON[f.id]
        const familyActive = view === f.id
        // The category and group families have a single bucket — no sub-list.
        const hasSubcategories = f.categories.length > 1
        return (
          <div key={f.id} className="space-y-0.5">
            <Row
              label={f.label}
              count={f.count}
              active={familyActive && category === 'all'}
              onClick={() => onSelect(f.id, 'all')}
              icon={<Icon className="size-3.5 shrink-0" />}
              bold
            />
            {hasSubcategories &&
              f.categories.map((c) => (
                <Row
                  key={c.id}
                  label={c.label}
                  count={c.count}
                  active={familyActive && category === c.id}
                  onClick={() => onSelect(f.id, c.id)}
                  indent
                />
              ))}
          </div>
        )
      })}
    </nav>
  )
}

function Row({
  label,
  count,
  active,
  onClick,
  icon,
  indent,
  bold,
}: {
  label: string
  count: number
  active: boolean
  onClick: () => void
  icon?: React.ReactNode
  indent?: boolean
  bold?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={`flex w-full items-center gap-2 rounded-md px-2 py-1 text-left transition
        ${indent ? 'pl-4 text-[13px]' : ''}
        ${bold ? 'font-medium' : ''}
        ${
          active
            ? 'bg-aws text-white'
            : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
        }`}
    >
      {icon}
      <span className="flex-1 truncate">{label}</span>
      <span className={`text-[11px] tabular-nums ${active ? 'text-white/70' : 'text-zinc-400'}`}>
        {count}
      </span>
    </button>
  )
}
