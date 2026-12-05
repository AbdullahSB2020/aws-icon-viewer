import { Star } from 'lucide-react'

export function FavoritesEmpty({ onShowAll }: { onShowAll: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 py-24 text-center text-sm text-zinc-500">
      <Star className="size-6 text-zinc-300 dark:text-zinc-600" />
      <p>No favorites yet. Star an icon to keep it here.</p>
      <a
        href="/"
        onClick={(e) => {
          e.preventDefault()
          onShowAll()
        }}
        className="font-medium text-aws hover:underline"
      >
        Browse All icons
      </a>
    </div>
  )
}
