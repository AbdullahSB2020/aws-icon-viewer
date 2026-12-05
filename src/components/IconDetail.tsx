import { useEffect, useState } from 'react'
import { Check, Code, Copy, Link2, X } from 'lucide-react'
import type { FileKind, IconFile, IconRecord, IconSize, VariantKey } from '../types'
import { filesFor, iconUrl, largestFile, pickVariant, rawName, rawPath } from '../lib/urls'
import { copyDataUri, copyReactComponent, copySvgSource, copyText, downloadFile } from '../lib/download'
import { IconCustomizer } from './IconCustomizer'
import { FavoriteToggle } from './FavoriteToggle'

const VARIANT_LABEL: Record<VariantKey, string> = {
  default: 'Default',
  light: 'Light',
  dark: 'Dark',
}

interface Props {
  icon: IconRecord
  preferDark: boolean
  favorite: boolean
  onToggleFavorite: (id: string) => void
  onClose: () => void
}

export function IconDetail({ icon, preferDark, favorite, onToggleFavorite, onClose }: Props) {
  const header = (
    <DrawerHeader
      icon={icon}
      favorite={favorite}
      onToggleFavorite={() => onToggleFavorite(icon.id)}
      onClose={onClose}
    />
  )

  const [copied, setCopied] = useState<string | null>(null)
  // Manual variant override, scoped to one icon + artwork preference. Derived
  // during render rather than synced by an effect, so it can never outlive the
  // icon it was picked for — an effect runs a render too late, and that one
  // stale render blanked the whole app.
  const [override, setOverride] = useState<{ scope: string; variant: VariantKey } | null>(null)
  const scope = `${icon.id}:${preferDark}`
  // Drop a stale override the moment the icon or artwork preference changes, so
  // coming back to an icon later always starts from the global preference
  // instead of resurrecting a choice made earlier. Setting state during render
  // is React's supported way to reset on a prop change — it re-runs this
  // component before committing, and the condition is false on the second pass.
  if (override && override.scope !== scope) setOverride(null)

  const variant =
    override?.scope === scope && icon.variants.includes(override.variant)
      ? override.variant
      : pickVariant(icon, preferDark)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const bySize = filesFor(icon, variant)
  const hero = largestFile(icon, variant)

  async function run(label: string, fn: () => Promise<void>) {
    try {
      await fn()
      setCopied(label)
      setTimeout(() => setCopied((c) => (c === label ? null : c)), 1400)
    } catch {
      setCopied('failed')
      setTimeout(() => setCopied((c) => (c === 'failed' ? null : c)), 1400)
    }
  }

  // Only reachable if a manifest record has a variant with no files at all,
  // which build-manifest.mjs rejects. Render something closable rather than
  // dereferencing undefined.
  if (!hero) {
    return (
      <aside className="flex w-[340px] shrink-0 flex-col border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {header}
        <p className="p-4 text-xs text-zinc-500">No artwork available for this icon.</p>
      </aside>
    )
  }

  // The href stays for right-click "Save link as" (the untouched original); a click saves it trimmed.
  const save = (file: IconFile, kind: FileKind) => (e: React.MouseEvent) => {
    e.preventDefault()
    downloadFile(file, kind).catch(() => {})
  }

  const CopyButton = ({ label, onRun }: { label: string; onRun: () => Promise<void> }) => (
    <button
      type="button"
      onClick={() => run(label, onRun)}
      className="flex items-center gap-1.5 rounded-md border border-zinc-200 px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-300 dark:hover:bg-zinc-800"
    >
      {copied === label ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
      {label}
    </button>
  )

  return (
    <aside className="flex w-[340px] shrink-0 flex-col overflow-y-auto border-l border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      {header}

      <div className="checker m-4 grid h-40 place-items-center rounded-xl dark:bg-zinc-800/40">
        <img src={iconUrl(hero, 'svg')} alt={icon.name} className="size-24 object-contain" />
      </div>

      <div className="space-y-5 px-4 pb-6">
        {icon.variants.length > 1 && (
          <Field label="Variant">
            <div className="flex gap-1">
              {icon.variants.map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setOverride({ scope, variant: v })}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    variant === v
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900'
                      : 'border border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800'
                  }`}
                >
                  {VARIANT_LABEL[v]}
                </button>
              ))}
            </div>
          </Field>
        )}

        <Field label="Download">
          <div className="space-y-1.5">
            {icon.sizes.map((size) => {
              const file = bySize[`${size}` as `${IconSize}`]
              if (!file) return null
              return (
                <div
                  key={size}
                  className="flex items-center gap-2 rounded-md border border-zinc-200 px-2.5 py-1.5 dark:border-zinc-700"
                >
                  <span className="w-8 text-xs font-medium tabular-nums text-zinc-500">
                    {size}px
                  </span>
                  <div className="ml-auto flex gap-1.5">
                    <a
                      href={iconUrl(file, 'svg')}
                      download={rawName(file.stem, 'svg')}
                      onClick={save(file, 'svg')}
                      className="rounded bg-zinc-900 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
                    >
                      SVG
                    </a>
                    <a
                      href={iconUrl(file, 'png')}
                      download={rawName(file.stem, 'png')}
                      onClick={save(file, 'png')}
                      className="rounded bg-zinc-200 px-2 py-0.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100"
                    >
                      PNG
                    </a>
                    {file.hi5x && (
                      <a
                        href={iconUrl(file, 'png5x')}
                        download={rawName(file.stem, 'png5x')}
                        onClick={save(file, 'png5x')}
                        title="High-resolution PNG (5×)"
                        className="rounded bg-zinc-200 px-2 py-0.5 text-[11px] font-medium text-zinc-800 hover:bg-zinc-300 dark:bg-zinc-700 dark:text-zinc-100"
                      >
                        PNG @5x
                      </a>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </Field>

        <Field label="Customize">
          {/* Keyed by file so switching icon or variant starts from a clean slate. */}
          <IconCustomizer key={rawPath(hero, 'svg')} file={hero} />
        </Field>

        <Field label="Copy">
          <div className="flex flex-wrap gap-1.5">
            <CopyButton label="SVG source" onRun={() => copySvgSource(hero)} />
            <CopyButton label="Data URI" onRun={() => copyDataUri(hero)} />
            <CopyButton label="React" onRun={() => copyReactComponent(hero)} />
            <CopyButton label="Name" onRun={() => copyText(icon.name)} />
          </div>
          {copied === 'failed' && (
            <p className="mt-1.5 text-[11px] text-red-500">Copy failed — clipboard unavailable.</p>
          )}
        </Field>

        <Field label="Source path">
          <button
            type="button"
            onClick={() => run('path', () => copyText(`assets/aws-icons/${rawPath(hero, 'svg')}`))}
            title="Copy the path relative to the project root"
            className="flex w-full items-start gap-1.5 rounded-md bg-zinc-100 p-2 text-left font-mono text-[10px] leading-relaxed text-zinc-600 transition hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700"
          >
            {copied === 'path' ? (
              <Check className="mt-px size-3 shrink-0 text-emerald-500" />
            ) : (
              <Link2 className="mt-px size-3 shrink-0" />
            )}
            <span className="break-all">assets/aws-icons/{rawPath(hero, 'svg')}</span>
          </button>
        </Field>

        <Field label="Details">
          <dl className="space-y-1 text-xs text-zinc-500">
            <Row term="Slug" value={icon.slug} />
            {icon.service && <Row term="Service" value={icon.service} />}
            {icon.resource && <Row term="Resource" value={icon.resource} />}
            <Row term="Sizes" value={icon.sizes.join(', ')} />
            <Row term="Variants" value={icon.variants.map((v) => VARIANT_LABEL[v]).join(', ')} />
          </dl>
        </Field>
      </div>
    </aside>
  )
}

function DrawerHeader({
  icon,
  favorite,
  onToggleFavorite,
  onClose,
}: {
  icon: IconRecord
  favorite: boolean
  onToggleFavorite: () => void
  onClose: () => void
}) {
  return (
    <div className="flex items-start justify-between gap-2 border-b border-zinc-200 p-4 dark:border-zinc-800">
      <div className="min-w-0">
        <h2 className="truncate text-sm font-semibold" title={icon.name}>
          {icon.name}
        </h2>
        <p className="mt-0.5 truncate text-xs text-zinc-500">{icon.category}</p>
      </div>
      <div className="flex shrink-0 items-center gap-0.5">
        <FavoriteToggle
          name={icon.name}
          favorite={favorite}
          onClick={onToggleFavorite}
          className={`rounded-md p-1 hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
            favorite ? 'text-aws' : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200'
          }`}
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Close details"
          className="rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
        >
          <X className="size-4" />
        </button>
      </div>
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
        {label === 'Copy' && <Code className="size-3" />}
        {label}
      </h3>
      {children}
    </section>
  )
}

function Row({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-16 shrink-0 text-zinc-400">{term}</dt>
      <dd className="min-w-0 flex-1 break-words text-zinc-700 dark:text-zinc-300">{value}</dd>
    </div>
  )
}
