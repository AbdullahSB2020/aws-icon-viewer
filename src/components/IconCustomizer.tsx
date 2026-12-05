import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, RotateCcw } from 'lucide-react'
import type { IconFile } from '../types'
import { fetchSvgSource, saveBlob } from '../lib/download'
import {
  customizeSvg,
  hasBackground,
  isCustomized,
  NO_CUSTOMIZATION,
  svgDataUrl,
  svgToPng,
  type Customization,
  type Paint,
} from '../lib/customize'
import { trimSvg } from '../lib/trim'

const PRESETS: { name: string; from: string; to: string; angle: number }[] = [
  { name: 'Ocean', from: '#2563EB', to: '#A21CF2', angle: 180 },
  { name: 'Sunset', from: '#F97316', to: '#DB2777', angle: 135 },
  { name: 'Mint', from: '#10B981', to: '#0EA5E9', angle: 90 },
  { name: 'Mono', from: '#18181B', to: '#71717A', angle: 180 },
]

const PNG_SIZES = [256, 512, 1024, 2048]

const MODE_LABEL: Record<Paint['kind'], string> = {
  original: 'Original',
  solid: 'Solid',
  gradient: 'Gradient',
}

/** Transparent background + solid/gradient recolor, previewed live and exported as SVG or PNG. */
export function IconCustomizer({ file }: { file: IconFile }) {
  const [source, setSource] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [c, setC] = useState<Customization>(NO_CUSTOMIZATION)
  const [solid, setSolid] = useState('#2563EB')
  const [grad, setGrad] = useState(PRESETS[0])
  const [pngSize, setPngSize] = useState(1024)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    let live = true
    fetchSvgSource(file).then(
      (s) => live && setSource(s),
      (e: Error) => live && setError(e.message),
    )
    return () => {
      live = false
    }
  }, [file])

  const canStrip = useMemo(() => (source ? hasBackground(source) : false), [source])
  const result = useMemo(() => {
    if (!source) return null
    try {
      return customizeSvg(source, c)
    } catch (e) {
      return e as Error
    }
  }, [source, c])

  if (error) return <p className="text-xs text-red-500">Couldn't load SVG: {error}</p>
  if (!source || !result) return <p className="text-xs text-zinc-500">Loading…</p>
  if (result instanceof Error) return <p className="text-xs text-red-500">{result.message}</p>

  const setMode = (kind: Paint['kind']) =>
    setC((prev) => ({
      ...prev,
      paint: kind === 'solid' ? { kind, color: solid } : kind === 'gradient' ? { kind, ...grad } : { kind },
    }))
  const updateSolid = (color: string) => {
    setSolid(color)
    setC((prev) => ({ ...prev, paint: { kind: 'solid', color } }))
  }
  const updateGrad = (patch: Partial<typeof grad>) => {
    const next = { ...grad, ...patch }
    setGrad(next)
    setC((prev) => ({ ...prev, paint: { kind: 'gradient', from: next.from, to: next.to, angle: next.angle } }))
  }

  const baseName = `${file.stem}-custom`
  // Downloads are cropped to the artwork, so the PNG's long side is the artwork, not the icon's margin.
  const downloadSvg = async () => saveBlob(new Blob([await trimSvg(result)], { type: 'image/svg+xml' }), `${baseName}.svg`)
  const downloadPng = async () => saveBlob(await svgToPng(await trimSvg(result), pngSize), `${baseName}-${pngSize}.png`)
  const copySvg = async () => {
    await navigator.clipboard.writeText(result)
    setCopied(true)
    setTimeout(() => setCopied(false), 1400)
  }

  const btn =
    'rounded-md border border-zinc-200 px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800'
  const btnOn = 'rounded-md bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white dark:bg-zinc-100 dark:text-zinc-900'

  return (
    <div className="space-y-3">
      <div className="checker grid h-32 place-items-center rounded-xl dark:bg-zinc-800/40">
        <img src={svgDataUrl(result)} alt="Customized preview" className="size-24 object-contain" />
      </div>

      <label
        className={`flex items-center gap-2 text-xs ${canStrip ? 'text-zinc-700 dark:text-zinc-300' : 'text-zinc-400'}`}
        title={canStrip ? undefined : 'This icon has no background tile'}
      >
        <input
          type="checkbox"
          checked={c.transparent}
          disabled={!canStrip}
          onChange={(e) => setC((prev) => ({ ...prev, transparent: e.target.checked }))}
          className="accent-zinc-900 dark:accent-zinc-100"
        />
        Transparent background
        {!canStrip && <span className="text-[11px]">(already transparent)</span>}
      </label>

      <div className="flex gap-1">
        {(Object.keys(MODE_LABEL) as Paint['kind'][]).map((k) => (
          <button key={k} type="button" onClick={() => setMode(k)} className={c.paint.kind === k ? btnOn : btn}>
            {MODE_LABEL[k]}
          </button>
        ))}
      </div>

      {c.paint.kind === 'solid' && (
        <ColorInput label="Color" value={solid} onChange={updateSolid} />
      )}

      {c.paint.kind === 'gradient' && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => (
              <button
                key={p.name}
                type="button"
                onClick={() => updateGrad(p)}
                title={p.name}
                aria-label={`${p.name} preset`}
                className="size-6 rounded-full ring-1 ring-zinc-300 transition hover:scale-110 dark:ring-zinc-600"
                style={{ background: `linear-gradient(${p.angle}deg, ${p.from}, ${p.to})` }}
              />
            ))}
          </div>
          <div className="flex gap-3">
            <ColorInput label="From" value={grad.from} onChange={(from) => updateGrad({ from })} />
            <ColorInput label="To" value={grad.to} onChange={(to) => updateGrad({ to })} />
          </div>
          <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <span className="w-10">Angle</span>
            <input
              type="range"
              min={0}
              max={359}
              value={grad.angle}
              onChange={(e) => updateGrad({ angle: Number(e.target.value) })}
              className="flex-1 accent-zinc-900 dark:accent-zinc-100"
            />
            <span className="w-9 text-right tabular-nums">{grad.angle}°</span>
          </label>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={downloadSvg}
          className="rounded bg-zinc-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900"
        >
          SVG
        </button>
        <div className="flex overflow-hidden rounded bg-zinc-200 text-[11px] font-medium text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100">
          <button type="button" onClick={downloadPng} className="px-2 py-1 hover:bg-zinc-300 dark:hover:bg-zinc-600">
            PNG
          </button>
          <select
            value={pngSize}
            onChange={(e) => setPngSize(Number(e.target.value))}
            aria-label="PNG size"
            className="border-l border-zinc-300 bg-transparent px-1 dark:border-zinc-600"
          >
            {PNG_SIZES.map((s) => (
              <option key={s} value={s}>
                {s}px
              </option>
            ))}
          </select>
        </div>
        <button type="button" onClick={copySvg} className={`flex items-center gap-1 ${btn}`}>
          {copied ? <Check className="size-3.5 text-emerald-500" /> : <Copy className="size-3.5" />}
          Copy SVG
        </button>
        {isCustomized(c) && (
          <button
            type="button"
            onClick={() => setC(NO_CUSTOMIZATION)}
            title="Reset"
            aria-label="Reset customization"
            className="ml-auto rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800"
          >
            <RotateCcw className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  )
}

function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400">
      {label}
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-6 w-8 cursor-pointer rounded border border-zinc-200 bg-transparent dark:border-zinc-700"
      />
      <span className="font-mono text-[10px] uppercase">{value}</span>
    </label>
  )
}
