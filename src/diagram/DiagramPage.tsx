import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  Globe,
  Link2,
  MousePointer2,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  SquareDashed,
  Trash2,
  Undo2,
} from 'lucide-react'
import type { FileKind, IconRecord } from '../types'
import type { DiagramSpec, GroupStyle, NodeShape, NodeSpec, Placement } from './spec'
import { normEdge } from './spec'
import { findIcon, GROUP_LOOK, iconRefFor, loadIconData, shortName } from './icons'
import {
  bodyBox,
  freeformLayout,
  hasFreeform,
  ICON,
  iconSize,
  layoutDiagram,
  measureNode,
  positionsFrom,
  type Box,
  type Layout,
} from './layout'
import { frame, MARGIN, pillLook, renderSvg, type Guide, type Handle, type IconData, type Selection } from './render'
import {
  addEdge,
  addNode,
  cropSpec,
  descendants,
  moveInto,
  nodesUnder,
  outermost,
  parentMap,
  regroup,
  removeEdge,
  removeGroup,
  removeNode,
  takeOut,
  uniqueId,
  updateEdge,
  updateGroup,
  updateNode,
  wrapInGroup,
  type Pt,
} from './edit'
import { IconPicker } from './IconPicker'
import { downloadFile } from '../lib/download'
import { resolveFile } from '../lib/urls'

const modules = import.meta.glob<DiagramSpec>('./specs/*.json', { eager: true, import: 'default' })
const SPECS = Object.entries(modules)
  .map(([path, spec]) => ({ slug: path.split('/').pop()!.replace(/\.json$/, ''), spec }))
  .sort((a, b) => a.slug.localeCompare(b.slug))

const THEME_KEY = 'aws-icons:theme'
const SIDEBAR_KEY = 'aws-icons:sidebar'
const GRID = 8
const MIN_X = 40
const MIN_Y = 40
/** How close (in screen pixels) an edge or centre has to come to another before it lines up with it. */
const ALIGN_PX = 6

const snap = (v: number) => Math.round(v / GRID) * GRID
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

type Mods = { alt: boolean; shift: boolean; mod: boolean }
type Overlay = { guides?: Guide[]; drop?: string | null; lifted?: string[]; measure?: boolean }

function union(boxes: Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x))
  const y = Math.min(...boxes.map((b) => b.y))
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }
}

/**
 * Nudges a moving box so its edges or centre line up with the nearest other box within `tol`, and returns the
 * guide lines to draw for every alignment that holds after the nudge.
 */
function align(m: Box, dx: number, dy: number, targets: Box[], tol: number, axes = { x: true, y: true }) {
  const xs = (b: Box) => [b.x, b.x + b.w / 2, b.x + b.w]
  const ys = (b: Box) => [b.y, b.y + b.h / 2, b.y + b.h]
  const best = (get: (b: Box) => number[], moved: Box) => {
    let pick: number | null = null
    for (const t of targets)
      for (const a of get(moved))
        for (const b of get(t)) if (Math.abs(b - a) < tol && (pick === null || Math.abs(b - a) < Math.abs(pick))) pick = b - a
    return pick
  }
  const shifted = { ...m, x: m.x + dx, y: m.y + dy }
  const sx = axes.x ? best(xs, shifted) : null
  const sy = axes.y ? best(ys, shifted) : null
  if (sx !== null) dx += sx
  if (sy !== null) dy += sy
  const at = { ...m, x: m.x + dx, y: m.y + dy }
  const guides: Guide[] = []
  if (sx !== null) {
    for (const a of xs(at)) {
      const hits = targets.filter((t) => xs(t).some((b) => Math.abs(b - a) < 0.5))
      if (!hits.length) continue
      const all = [at, ...hits]
      guides.push({ x1: a, x2: a, y1: Math.min(...all.map((b) => b.y)) - 8, y2: Math.max(...all.map((b) => b.y + b.h)) + 8 })
    }
  }
  if (sy !== null) {
    for (const a of ys(at)) {
      const hits = targets.filter((t) => ys(t).some((b) => Math.abs(b - a) < 0.5))
      if (!hits.length) continue
      const all = [at, ...hits]
      guides.push({ y1: a, y2: a, x1: Math.min(...all.map((b) => b.x)) - 8, x2: Math.max(...all.map((b) => b.x + b.w)) + 8 })
    }
  }
  return { dx, dy, guides }
}
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)

export default function DiagramPage() {
  const [slug, setSlug] = useState(() => {
    const d = new URLSearchParams(location.search).get('d')
    return SPECS.some((s) => s.slug === d) ? d! : SPECS[0]?.slug
  })
  const [sidebarOpen, setSidebarOpen] = useState(() => localStorage.getItem(SIDEBAR_KEY) !== '0')

  useEffect(() => {
    const saved = localStorage.getItem(THEME_KEY)
    const dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches
    document.documentElement.classList.toggle('dark', dark)
  }, [])

  useEffect(() => {
    localStorage.setItem(SIDEBAR_KEY, sidebarOpen ? '1' : '0')
  }, [sidebarOpen])

  const pick = (s: string) => {
    setSlug(s)
    history.replaceState(null, '', `?d=${encodeURIComponent(s)}`)
  }

  const current = SPECS.find((s) => s.slug === slug)
  const SidebarIcon = sidebarOpen ? PanelLeftClose : PanelLeftOpen

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex items-center gap-4 border-b border-zinc-200 px-4 py-3 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => setSidebarOpen((o) => !o)}
          aria-label={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          aria-pressed={sidebarOpen}
          title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
          className="-ml-1.5 rounded-md p-1.5 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <SidebarIcon className="size-4" />
        </button>
        <a
          href="/"
          className="flex items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
        >
          <ArrowLeft className="size-4" /> Icons
        </a>
        <h1 className="text-sm font-semibold">Diagrams</h1>
        <span className="text-xs text-zinc-500">
          Specs live in <code>src/diagram/specs/*.json</code>
        </span>
      </header>

      <div className="flex min-h-0 flex-1">
        <div
          inert={!sidebarOpen}
          className={`flex shrink-0 overflow-hidden transition-[width] duration-300 ease-in-out motion-reduce:transition-none ${
            sidebarOpen ? 'w-60' : 'w-0'
          }`}
        >
          <nav className="w-60 shrink-0 space-y-0.5 overflow-y-auto border-r border-zinc-200 p-3 text-sm dark:border-zinc-800">
            {SPECS.map((s) => (
              <button
                key={s.slug}
                type="button"
                onClick={() => pick(s.slug)}
                dir="auto"
                className={`block w-full truncate rounded-md px-2 py-1.5 text-left ${
                  s.slug === slug
                    ? 'bg-aws text-white'
                    : 'text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800'
                }`}
              >
                {s.spec.title ?? s.slug}
              </button>
            ))}
            {!SPECS.length && <p className="px-2 text-zinc-500">No specs yet.</p>}
          </nav>
        </div>

        {current && <DiagramView key={current.slug} slug={current.slug} initial={current.spec} />}
      </div>
    </div>
  )
}

function iconRefs(spec: DiagramSpec): string[] {
  const refs = new Set<string>()
  for (const n of spec.nodes ?? []) if (n.icon) refs.add(n.icon)
  for (const g of spec.groups ?? []) {
    const r = g.icon ?? GROUP_LOOK[g.style ?? 'generic'].icon
    if (r) refs.add(r)
  }
  return [...refs]
}

type Picker = { kind: 'add' } | { kind: 'replace'; id: string } | null

function DiagramView({ slug, initial }: { slug: string; initial: DiagramSpec }) {
  const draftKey = `aws-icons:diagram:${slug}`

  // ---- document state (with undo/redo and a localStorage draft so a refresh never loses edits)
  const [spec, setSpecState] = useState<DiagramSpec>(() => {
    try {
      const saved = localStorage.getItem(draftKey)
      if (saved) return JSON.parse(saved) as DiagramSpec
    } catch {
      /* fall through to the file's version */
    }
    return initial
  })
  const [baseline, setBaseline] = useState(() => JSON.stringify(initial))
  const specRef = useRef(spec)
  const undoStack = useRef<DiagramSpec[]>([])
  const redoStack = useRef<DiagramSpec[]>([])
  const [hist, setHist] = useState({ undo: 0, redo: 0 })
  const dirty = JSON.stringify(spec) !== baseline

  const setSpec = (s: DiagramSpec) => {
    specRef.current = s
    setSpecState(s)
  }
  const syncHist = () => setHist({ undo: undoStack.current.length, redo: redoStack.current.length })
  const record = (before: DiagramSpec) => {
    undoStack.current.push(before)
    if (undoStack.current.length > 100) undoStack.current.shift()
    redoStack.current = []
    syncHist()
  }
  const commit = (next: DiagramSpec) => {
    record(specRef.current)
    setSpec(next)
  }
  const undo = () => {
    const prev = undoStack.current.pop()
    if (!prev) return
    redoStack.current.push(specRef.current)
    setSpec(prev)
    clearSel()
    syncHist()
  }
  const redo = () => {
    const next = redoStack.current.pop()
    if (!next) return
    undoStack.current.push(specRef.current)
    setSpec(next)
    clearSel()
    syncHist()
  }

  useEffect(() => {
    try {
      if (dirty) localStorage.setItem(draftKey, JSON.stringify(spec))
      else localStorage.removeItem(draftKey)
    } catch {
      /* storage unavailable */
    }
  }, [spec, dirty, draftKey])

  // ---- view options
  const [theme, setTheme] = useState<'dark' | 'light'>(initial.theme ?? 'dark')
  const [labels, setLabels] = useState(initial.labels !== false)
  const [transparent, setTransparent] = useState(initial.background === 'transparent')
  const [format, setFormat] = useState<'svg' | 'png'>('png')
  const [scale, setScale] = useState(3)
  const [fit, setFit] = useState(true)
  const [copied, setCopied] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  // ---- editor state
  const [edit, setEdit] = useState(false)
  const [tool, setTool] = useState<'select' | 'connect'>('select')
  const [sel, setSel] = useState<Selection>(null)
  /** Everything else shift-clicked alongside `sel`, so several things can be wrapped in one box. */
  const [more, setMore] = useState<string[]>([])
  const [connectFrom, setConnectFrom] = useState<string | null>(null)
  const [picker, setPicker] = useState<Picker>(null)
  const [iconKind, setIconKind] = useState<FileKind>('svg')
  const [withContents, setWithContents] = useState(false)
  /** Selection exports leave the canvas colour out by default, so they drop cleanly onto any whiteboard. */
  const [cropClear, setCropClear] = useState(true)
  const [cropCopied, setCropCopied] = useState(false)
  const [draft, setDraft] = useState<string | null>(null)
  const [draftError, setDraftError] = useState<string | null>(null)
  const editBefore = useRef<DiagramSpec | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const layoutRef = useRef<Layout | null>(null)
  /** Screen pixels per diagram unit, measured after each render (handles and guides are sized with it). */
  const [zoom, setZoom] = useState(1)
  /** While a drag is in progress the canvas keeps its zoom and left edge, so nothing slides under the cursor. */
  const [frozen, setFrozen] = useState<{ scale: number; left: number } | null>(null)
  const [overlay, setOverlay] = useState<Overlay>({})
  const [tick, setTick] = useState(0)

  const effective = useMemo<DiagramSpec>(
    () => ({ ...spec, theme, labels, background: transparent ? 'transparent' : 'solid' }),
    [spec, theme, labels, transparent],
  )

  const clearSel = () => {
    setSel(null)
    setMore([])
  }
  const kindOf = (id: string): 'node' | 'group' =>
    (specRef.current.groups ?? []).some((g) => g.id === id) ? 'group' : 'node'
  /** Every node and box selected, the one the side panel is showing first. */
  const selectedIds = useMemo(
    () => (sel && sel.kind !== 'edge' ? [sel.id, ...more.filter((id) => id !== sel.id)] : []),
    [sel, more],
  )

  // ---- icon artwork
  const [data, setData] = useState<IconData>(new Map())
  const [missing, setMissing] = useState<string[]>([])
  const refsKey = iconRefs(spec).join('|')
  useEffect(() => {
    let dead = false
    ;(async () => {
      const next: IconData = new Map()
      const gone: string[] = []
      await Promise.all(
        refsKey
          .split('|')
          .filter(Boolean)
          .map(async (ref) => {
            const rec = findIcon(ref)
            const uri = rec ? await loadIconData(rec, theme === 'dark') : null
            next.set(ref, uri)
            if (!uri) gone.push(`icon not found: "${ref}"`)
          }),
      )
      if (!dead) {
        setData(next)
        setMissing(gone)
      }
    })()
    return () => {
      dead = true
    }
  }, [refsKey, theme])

  // ---- layout: ELK until every node has a saved position, then computed directly
  const freeform = hasFreeform(effective)
  const [auto, setAuto] = useState<Layout | null>(null)
  useEffect(() => {
    if (freeform) return
    let dead = false
    layoutDiagram(effective)
      .then((l) => {
        if (dead) return
        setAuto(l)
        setError(null)
      })
      .catch((e) => !dead && setError(String(e?.message ?? e)))
    return () => {
      dead = true
    }
  }, [effective, freeform])
  const layout = useMemo(() => (freeform ? freeformLayout(effective) : auto), [freeform, effective, auto])
  layoutRef.current = layout

  const shownSel: Selection = useMemo(() => {
    if (tool === 'connect' && connectFrom) {
      return { kind: (spec.groups ?? []).some((g) => g.id === connectFrom) ? 'group' : 'node', id: connectFrom }
    }
    return sel
  }, [tool, connectFrom, sel, spec.groups])

  const svg = useMemo(
    () =>
      layout
        ? renderSvg(layout, effective, data, {
            interactive: edit,
            pick: !edit,
            selection: shownSel,
            marked: more,
            zoom: frozen?.scale ?? zoom,
            handles: edit && tool === 'select',
            ...overlay,
          })
        : '',
    [layout, effective, data, edit, shownSel, more, zoom, frozen, tool, overlay],
  )

  /** The editor canvas's width in diagram units — used to hold its on-screen size steady mid-drag. */
  const canvasW = layout ? frame(layout, effective, edit).W : 0

  // ---- pointer editing

  const metrics = () => {
    const el = stageRef.current?.querySelector('svg')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return { r, scale: r.width / el.viewBox.baseVal.width }
  }

  const withView = (s: DiagramSpec): DiagramSpec => ({ ...s, theme, labels, background: transparent ? 'transparent' : 'solid' })
  const laid = (s: DiagramSpec) => freeformLayout(withView(s))

  /** The spec with every node pinned to its current auto-layout position (first edit only). */
  const pinned = (): DiagramSpec | null => {
    const s = specRef.current
    if (hasFreeform(s)) return s
    const l = layoutRef.current
    if (!l) return null
    // Pin everything exactly where the auto layout drew it, so the first drag doesn't shift the whole diagram.
    const shift = Math.round(frame(l, withView(s), true).ox - MARGIN)
    const positions = positionsFrom(l, 0)
    for (const p of Object.values(positions)) p.x += shift
    return { ...s, positions }
  }

  /**
   * Follows the pointer from a press until release: reports how far it has travelled in diagram units (once per
   * frame), keeps the cursor fixed, scrolls when the pointer nears the edge, and lets Escape put everything back.
   */
  const follow = (
    e: React.PointerEvent,
    cursor: string,
    h: {
      move: (d: Pt, at: Pt, mods: Mods, scale: number) => void
      done: (moved: boolean) => void
      cancel: () => void
    },
  ) => {
    const m = metrics()
    const stage = stageRef.current
    const scroller = scrollRef.current
    if (!m || !stage || !scroller) return
    const scale = m.scale
    const at = (cx: number, cy: number): Pt => {
      const r = stageRef.current?.querySelector('svg')?.getBoundingClientRect() ?? m.r
      return { x: (cx - r.left) / scale, y: (cy - r.top) / scale }
    }
    const p0 = at(e.clientX, e.clientY)
    const sx = e.clientX
    const sy = e.clientY
    let cx = sx
    let cy = sy
    let mods: Mods = { alt: e.altKey, shift: e.shiftKey, mod: e.metaKey || e.ctrlKey }
    let moved = false
    let ended = false
    let raf = 0
    let loop = 0
    const root = document.documentElement
    root.dataset.dragCursor = ''
    root.style.setProperty('--drag-cursor', cursor)

    const run = () => {
      raf = 0
      if (!moved || ended) return
      const p = at(cx, cy)
      h.move({ x: p.x - p0.x, y: p.y - p0.y }, p, mods, scale)
    }
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(run)
    }
    const scroll = () => {
      if (ended) return
      if (moved) {
        const b = scroller.getBoundingClientRect()
        const edge = 48
        const speed = (p: number, lo: number, hi: number) =>
          p < lo + edge ? -Math.min(18, Math.ceil((lo + edge - p) / 3)) : p > hi - edge ? Math.min(18, Math.ceil((p - hi + edge) / 3)) : 0
        const vx = speed(cx, b.left, b.right)
        const vy = speed(cy, b.top, b.bottom)
        if (vx || vy) {
          const [l, t] = [scroller.scrollLeft, scroller.scrollTop]
          scroller.scrollBy(vx, vy)
          if (scroller.scrollLeft !== l || scroller.scrollTop !== t) run()
        }
      }
      loop = requestAnimationFrame(scroll)
    }
    loop = requestAnimationFrame(scroll)

    const onMove = (ev: PointerEvent) => {
      cx = ev.clientX
      cy = ev.clientY
      mods = { alt: ev.altKey, shift: ev.shiftKey, mod: ev.metaKey || ev.ctrlKey }
      if (!moved) {
        if (Math.hypot(cx - sx, cy - sy) < 3) return
        moved = true
        const pad = parseFloat(getComputedStyle(scroller).paddingLeft) || 0
        setFrozen({ scale, left: stage.offsetLeft - pad })
      }
      schedule()
    }
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        ev.preventDefault()
        ev.stopPropagation()
        stop()
        h.cancel()
        return
      }
      const next = { alt: ev.altKey, shift: ev.shiftKey, mod: ev.metaKey || ev.ctrlKey }
      if (next.alt !== mods.alt || next.shift !== mods.shift || next.mod !== mods.mod) {
        mods = next
        schedule()
      }
    }
    const stop = () => {
      ended = true
      cancelAnimationFrame(raf)
      cancelAnimationFrame(loop)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('keyup', onKey, true)
      delete root.dataset.dragCursor
      root.style.removeProperty('--drag-cursor')
      setFrozen(null)
      setOverlay({})
    }
    const onUp = () => {
      cancelAnimationFrame(raf)
      if (moved) run()
      stop()
      h.done(moved)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('keyup', onKey, true)
  }

  /** How far left/up things may go before the canvas would have to grow that way (which shifts everything). */
  const floorOf = (l: Layout) => ({ x: Math.min(l.free?.minX ?? 0, 8), y: Math.min(l.free?.minY ?? 0, 8) })

  const startDrag = (e: React.PointerEvent, items: { kind: 'node' | 'group'; id: string }[]) => {
    const base = pinned()
    if (!base) return
    const L0 = laid(base)
    const groupIds = new Set((base.groups ?? []).map((g) => g.id))
    const roots = outermost(base, items.map((it) => it.id))
    const ids = [...new Set(roots.flatMap((r) => (groupIds.has(r) ? nodesUnder(base, r) : [r])))]
    if (!ids.length) return
    const carried = new Set([...roots, ...roots.flatMap((r) => (groupIds.has(r) ? descendants(base, r) : []))])
    const parent = parentMap(base)
    const holders = new Set<string>()
    for (const r of roots) for (let p = parent.get(r), i = 0; p && i < 20; p = parent.get(p), i++) holders.add(p)

    const start: Record<string, Pt> = {}
    for (const i of ids) start[i] = base.positions![i]
    const boxOf = (id: string): Box | undefined =>
      groupIds.has(id) ? L0.groups.find((g) => g.spec.id === id) : (() => {
        const n = L0.nodes.find((x) => x.spec.id === id)
        return n && bodyBox(n)
      })()
    const moving = union(roots.map(boxOf).filter((b): b is Box => !!b))
    // Line up with anything that stays put; boxes that hold the dragged items resize with them, so skip those.
    const targets: Box[] = [
      ...L0.nodes.filter((n) => !carried.has(n.spec.id)).map(bodyBox),
      ...L0.groups.filter((g) => !carried.has(g.spec.id) && !holders.has(g.spec.id)),
    ]
    // Boxes the items can be dropped into: innermost first.
    const drops = L0.groups
      .filter((g) => !carried.has(g.spec.id))
      .sort((a, b) => b.depth - a.depth || a.w * a.h - b.w * b.h)
    const f0 = frame(L0, withView(base), true)
    const floor = floorOf(L0)
    const before = specRef.current

    const build = (dx: number, dy: number, target: string | null | undefined) => {
      const positions = { ...base.positions }
      for (const i of ids) positions[i] = { x: start[i].x + dx, y: start[i].y + dy }
      const next = { ...base, positions }
      const moved = target === undefined ? null : regroup(next, roots, target)
      return { next: moved ?? next, regrouped: !!moved && moved !== next }
    }

    follow(e, 'grabbing', {
      move: (d, p, mods, scale) => {
        let dx = d.x
        let dy = d.y
        if (mods.shift) {
          if (Math.abs(dx) > Math.abs(dy)) dy = 0
          else dx = 0
        }
        let guides: Guide[] = []
        if (!mods.alt) {
          const a = align(moving, dx, dy, targets, ALIGN_PX / scale, { x: !mods.shift || dx !== 0, y: !mods.shift || dy !== 0 })
          dx = a.dx
          dy = a.dy
          guides = a.guides
        }
        dx = Math.round(dx)
        dy = Math.round(dy)
        // Hold ⌘/Ctrl to move without changing which box things belong to.
        const P = { x: p.x - f0.ox, y: p.y - f0.oy }
        const target = mods.mod
          ? undefined
          : (drops.find((g) => P.x >= g.x && P.x <= g.x + g.w && P.y >= g.y && P.y <= g.y + g.h)?.spec.id ?? null)
        let r = build(dx, dy, target)
        const L = laid(r.next)
        const fx = Math.max(0, floor.x - (L.free?.minX ?? 0))
        const fy = Math.max(0, floor.y - (L.free?.minY ?? 0))
        if (fx || fy) {
          r = build(dx + fx, dy + fy, target)
          guides = guides.filter((g) => (g.x1 === g.x2 ? !fx : !fy))
        }
        setSpec(r.next)
        setOverlay({ guides, lifted: roots, drop: r.regrouped && target ? target : null })
      },
      done: (moved) => {
        if (moved) record(before)
      },
      cancel: () => setSpec(before),
    })
  }

  /** Resizes a box (extra room around its contents), an icon (its artwork) or a card (its width). */
  const startResize = (e: React.PointerEvent, kind: 'node' | 'group', id: string, dir: Handle) => {
    const base = pinned()
    if (!base) return
    const L0 = laid(base)
    const floor = floorOf(L0)
    const before = specRef.current
    const cursor = getComputedStyle(e.target as Element).cursor || 'default'
    const east = dir.includes('e')
    const west = dir.includes('w')
    const south = dir.includes('s')
    const north = dir.includes('n')
    const q = (v: number, mods: Mods) => (mods.alt ? Math.round(v) : Math.round(v / 4) * 4)
    let move: (d: Pt, mods: Mods) => DiagramSpec | null = () => null

    if (kind === 'group') {
      const g = (base.groups ?? []).find((x) => x.id === id)
      if (!g) return
      const p0 = { top: 0, right: 0, bottom: 0, left: 0, ...g.pad }
      move = (d, mods) => {
        const pad = { ...p0 }
        if (east) pad.right = Math.max(0, q(p0.right + d.x, mods))
        if (west) pad.left = Math.max(0, q(p0.left - d.x, mods))
        if (south) pad.bottom = Math.max(0, q(p0.bottom + d.y, mods))
        if (north) pad.top = Math.max(0, q(p0.top - d.y, mods))
        const tidy = (p: typeof pad) => {
          const out = Object.fromEntries(Object.entries(p).filter(([, v]) => v > 0))
          return Object.keys(out).length ? out : undefined
        }
        let next = updateGroup(base, id, { pad: tidy(pad) })
        const L = laid(next)
        const fx = Math.max(0, floor.x - (L.free?.minX ?? 0))
        const fy = Math.max(0, floor.y - (L.free?.minY ?? 0))
        if (fx || fy) {
          pad.left = Math.max(0, pad.left - fx)
          pad.top = Math.max(0, pad.top - fy)
          next = updateGroup(base, id, { pad: tidy(pad) })
        }
        return next
      }
    } else {
      const n0 = L0.nodes.find((n) => n.spec.id === id)
      if (!n0) return
      const labelsOn = labels
      const card = n0.spec.shape === 'card'
      const s0 = card ? n0.w : iconSize(n0.spec)
      move = (d, mods) => {
        let patch: Partial<NodeSpec>
        if (card) {
          const w = clamp(q(s0 + (east ? d.x : -d.x), mods), 120, 480)
          patch = { width: w === 176 ? undefined : w }
        } else {
          // Corners scale the icon evenly: follow whichever way the pointer moved further along the diagonal.
          const grow = ((east ? d.x : -d.x) + (south ? d.y : -d.y)) / 2
          const size = clamp(q(s0 + grow, mods), 24, 256)
          patch = { size: size === ICON ? undefined : size }
        }
        const m = measureNode({ ...n0.spec, ...patch }, labelsOn)
        // Keep the opposite side (or corner) where it was.
        const x = west ? n0.x + n0.w - m.w : card ? n0.x : n0.x + (n0.w - m.w) / 2
        const y = north ? n0.y + n0.h - m.h : n0.y
        const pos = { x: Math.max(Math.round(x), floor.x), y: Math.max(Math.round(y), floor.y) }
        const next = updateNode(base, id, patch)
        return { ...next, positions: { ...next.positions, [id]: pos } }
      }
    }

    follow(e, cursor, {
      move: (d, _p, mods) => {
        const next = move(d, mods)
        if (!next) return
        setSpec(next)
        setOverlay({ measure: true })
      },
      done: (moved) => {
        if (moved) record(before)
      },
      cancel: () => setSpec(before),
    })
  }

  /** Arrow keys move the selection a pixel at a time (ten with Shift). */
  const nudge = (dx: number, dy: number) => {
    const base = pinned()
    if (!base || !selectedIds.length) return
    const groupIds = new Set((base.groups ?? []).map((g) => g.id))
    const ids = [...new Set(selectedIds.flatMap((r) => (groupIds.has(r) ? nodesUnder(base, r) : [r])))]
    const L0 = laid(base)
    const floor = floorOf(L0)
    const shifted = (ddx: number, ddy: number) => {
      const positions = { ...base.positions }
      for (const i of ids) positions[i] = { x: positions[i].x + ddx, y: positions[i].y + ddy }
      return { ...base, positions }
    }
    const L = laid(shifted(dx, dy))
    commit(shifted(dx + Math.max(0, floor.x - (L.free?.minX ?? 0)), dy + Math.max(0, floor.y - (L.free?.minY ?? 0))))
  }

  // Track the canvas zoom so handles and outlines stay the same size on screen.
  useLayoutEffect(() => {
    if (frozen) return
    const m = metrics()
    if (m && Math.abs(m.scale - zoom) > 0.005) setZoom(m.scale)
  })
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setTick((t) => t + 1))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  void tick

  const onStageDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const handle = edit && tool === 'select' ? (e.target as Element).closest('[data-handle]') : null
    if (handle) {
      const id = handle.getAttribute('data-for')!
      const kind = handle.getAttribute('data-kind') as 'node' | 'group'
      setSel({ kind, id })
      setMore([])
      startResize(e, kind, id, handle.getAttribute('data-handle') as Handle)
      return
    }
    const el = (e.target as Element).closest('[data-node],[data-group],[data-edge]')
    if (!edit) {
      const k = el?.hasAttribute('data-node') ? 'node' : el?.hasAttribute('data-group') ? 'group' : null
      setSel(k && el ? { kind: k, id: el.getAttribute(k === 'node' ? 'data-node' : 'data-group')! } : null)
      return
    }
    if (!el) {
      clearSel()
      setConnectFrom(null)
      return
    }
    if (el.hasAttribute('data-edge')) {
      setSel({ kind: 'edge', id: Number(el.getAttribute('data-edge')) })
      return
    }
    const kind = el.hasAttribute('data-node') ? 'node' : 'group'
    const id = el.getAttribute(kind === 'node' ? 'data-node' : 'data-group')!
    if (tool === 'connect') {
      if (!connectFrom) setConnectFrom(id)
      else if (connectFrom !== id) {
        commit(addEdge(specRef.current, connectFrom, id))
        setConnectFrom(null)
      }
      return
    }
    const picked = selectedIds
    if (e.shiftKey) {
      // Shift-click adds to the selection (or takes something out of it) instead of starting a drag.
      if (!picked.includes(id)) {
        if (picked.length) setMore([...more, id])
        else setSel({ kind, id })
      } else if (picked[0] === id) {
        const [next, ...rest] = more
        setSel(next ? { kind: kindOf(next), id: next } : null)
        setMore(rest)
      } else setMore(more.filter((x) => x !== id))
      return
    }
    if (picked.includes(id)) {
      startDrag(e, picked.map((x) => ({ kind: kindOf(x), id: x })))
      return
    }
    setSel({ kind, id })
    setMore([])
    startDrag(e, [{ kind, id }])
  }

  // ---- actions
  /** Drops a new node near the middle of the visible canvas and selects it. */
  const addAtCenter = (node: Omit<NodeSpec, 'id'>) => {
    const base = pinned()
    if (!base) return
    let p: Pt = { x: 160, y: 160 }
    const m = metrics()
    const box = scrollRef.current?.getBoundingClientRect()
    if (m && box && layoutRef.current) {
      const f = frame(layoutRef.current, effective, true)
      p = {
        x: snap(Math.max(MIN_X, (box.left + box.width / 2 - m.r.left) / m.scale - f.ox - 40)),
        y: snap(Math.max(MIN_Y, (box.top + box.height / 2 - m.r.top) / m.scale - f.oy - 40)),
      }
    }
    const taken = Object.values(base.positions ?? {})
    while (taken.some((q) => Math.abs(q.x - p.x) < 24 && Math.abs(q.y - p.y) < 24)) p = { x: p.x + 24, y: p.y + 24 }
    const id = uniqueId(base, 'n')
    record(specRef.current)
    setSpec(addNode(base, { id, ...node }, p))
    setSel({ kind: 'node', id })
  }

  const addIcon = (rec: IconRecord) => addAtCenter({ icon: iconRefFor(rec), label: shortName(rec) })
  const addPlacement = () => addAtCenter({ shape: 'placement', placement: 'regional' })

  const pickIcon = (rec: IconRecord) => {
    if (picker?.kind === 'replace') commit(updateNode(specRef.current, picker.id, { icon: iconRefFor(rec) }))
    else addIcon(rec)
    setPicker(null)
  }

  const deleteSel = () => {
    if (!sel) return
    const s = specRef.current
    if (sel.kind === 'edge') commit(removeEdge(s, sel.id))
    else commit(selectedIds.reduce((next, id) => (kindOf(id) === 'node' ? removeNode(next, id) : removeGroup(next, id)), s))
    clearSel()
  }

  /** Wraps everything selected in a new box, ready for a title. */
  const makeBox = () => {
    if (!selectedIds.length) return
    const id = uniqueId(specRef.current, 'box')
    commit(wrapInGroup(specRef.current, selectedIds, { id, style: 'generic' }))
    setSel({ kind: 'group', id })
    setMore([])
  }

  const autoLayout = () => {
    const { positions: _unused, ...rest } = specRef.current
    void _unused
    commit(rest)
    clearSel()
  }

  const beginEdit = () => {
    editBefore.current = specRef.current
  }
  const endEdit = () => {
    const before = editBefore.current
    editBefore.current = null
    if (before && before !== specRef.current) record(before)
  }

  const keys = useRef<(e: KeyboardEvent) => void>(undefined)
  keys.current = (e) => {
    if ((e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) return
    const mod = e.metaKey || e.ctrlKey
    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault()
      if (e.shiftKey) redo()
      else undo()
    } else if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault()
      redo()
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel) {
      e.preventDefault()
      deleteSel()
    } else if (!mod && !e.altKey && e.key.toLowerCase() === 'v') {
      setTool('select')
      setConnectFrom(null)
    } else if (!mod && !e.altKey && e.key.toLowerCase() === 'c') {
      setTool('connect')
      setConnectFrom(null)
    } else if (e.key.startsWith('Arrow') && selectedIds.length) {
      e.preventDefault()
      const step = e.shiftKey ? 10 : 1
      const [dx, dy] = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key] ?? [0, 0]
      nudge(dx, dy)
    } else if (e.key === 'Escape') {
      setTool('select')
      setConnectFrom(null)
      clearSel()
    }
  }
  useEffect(() => {
    if (!edit) return
    const onKey = (e: KeyboardEvent) => keys.current?.(e)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [edit])

  // ---- save & export
  const persisted = () => ({ ...spec, theme, labels, background: transparent ? 'transparent' : 'solid' })
  const write = async (target: string) => {
    const r = await fetch('/__diagram/save', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug: target, spec: persisted() }),
    })
    if (!r.ok) throw new Error(await r.text())
  }
  const flash = (msg: string) => {
    setStatus(msg)
    setTimeout(() => setStatus(null), 2000)
  }
  const onSave = async () => {
    try {
      await write(slug)
      setBaseline(JSON.stringify(spec))
      flash('Saved')
    } catch (e) {
      setError(`Save failed: ${(e as Error).message}`)
    }
  }
  const onSaveAs = async () => {
    const name = window.prompt('Save a copy as (letters, numbers, dashes):', `${slug}-copy`)
    const target = name && slugify(name)
    if (!target) return
    try {
      await write(target)
      localStorage.removeItem(draftKey)
      window.location.assign(`/diagrams?d=${encodeURIComponent(target)}`)
    } catch (e) {
      setError(`Save failed: ${(e as Error).message}`)
    }
  }
  const discard = () => {
    setSpec(initial)
    setBaseline(JSON.stringify(initial))
    undoStack.current = []
    redoStack.current = []
    syncHist()
    clearSel()
  }

  const download = (blob: Blob, name: string) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const svgFor = (target?: { kind: 'node' | 'group'; id: string }): string | null => {
    if (!layout) return null
    if (!target) return renderSvg(layout, effective, data)
    const view: DiagramSpec = { ...effective, background: cropClear ? 'transparent' : 'solid' }
    if (target.kind === 'group' && !withContents) {
      // Just the frame: border, corner icon and title, at the box's current size.
      const g = layout.groups.find((x) => x.spec.id === target.id)
      if (!g) return null
      const solo: Layout = {
        width: g.w,
        height: g.h,
        nodes: [],
        edges: [],
        warnings: [],
        groups: [{ ...g, x: 0, y: 0, depth: 0 }],
        free: { minX: 0, minY: 0, maxX: g.w, maxY: g.h },
      }
      return renderSvg(solo, { ...view, heading: undefined, caption: undefined }, data, { margin: 4 })
    }
    const positions = Object.fromEntries(layout.nodes.map((n) => [n.spec.id, { x: n.x, y: n.y }]))
    const sub = cropSpec(view, positions, target.kind, target.id)
    // Hug the selection: just enough margin for stroke widths, not the full diagram's padding.
    return sub && renderSvg(freeformLayout(sub), sub, data, { margin: 4 })
  }
  const pngFrom = async (svgText: string): Promise<Blob> => {
    const url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }))
    try {
      const img = new Image()
      img.src = url
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.naturalWidth * scale
      c.height = img.naturalHeight * scale
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
      return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('PNG export failed'))), 'image/png'))
    } finally {
      URL.revokeObjectURL(url)
    }
  }
  const exportSvg = () => svgFor()!
  const toPng = () => pngFrom(exportSvg())
  const saveImage = async (svgText: string, name: string) =>
    format === 'svg'
      ? download(new Blob([svgText], { type: 'image/svg+xml' }), `${name}.svg`)
      : download(await pngFrom(svgText), `${name}@${scale}x.png`)

  const cropTarget = sel?.kind === 'node' || sel?.kind === 'group' ? sel : null
  const downloadCrop = async () => {
    if (!cropTarget) return
    const svgText = svgFor(cropTarget)
    if (!svgText) return setError('Nothing to export for this selection')
    const label =
      cropTarget.kind === 'node'
        ? spec.nodes.find((n) => n.id === cropTarget.id)?.label
        : (spec.groups ?? []).find((g) => g.id === cropTarget.id)?.label
    try {
      await saveImage(svgText, `${slug}-${slugify(label ?? '') || cropTarget.id}`)
    } catch (e) {
      setError(`Download failed: ${(e as Error).message}`)
    }
  }
  /** Copies the selection as an image (PNG, plus the vector itself where the browser can put SVG on the clipboard). */
  const copyCrop = async () => {
    const svgText = cropTarget && svgFor(cropTarget)
    if (!svgText) return setError('Nothing to copy for this selection')
    try {
      const items: Record<string, Blob | Promise<Blob>> = { 'image/png': pngFrom(svgText) }
      const supports = (ClipboardItem as unknown as { supports?: (type: string) => boolean }).supports
      if (format === 'svg' && supports?.('image/svg+xml')) items['image/svg+xml'] = new Blob([svgText], { type: 'image/svg+xml' })
      await navigator.clipboard.write([new ClipboardItem(items)])
      setCropCopied(true)
      setTimeout(() => setCropCopied(false), 1500)
    } catch (e) {
      setError(`Copy failed: ${(e as Error).message}`)
    }
  }
  const cropBlock = (title: string, note: string) => (
    <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
      <Heading>{title}</Heading>
      <FormatSelect
        label="Selection format"
        format={format}
        scale={scale}
        onChange={(f, sc) => {
          setFormat(f)
          setScale(sc)
        }}
        className={inputCls}
      />
      <div className="space-y-1.5">
        <Check2 checked={cropClear} onChange={setCropClear}>
          No background
        </Check2>
        {cropTarget?.kind === 'group' && (
          <Check2 checked={withContents} onChange={setWithContents}>
            Include everything inside
          </Check2>
        )}
      </div>
      <div className="flex gap-2">
        <Action onClick={copyCrop}>
          {cropCopied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {cropCopied ? 'Copied' : 'Copy'}
        </Action>
        <Ghost onClick={downloadCrop}>
          <Download className="size-3.5" /> Download
        </Ghost>
      </div>
      <p className="text-xs leading-relaxed text-zinc-500">{note}</p>
    </div>
  )
  const copyPng = async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': toPng() })])
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch (e) {
      setError(`Copy failed: ${(e as Error).message}`)
    }
  }

  // ---- raw JSON panel
  const jsonText = draft ?? JSON.stringify(spec, null, 2)
  const onJson = (text: string) => {
    setDraft(text)
    try {
      const s = JSON.parse(text) as DiagramSpec
      if (!Array.isArray(s.nodes)) throw new Error('"nodes" must be an array')
      if (JSON.stringify(s) !== JSON.stringify(specRef.current)) commit(s)
      setDraftError(null)
    } catch (e) {
      setDraftError((e as Error).message)
    }
  }

  const warnings = [...(layout?.warnings ?? []), ...missing]
  const problem = draftError ?? error
  const ready = !!layout
  const selNode = sel?.kind === 'node' ? spec.nodes.find((n) => n.id === sel.id) : undefined
  const selIcon = selNode?.icon ? findIcon(selNode.icon) : null
  const selIconFile = selIcon ? resolveFile(selIcon, theme === 'dark', 'auto') : null
  const selGroup = sel?.kind === 'group' ? (spec.groups ?? []).find((g) => g.id === sel.id) : undefined
  const selEdge = sel?.kind === 'edge' ? normEdge((spec.edges ?? [])[sel.id] ?? ['', '']) : undefined
  const parents = useMemo(() => parentMap(spec), [spec])
  const selParentId = sel && sel.kind !== 'edge' ? parents.get(sel.id) : undefined
  const selParent = selParentId ? (spec.groups ?? []).find((g) => g.id === selParentId) : undefined
  /** Put the rest of the selection into the selected box, or take the selection out of the box holding it. */
  const membership = edit && sel && sel.kind !== 'edge' && (selParent || more.length > 0) && (
    <div className="flex flex-wrap gap-2 border-t border-zinc-200 pt-3 dark:border-zinc-800">
      {sel.kind === 'group' && more.length > 0 && (
        <Action
          onClick={() => {
            commit(moveInto(specRef.current, more, sel.id))
            setMore([])
          }}
        >
          Put the rest in here
        </Action>
      )}
      {selParent && (
        <Action onClick={() => commit(takeOut(specRef.current, selectedIds))}>
          Take out of {selParent.label || 'the box'}
        </Action>
      )}
    </div>
  )

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-3 border-b border-zinc-200 px-4 py-2 dark:border-zinc-800">
        <button
          type="button"
          aria-pressed={edit}
          onClick={() => setEdit((v) => !v)}
          className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
            edit
              ? 'bg-zinc-900 text-white shadow-sm dark:bg-white dark:text-zinc-900'
              : 'text-zinc-600 ring-1 ring-zinc-200 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:ring-zinc-700 dark:hover:bg-zinc-800'
          }`}
        >
          <Pencil className="size-3.5" />
          {edit ? 'Editing' : 'Edit'}
        </button>
        <Segment label="View">
          <Toggle on={theme === 'dark'} onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}>
            Dark artwork
          </Toggle>
          <Toggle on={labels} onClick={() => setLabels((l) => !l)}>
            Labels
          </Toggle>
          <Toggle on={transparent} onClick={() => setTransparent((t) => !t)}>
            Transparent
          </Toggle>
          <Toggle on={fit} onClick={() => setFit((f) => !f)}>
            Fit to width
          </Toggle>
        </Segment>
        <div className="ml-auto flex items-center gap-2">
          <FormatSelect
            label="Download format"
            format={format}
            scale={scale}
            onChange={(f, sc) => {
              setFormat(f)
              setScale(sc)
            }}
            className="rounded-lg border-0 bg-zinc-100 px-2 py-1.5 text-xs text-zinc-700 ring-1 ring-transparent focus:ring-aws dark:bg-zinc-800 dark:text-zinc-200"
          />
          <Ghost disabled={!ready} onClick={copyPng}>
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copied' : 'Copy PNG'}
          </Ghost>
          <Action disabled={!ready} onClick={() => saveImage(exportSvg(), slug)}>
            <Download className="size-3.5" /> Download
          </Action>
        </div>
      </div>

      {edit && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-zinc-200 bg-white/70 px-4 py-1.5 backdrop-blur dark:border-zinc-800 dark:bg-zinc-900/50">
          <Segment label="Tool">
            <Toggle on={tool === 'select'} onClick={() => setTool('select')} title="Select, move and resize (V)">
              <MousePointer2 className="size-3.5" /> Move
            </Toggle>
            <Toggle
              on={tool === 'connect'}
              onClick={() => {
                setTool('connect')
                setConnectFrom(null)
              }}
              title="Click two items to connect them (C)"
            >
              <Link2 className="size-3.5" /> Connect
            </Toggle>
          </Segment>
          <Divider />
          <Ghost disabled={!ready} onClick={() => setPicker({ kind: 'add' })} title="Add an icon">
            <Plus className="size-3.5" /> Icon
          </Ghost>
          <Ghost disabled={!ready} onClick={addPlacement} title="Add an AZ / Regional / Global pill">
            <Globe className="size-3.5" /> Placement
          </Ghost>
          <Ghost disabled={!selectedIds.length} onClick={makeBox} title="Wrap the selection in a box — shift-click to pick up more first">
            <SquareDashed className="size-3.5" /> Box
          </Ghost>
          <Divider />
          <Ghost disabled={!hist.undo} onClick={undo} title="Undo (⌘Z)">
            <Undo2 className="size-3.5" />
          </Ghost>
          <Ghost disabled={!hist.redo} onClick={redo} title="Redo (⇧⌘Z)">
            <Redo2 className="size-3.5" />
          </Ghost>
          <Ghost disabled={!freeform} onClick={autoLayout} title="Throw away hand placement and re-run auto layout">
            <RotateCcw className="size-3.5" /> Auto layout
          </Ghost>

          <div className="ml-auto flex items-center gap-1.5 text-xs">
            {(status || dirty) && (
              <span className="mr-1 flex items-center gap-1.5 text-zinc-500">
                <span className={`size-1.5 rounded-full ${status ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                {status ?? 'Unsaved'}
              </span>
            )}
            {dirty && <Ghost onClick={discard}>Discard</Ghost>}
            <Ghost onClick={onSaveAs}>Save as…</Ghost>
            <Action disabled={!dirty} onClick={onSave}>
              <Save className="size-3.5" /> Save
            </Action>
          </div>
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div ref={scrollRef} className="relative min-h-0 min-w-0 flex-1 overflow-auto p-6">
          <div
            ref={stageRef}
            onPointerDown={onStageDown}
            data-tool={tool}
            style={
              frozen
                ? ({ marginLeft: frozen.left, '--sw': `${canvasW * frozen.scale}px` } as React.CSSProperties)
                : undefined
            }
            className={`w-fit overflow-hidden rounded-xl border border-zinc-200 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_8px_24px_-12px_rgb(0_0_0/0.12)] dark:border-zinc-800 [&_svg]:block ${
              frozen ? 'max-w-none [&_svg]:h-auto [&_svg]:w-(--sw) [&_svg]:max-w-none' : `mx-auto max-w-full ${fit ? '[&_svg]:h-auto [&_svg]:max-w-full' : ''}`
            } ${edit ? `diagram-edit touch-none select-none ${frozen ? 'is-dragging' : ''}` : ''} ${transparent && !edit ? 'checker' : ''}`}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
          {edit && (
            <p className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-[11px] text-zinc-500">
              <Hint keys={['Drag']}>move · edges resize</Hint>
              <Hint keys={['⇧']}>lock axis</Hint>
              <Hint keys={['⌥']}>no alignment</Hint>
              <Hint keys={['⌘']}>keep in its box</Hint>
              <Hint keys={['⇧', 'Click']}>select several</Hint>
              <Hint keys={['←', '→']}>nudge</Hint>
              <Hint keys={['Esc']}>cancel</Hint>
            </p>
          )}
        </div>

        {(edit || cropTarget) && (
          <aside className="w-64 shrink-0 space-y-3 overflow-y-auto border-l border-zinc-200 p-3 text-sm dark:border-zinc-800">
            {edit && !sel && (
              <p className="text-xs text-zinc-500">
                Select an icon, box or arrow to edit it · shift-click to select several.
              </p>
            )}
            {edit && selectedIds.length > 1 && (
              <p className="text-xs text-zinc-500">{selectedIds.length} selected — <b>Box</b> wraps them together.</p>
            )}

            {selNode && (
              <>
                <Heading>Icon</Heading>
                {edit && (
                  <>
                <Field label="Label">
                  <input
                    value={selNode.label ?? ''}
                    onFocus={beginEdit}
                    onBlur={endEdit}
                    onChange={(e) => setSpec(updateNode(specRef.current, selNode.id, { label: e.target.value }))}
                    className={inputCls}
                  />
                </Field>
                <Field label="Small text">
                  <input
                    value={selNode.sub ?? ''}
                    onFocus={beginEdit}
                    onBlur={endEdit}
                    onChange={(e) => setSpec(updateNode(specRef.current, selNode.id, { sub: e.target.value }))}
                    className={inputCls}
                  />
                </Field>
                <Field label="Shape">
                  <select
                    value={selNode.shape ?? 'icon'}
                    onChange={(e) => {
                      const shape = e.target.value as NodeShape
                      const patch: Partial<NodeSpec> = { shape }
                      if (shape === 'placement' && !selNode.placement) patch.placement = 'regional'
                      commit(updateNode(specRef.current, selNode.id, patch))
                    }}
                    className={inputCls}
                  >
                    <option value="icon">Icon</option>
                    <option value="card">Card</option>
                    <option value="placement">Placement pill</option>
                    {selNode.shape === 'cores' && <option value="cores">CPU cores</option>}
                  </select>
                </Field>
                {selNode.shape === 'placement' && (
                  <Field label="Scope">
                    <select
                      value={selNode.placement ?? 'regional'}
                      onChange={(e) => commit(updateNode(specRef.current, selNode.id, { placement: e.target.value as Placement }))}
                      className={inputCls}
                    >
                      <option value="az">AZ</option>
                      <option value="regional">Regional</option>
                      <option value="global">Global</option>
                    </select>
                  </Field>
                )}
                {selNode.shape === 'placement' && (
                  <>
                    <ColorField
                      label="Color"
                      presets={ACCENT_PRESETS}
                      value={selNode.color}
                      fallback={pillLook(selNode).base}
                      onBegin={beginEdit}
                      onEnd={endEdit}
                      onChange={(color) => setSpec(updateNode(specRef.current, selNode.id, { color }))}
                      onReset={() => commit(updateNode(specRef.current, selNode.id, { color: undefined }))}
                    />
                    <ColorField
                      label="Text color"
                      presets={TEXT_PRESETS}
                      value={selNode.textColor}
                      fallback={(spec.theme ?? 'dark') === 'dark' ? pillLook(selNode).darkText : pillLook(selNode).lightText}
                      onBegin={beginEdit}
                      onEnd={endEdit}
                      onChange={(textColor) => setSpec(updateNode(specRef.current, selNode.id, { textColor }))}
                      onReset={() => commit(updateNode(specRef.current, selNode.id, { textColor: undefined }))}
                    />
                  </>
                )}
                {(selNode.shape === 'card' || selNode.shape === 'cores') && (
                  <ColorField
                    label="Border color"
                    presets={ACCENT_PRESETS}
                    value={selNode.color}
                    fallback={selNode.shape === 'card' ? '#ff9900' : '#94a3b8'}
                    onBegin={beginEdit}
                    onEnd={endEdit}
                    onChange={(color) => setSpec(updateNode(specRef.current, selNode.id, { color }))}
                    onReset={() => commit(updateNode(specRef.current, selNode.id, { color: undefined }))}
                  />
                )}
                {selNode.shape !== 'cores' && selNode.shape !== 'placement' && (
                  <button type="button" onClick={() => setPicker({ kind: 'replace', id: selNode.id })} className={btnCls}>
                    Change icon…
                  </button>
                )}
                {(selNode.size !== undefined || selNode.width !== undefined) && (
                  <button
                    type="button"
                    onClick={() => commit(updateNode(specRef.current, selNode.id, { size: undefined, width: undefined }))}
                    className={btnCls}
                  >
                    Reset size
                  </button>
                )}
                  </>
                )}
                {membership}
                {selIconFile && (
                  <div className="space-y-1.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
                    <Heading>Download this icon</Heading>
                    <div className="flex gap-2">
                      <select
                        aria-label="Icon file format"
                        value={iconKind === 'png5x' && !selIconFile.hi5x ? 'png' : iconKind}
                        onChange={(e) => setIconKind(e.target.value as FileKind)}
                        className={inputCls}
                      >
                        <option value="svg">SVG</option>
                        <option value="png">PNG</option>
                        {selIconFile.hi5x && <option value="png5x">PNG @5x</option>}
                      </select>
                      <Action
                        onClick={() =>
                          downloadFile(selIconFile, iconKind === 'png5x' && !selIconFile.hi5x ? 'png' : iconKind).catch((e) =>
                            setError(`Download failed: ${(e as Error).message}`),
                          )
                        }
                      >
                        <Download className="size-3.5" /> Get
                      </Action>
                    </div>
                    <p className="text-xs text-zinc-500">The AWS file cropped to its artwork, without the label.</p>
                  </div>
                )}
                {cropBlock('This icon, as shown', 'The icon with its label, cropped to fit — ready to paste onto a whiteboard.')}
              </>
            )}

            {selGroup && (
              <>
                <Heading>Box</Heading>
                {edit && (
                  <>
                <Field label="Title">
                  <input
                    key={selGroup.id}
                    autoFocus={!selGroup.label}
                    value={selGroup.label ?? ''}
                    onFocus={beginEdit}
                    onBlur={endEdit}
                    onChange={(e) => setSpec(updateGroup(specRef.current, selGroup.id, { label: e.target.value }))}
                    className={inputCls}
                  />
                </Field>
                <Field label="Style">
                  <select
                    value={selGroup.style ?? 'generic'}
                    onChange={(e) => commit(updateGroup(specRef.current, selGroup.id, { style: e.target.value as GroupStyle }))}
                    className={inputCls}
                  >
                    {(Object.keys(GROUP_LOOK) as GroupStyle[]).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </Field>
                  </>
                )}
                {edit && selGroup.pad && (
                  <button type="button" onClick={() => commit(updateGroup(specRef.current, selGroup.id, { pad: undefined }))} className={btnCls}>
                    Fit to contents
                  </button>
                )}
                {membership}
                {cropBlock('This box', withContents ? 'The border and everything inside it, cropped to the box.' : 'Just the border with its icon and title — nothing inside.')}
                {edit && <p className="text-xs text-zinc-500">Deleting a box keeps the icons inside it.</p>}
              </>
            )}

            {edit && selEdge && (
              <>
                <Heading>Arrow</Heading>
                <p className="text-xs text-zinc-500">
                  {selEdge.from} → {selEdge.to}
                </p>
                <Field label="Label">
                  <input
                    value={selEdge.label ?? ''}
                    onFocus={beginEdit}
                    onBlur={endEdit}
                    onChange={(e) => setSpec(updateEdge(specRef.current, sel!.id as number, { label: e.target.value }))}
                    className={inputCls}
                  />
                </Field>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={!!selEdge.dashed}
                    onChange={(e) => commit(updateEdge(specRef.current, sel!.id as number, { dashed: e.target.checked }))}
                  />
                  Dashed
                </label>
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={!!selEdge.both}
                    onChange={(e) => commit(updateEdge(specRef.current, sel!.id as number, { both: e.target.checked }))}
                  />
                  Arrowheads on both ends
                </label>
              </>
            )}

            {edit && sel && (
              <button type="button" onClick={deleteSel} className={`${btnCls} text-red-500`}>
                <Trash2 className="mr-1 inline size-3.5" /> Delete
              </button>
            )}
          </aside>
        )}
      </div>

      <details className="border-t border-zinc-200 dark:border-zinc-800">
        <summary className="cursor-pointer px-4 py-2 text-xs text-zinc-500">
          Spec (JSON)
          {problem && <span className="ml-2 text-red-500">{problem}</span>}
          {!problem && !!warnings.length && <span className="ml-2 text-amber-500">{warnings.length} warning(s)</span>}
        </summary>
        {!!warnings.length && (
          <ul className="px-4 pb-2 text-xs text-amber-500">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
        <textarea
          value={jsonText}
          onChange={(e) => onJson(e.target.value)}
          onBlur={() => setDraft(null)}
          spellCheck={false}
          className="h-64 w-full resize-y border-t border-zinc-200 bg-transparent px-4 py-2 font-mono text-xs focus:outline-none dark:border-zinc-800"
        />
      </details>

      {picker && (
        <IconPicker
          title={picker.kind === 'add' ? 'Add icon' : 'Change icon'}
          onPick={pickIcon}
          onClose={() => setPicker(null)}
        />
      )}
    </main>
  )
}

const inputCls =
  'w-full rounded-md border border-zinc-200 bg-white px-2 py-1.5 text-sm shadow-[0_1px_0_rgb(0_0_0/0.03)] transition focus:border-aws focus:outline-none focus:ring-2 focus:ring-aws/20 dark:border-zinc-700 dark:bg-zinc-900'
const btnCls =
  'w-full rounded-md border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:bg-zinc-800'

function FormatSelect({
  label,
  format,
  scale,
  onChange,
  className,
}: {
  label: string
  format: 'svg' | 'png'
  scale: number
  onChange: (format: 'svg' | 'png', scale: number) => void
  className: string
}) {
  return (
    <select
      aria-label={label}
      value={format === 'svg' ? 'svg' : `png${scale}`}
      onChange={(e) => {
        const v = e.target.value
        onChange(v === 'svg' ? 'svg' : 'png', v === 'svg' ? scale : Number(v.slice(3)))
      }}
      className={className}
    >
      <option value="svg">SVG (vector)</option>
      {[1, 2, 3, 4].map((n) => (
        <option key={n} value={`png${n}`}>
          PNG · {n}x
        </option>
      ))}
    </select>
  )
}

function Heading({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-zinc-400">{children}</h2>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs text-zinc-500">{label}</span>
      {children}
    </label>
  )
}

const ACCENT_PRESETS: { name: string; hex: string }[] = [
  { name: 'Green', hex: '#10b981' },
  { name: 'Blue', hex: '#3b82f6' },
  { name: 'Violet', hex: '#8b5cf6' },
  { name: 'AWS orange', hex: '#ff9900' },
  { name: 'Amber', hex: '#f59e0b' },
  { name: 'Red', hex: '#ef4444' },
  { name: 'Pink', hex: '#ec4899' },
  { name: 'Teal', hex: '#14b8a6' },
  { name: 'Cyan', hex: '#06b6d4' },
  { name: 'Slate', hex: '#64748b' },
]
const TEXT_PRESETS: { name: string; hex: string }[] = [
  { name: 'White', hex: '#ffffff' },
  { name: 'Black', hex: '#16191f' },
  ...ACCENT_PRESETS.slice(0, 7),
]

/** Preset swatches plus a native color picker, with a reset back to the default look. `value` unset = default. */
function ColorField({
  label,
  presets,
  value,
  fallback,
  onBegin,
  onEnd,
  onChange,
  onReset,
}: {
  label: string
  presets: { name: string; hex: string }[]
  value: string | undefined
  fallback: string
  onBegin: () => void
  onEnd: () => void
  onChange: (hex: string) => void
  onReset: () => void
}) {
  const hex = value && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback
  return (
    <div className="space-y-1.5">
      <span className="text-xs text-zinc-500">{label}</span>
      <div className="flex flex-wrap gap-1.5">
        {presets.map((p) => (
          <button
            key={p.hex}
            type="button"
            onClick={() => {
              onBegin()
              onChange(p.hex)
              onEnd()
            }}
            title={p.name}
            aria-label={`${label}: ${p.name}`}
            className={`size-5 rounded-full ring-1 transition hover:scale-110 ${
              value?.toLowerCase() === p.hex ? 'ring-2 ring-zinc-900 ring-offset-1 dark:ring-zinc-100 dark:ring-offset-zinc-900' : 'ring-zinc-300 dark:ring-zinc-600'
            }`}
            style={{ background: p.hex }}
          />
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={`${label}: custom`}
          value={hex}
          onFocus={onBegin}
          onBlur={onEnd}
          onChange={(e) => onChange(e.target.value)}
          className="h-7 w-10 cursor-pointer rounded border border-zinc-200 bg-transparent p-0.5 dark:border-zinc-700"
        />
        <span className="flex-1 font-mono text-xs text-zinc-500">{value ?? 'Default'}</span>
        {value && (
          <button type="button" onClick={onReset} className="text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
            Reset
          </button>
        )}
      </div>
    </div>
  )
}

/** A quiet track holding related toggles, like a segmented control. */
function Segment({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex items-center gap-0.5 rounded-lg bg-zinc-100 p-0.5 dark:bg-zinc-800/80">
      {children}
    </div>
  )
}

function Toggle({
  on,
  onClick,
  title,
  children,
}: {
  on: boolean
  onClick: () => void
  title?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      title={title}
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
        on
          ? 'bg-white text-zinc-900 shadow-sm ring-1 ring-black/5 dark:bg-zinc-600 dark:text-white dark:ring-white/10'
          : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100'
      }`}
    >
      {children}
    </button>
  )
}

function Divider() {
  return <span className="mx-1 h-4 w-px bg-zinc-200 dark:bg-zinc-700" />
}

/** A borderless secondary button. */
function Ghost({
  onClick,
  disabled,
  title,
  children,
}: {
  onClick: () => void
  disabled?: boolean
  title?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 disabled:pointer-events-none disabled:opacity-35 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
    >
      {children}
    </button>
  )
}

function Action({
  onClick,
  disabled,
  children,
}: {
  onClick: () => void
  disabled?: boolean
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-center gap-1.5 rounded-md bg-aws px-2.5 py-1 text-xs font-semibold text-zinc-950 shadow-sm shadow-aws/20 transition hover:brightness-105 active:brightness-95 disabled:pointer-events-none disabled:opacity-40 disabled:shadow-none"
    >
      {children}
    </button>
  )
}

function Check2({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-3.5 accent-aws" />
      {children}
    </label>
  )
}

function Hint({ keys, children }: { keys: string[]; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      {keys.map((k) => (
        <kbd
          key={k}
          className="rounded border border-zinc-200 bg-white px-1.5 py-px font-sans text-[10px] font-medium text-zinc-600 shadow-[0_1px_0_rgb(0_0_0/0.06)] dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300"
        >
          {k}
        </kbd>
      ))}
      <span>{children}</span>
    </span>
  )
}
