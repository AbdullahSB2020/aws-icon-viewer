import { Star } from 'lucide-react'

interface Props {
  name: string
  favorite: boolean
  onClick: (e: React.MouseEvent) => void
  /** Placement and size only; the colours for each state come from here. */
  className: string
}

/** The Favorite toggle: same label, state and colours on the card and in the detail panel. */
export function FavoriteToggle({ name, favorite, onClick, className }: Props) {
  return (
    <button
      type="button"
      aria-label={favorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
      aria-pressed={favorite}
      onClick={onClick}
      className={`${className} ${
        favorite ? 'text-aws' : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
      }`}
    >
      <Star className="size-4" fill={favorite ? 'currentColor' : 'none'} />
    </button>
  )
}
