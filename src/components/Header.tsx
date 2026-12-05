import { Moon, PanelLeftClose, PanelLeftOpen, Search, Sun, X } from 'lucide-react'

interface Props {
  query: string
  resultCount: number
  total: number
  theme: 'light' | 'dark'
  sidebarOpen: boolean
  searchRef: React.RefObject<HTMLInputElement | null>
  onQuery: (q: string) => void
  onTheme: () => void
  onToggleSidebar: () => void
}

export function Header({
  query,
  resultCount,
  total,
  theme,
  sidebarOpen,
  searchRef,
  onQuery,
  onTheme,
  onToggleSidebar,
}: Props) {
  const SidebarIcon = sidebarOpen ? PanelLeftClose : PanelLeftOpen
  return (
    <header className="flex items-center gap-4 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
      <button
        type="button"
        onClick={onToggleSidebar}
        aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
        aria-pressed={sidebarOpen}
        title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
        className="-ml-1.5 rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
      >
        <SidebarIcon className="size-4" />
      </button>

      <div className="flex items-center gap-2">
        <img src="/aws-icons/Architecture-Group-Icons_07312026/AWS-Cloud_32.svg" alt="" className="size-6" />
        <h1 className="text-sm font-semibold">AWS Icons</h1>
      </div>

      <div className="relative max-w-md flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-zinc-400" />
        <input
          ref={searchRef}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search icons…   /"
          spellCheck={false}
          className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pl-8 pr-8 text-sm placeholder:text-zinc-400 focus:border-aws focus:outline-none dark:border-zinc-700 dark:bg-zinc-900"
        />
        {query && (
          <button
            type="button"
            onClick={() => onQuery('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>

      <span className="text-xs tabular-nums text-zinc-500">
        {resultCount === total ? `${total} icons` : `${resultCount} of ${total}`}
      </span>

      <a
        href="/diagrams"
        className="ml-auto rounded-md px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
      >
        Diagrams
      </a>

      <button
        type="button"
        onClick={onTheme}
        aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        className="-ml-2 rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
      >
        {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </button>
    </header>
  )
}
