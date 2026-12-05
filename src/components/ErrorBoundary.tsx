import { Component, type ErrorInfo, type ReactNode } from 'react'

interface Props {
  children: ReactNode
}
interface State {
  error: Error | null
}

/**
 * Without this, any render error unmounts the whole tree and leaves a blank
 * page with no way back except knowing to edit the URL by hand. "Reset view"
 * drops the query string, since a bad `?icon=`/filter combination is the most
 * likely thing to have provoked it.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Unhandled render error:', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div className="grid h-dvh place-items-center p-6">
        <div className="max-w-lg space-y-4 text-center">
          <h1 className="text-base font-semibold">Something broke while rendering.</h1>
          <pre className="overflow-x-auto rounded-lg bg-zinc-100 p-3 text-left font-mono text-[11px] leading-relaxed text-red-600 dark:bg-zinc-800 dark:text-red-400">
            {error.message}
          </pre>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                window.location.href = window.location.pathname
              }}
              className="rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
            >
              Reset view
            </button>
            <button
              type="button"
              onClick={() => this.setState({ error: null })}
              className="rounded-md border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    )
  }
}
