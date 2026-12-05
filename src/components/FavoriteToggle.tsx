import { Star } from 'lucide-react'

interface Props {
  name: string
  favorite: boolean
  onClick: (e: React.MouseEvent) => void
  className: string
}

/** The star that makes an Icon a Favorite: same label and state on the card and in the detail panel. */
export function FavoriteToggle({ name, favorite, onClick, className }: Props) {
  return (
    <button
      type="button"
      aria-label={favorite ? `Remove ${name} from favorites` : `Add ${name} to favorites`}
      aria-pressed={favorite}
      onClick={onClick}
      className={className}
    >
      <Star className="size-4" fill={favorite ? 'currentColor' : 'none'} />
    </button>
  )
}
