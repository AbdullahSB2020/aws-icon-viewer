import type { IconRecord, IconSize } from '../types'
import { IconCard } from './IconCard'

interface Props {
  icons: IconRecord[]
  selected: Set<string>
  favorites: ReadonlySet<string>
  preferDark: boolean
  sizePref: IconSize | 'auto'
  onToggle: (id: string, shiftKey: boolean) => void
  onOpen: (id: string) => void
  onToggleFavorite: (id: string) => void
  groupByCategory: boolean
  /** Shown instead of the usual no-match message when there are no icons. */
  empty?: React.ReactNode
}

export function IconGrid({ icons, groupByCategory, empty, ...rest }: Props) {
  if (!icons.length) {
    if (empty) return empty
    return (
      <div className="py-24 text-center text-sm text-zinc-500">
        No icons match those filters.
      </div>
    )
  }

  if (!groupByCategory) {
    return <Grid icons={icons} {...rest} />
  }

  // Icons arrive pre-sorted by family → category → name, so a single pass groups them.
  const groups: { key: string; label: string; items: IconRecord[] }[] = []
  for (const icon of icons) {
    const key = `${icon.family}:${icon.categoryId}`
    const last = groups.at(-1)
    if (last?.key === key) last.items.push(icon)
    else groups.push({ key, label: icon.category, items: [icon] })
  }

  return (
    <div className="space-y-8">
      {groups.map((g) => (
        <section key={g.key}>
          <h2 className="sticky top-0 z-10 -mx-1 mb-3 flex items-baseline gap-2 bg-zinc-50/90 px-1 py-1.5 text-sm font-semibold backdrop-blur dark:bg-zinc-950/90">
            {g.label}
            <span className="text-xs font-normal text-zinc-400">{g.items.length}</span>
          </h2>
          <Grid icons={g.items} {...rest} />
        </section>
      ))}
    </div>
  )
}

function Grid({ icons, selected, favorites, ...rest }: Omit<Props, 'groupByCategory' | 'empty'>) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2">
      {icons.map((icon) => (
        <IconCard
          key={icon.id}
          icon={icon}
          selected={selected.has(icon.id)}
          favorite={favorites.has(icon.id)}
          {...rest}
        />
      ))}
    </div>
  )
}
