import type { DiagramSpec, Placement } from './spec'
import { GROUP_LOOK } from './icons'
import {
  CARD_ICON,
  CORE,
  CORE_GAP,
  CORES_COLS,
  FONT,
  GROUP_ICON,
  LABEL_SIZE,
  LEGEND_ROW,
  LINE_LABEL,
  LINE_SUB,
  PILL_DOT,
  PILL_H,
  PILL_LABEL,
  PILL_PAD,
  SUB_SIZE,
  groupLabelX,
  iconSize,
  pillParts,
  textWidth,
  wrap,
  type LEdge,
  type LNode,
  type Layout,
} from './layout'

export const MARGIN = 32
/** Extra canvas to the right/bottom while editing, so there's room to drag things outward. */
const EDIT_SLACK = 200

const THEMES = {
  dark: { bg: '#1f1d2e', text: '#f4f4f7', sub: '#a9a7bb', edge: '#c9c7d6', cardFill: '#2a2840' },
  light: { bg: '#ffffff', text: '#16191f', sub: '#5f6b7a', edge: '#5f6b7a', cardFill: '#ffffff' },
}
const SELECT = '#3b82f6'
const GUIDE = '#f43f5e'

/** Resize handle directions. */
export type Handle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw'
const CURSOR: Record<Handle, string> = {
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize',
}

/** Which handles an item can be resized by: boxes any way, icons by their corners, cards by their sides. */
export function handlesFor(kind: 'node' | 'group', n?: { shape?: string; icon?: string }): Handle[] {
  if (kind === 'group') return ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
  if ((n?.shape ?? 'icon') === 'icon' && n?.icon) return ['nw', 'ne', 'se', 'sw']
  if (n?.shape === 'card') return ['e', 'w']
  return []
}

export type Guide = { x1: number; y1: number; x2: number; y2: number }

type PillLook = { base: string; tint: string; darkText: string; lightText: string }

/** One hue per scope, widening from zone to planet: green → blue → violet. */
const PLACEMENT_LOOK: Record<Placement, PillLook> = {
  az: { base: '#10B981', tint: '#6EE7B7', darkText: '#A7F3D0', lightText: '#047857' },
  regional: { base: '#3B82F6', tint: '#93C5FD', darkText: '#BFDBFE', lightText: '#1D4ED8' },
  global: { base: '#8B5CF6', tint: '#C4B5FD', darkText: '#DDD6FE', lightText: '#6D28D9' },
}

/** Blends hex color `a` toward `b` by f (0 = a, 1 = b). */
function mix(a: string, b: string, f: number) {
  const rgb = (h: string) => {
    const v = h.replace('#', '')
    const full = v.length === 3 ? [...v].map((c) => c + c).join('') : v
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0)
  }
  const [x, y] = [rgb(a), rgb(b)]
  return '#' + x.map((c, i) => Math.round(c + (y[i] - c) * f).toString(16).padStart(2, '0')).join('')
}

/** A pill look built from one custom accent, shaded the way the built-in ones are. */
function customLook(base: string): PillLook {
  if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(base)) return { base, tint: base, darkText: base, lightText: base }
  return { base, tint: mix(base, '#ffffff', 0.45), darkText: mix(base, '#ffffff', 0.65), lightText: mix(base, '#000000', 0.35) }
}

/** The look a placement node is drawn with: its custom color if set, else its scope's. */
export function pillLook(n: { placement?: Placement; color?: string }): PillLook {
  return n.color ? customLook(n.color) : PLACEMENT_LOOK[n.placement ?? 'regional']
}

/** White scope glyph centred on (cx, cy): one zone, several zones in a region, the globe. */
function placementGlyph(p: Placement, cx: number, cy: number) {
  if (p === 'az') return `<circle cx="${cx}" cy="${cy}" r="3.6" fill="#fff"/>`
  if (p === 'regional') {
    return [[0, -3.6], [-3.9, 2.6], [3.9, 2.6]]
      .map(([dx, dy]) => `<circle cx="${cx + dx}" cy="${cy + dy}" r="2.4" fill="#fff"/>`)
      .join('')
  }
  const g = `fill="none" stroke="#fff" stroke-width="1.4"`
  return `<circle cx="${cx}" cy="${cy}" r="6.5" ${g}/><ellipse cx="${cx}" cy="${cy}" rx="2.7" ry="6.5" ${g}/><path d="M${cx - 6.5} ${cy}H${cx + 6.5}" ${g}/>`
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** icon reference → data URI; null = tried and failed. */
export type IconData = Map<string, string | null>

export type Selection = { kind: 'node' | 'group'; id: string } | { kind: 'edge'; id: number } | null

export interface RenderOpts {
  /** Editor geometry (fixed origin, spare canvas) plus hit targets for nodes, boxes and arrows. Never used for exports. */
  interactive?: boolean
  /** Just click-to-select on nodes and boxes, with the export's exact geometry. */
  pick?: boolean
  /** Space around the drawing in the image. Default 32. */
  margin?: number
  selection?: Selection
  /** Ids of everything else in a multiple selection, outlined the same way. */
  marked?: string[]
  /** Screen pixels per diagram unit, so handles and outlines keep the same on-screen size at any zoom. */
  zoom?: number
  /** Resize handles on a single selected node or box. */
  handles?: boolean
  /** Alignment lines shown while dragging. */
  guides?: Guide[]
  /** The box a drag would drop its items into. */
  drop?: string | null
  /** Items being dragged, drawn lifted off the canvas. */
  lifted?: string[]
  /** Show the selection's size under it (while resizing). */
  measure?: boolean
}

/** Canvas geometry shared by the renderer and the editor's pointer math. */
export function frame(layout: Layout, spec: DiagramSpec, interactive = false, margin = MARGIN) {
  const labelsOn = spec.labels !== false
  const textMaxW = Math.max(layout.width, 640)
  const headLines = labelsOn && spec.heading ? wrap(spec.heading, textMaxW, 22, 700) : []
  const capLines = labelsOn && spec.caption ? wrap(spec.caption, textMaxW, 16, 500) : []
  const hasText = headLines.length > 0 || capLines.length > 0
  const headH = headLines.length ? headLines.length * 30 + 28 : 0
  const capH = capLines.length ? capLines.length * 24 + 28 : 0

  const free = layout.free
  // Exports crop hand-placed diagrams to their contents; the editor keeps the origin where it is so nothing shifts
  // under the cursor, and only moves it out when a box's header would otherwise fall off the top or left edge.
  const cropX = free ? (interactive ? Math.min(0, free.minX) : free.minX) : 0
  const cropY = free ? (interactive ? Math.min(0, free.minY) : free.minY) : 0
  const gw = free ? free.maxX - cropX : layout.width
  const gh = free ? free.maxY - cropY : layout.height
  const contentW = Math.max(gw, hasText ? 640 : 0)
  const slack = interactive ? EDIT_SLACK : 0

  return {
    W: Math.ceil(contentW + margin * 2 + slack),
    H: Math.ceil(headH + gh + capH + margin * 2 + slack),
    ox: free ? margin - cropX : margin + (contentW - gw) / 2,
    oy: margin + headH - cropY,
    headLines,
    capLines,
    headH,
    gh,
    labelsOn,
  }
}

export function renderSvg(layout: Layout, spec: DiagramSpec, data: IconData, opts: RenderOpts = {}): string {
  const dark = (spec.theme ?? 'dark') === 'dark'
  const t = THEMES[dark ? 'dark' : 'light']
  const rtl = spec.direction === 'rtl'
  const geo = !!opts.interactive
  const ia = geo || !!opts.pick
  const M = opts.margin ?? MARGIN
  const { W, H, ox, oy, headLines, capLines, headH, gh, labelsOn } = frame(layout, spec, geo, M)
  /** Diagram units that come out as `px` screen pixels. */
  const px = (v: number) => v / (opts.zoom || 1)
  const lifted = new Set(opts.lifted ?? [])

  const symbols = new Map<string, string>()
  /** Gradient id → look, one pair of gradients per distinct pill color. */
  const pillDefs = new Map<string, PillLook>()

  const text = (x: number, cy: number, s: string, size: number, weight: number, fill: string, anchor = 'middle', extra = '') => {
    const bidi = /[֐-ࣿ]/.test(s) ? ' direction="rtl" unicode-bidi="embed"' : ''
    return `<text x="${x}" y="${cy}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" dominant-baseline="central"${bidi}${extra}>${esc(s)}</text>`
  }

  // Each icon's artwork is embedded once as a <symbol> and referenced with <use>, which keeps the SVG small.
  const image = (ref: string | undefined, x: number, y: number, size: number) => {
    if (!ref) return ''
    if (!data.get(ref)) {
      return `<rect x="${x + 4}" y="${y + 4}" width="${size - 8}" height="${size - 8}" rx="6" fill="none" stroke="${t.sub}" stroke-dasharray="4 3"/>${text(x + size / 2, y + size / 2, '?', 20, 600, t.sub)}`
    }
    let id = symbols.get(ref)
    if (!id) {
      id = `i${symbols.size}`
      symbols.set(ref, id)
    }
    return `<use href="#${id}" xlink:href="#${id}" x="${x}" y="${y}" width="${size}" height="${size}"/>`
  }

  const textBlock = (n: LNode, top: number) => {
    let y = top
    let out = ''
    for (const l of n.lines) {
      out += text(n.x + n.w / 2, y + LINE_LABEL / 2, l, LABEL_SIZE, 600, t.text)
      y += LINE_LABEL
    }
    if (n.sub.length && n.lines.length) y += 2
    for (const l of n.sub) {
      out += text(n.x + n.w / 2, y + LINE_SUB / 2, l, SUB_SIZE, 400, t.sub)
      y += LINE_SUB
    }
    return out
  }

  const drawCores = (n: LNode) => {
    const c = n.spec.cores ?? { total: 16, reserved: 0 }
    const accent = n.spec.color ?? '#94a3b8'
    let out = `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="12" fill="${t.cardFill}" stroke="${accent}" stroke-width="2"/>`
    out += textBlock(n, n.y + 14)
    const textH = n.lines.length * LINE_LABEL + (n.sub.length ? (n.lines.length ? 2 : 0) + n.sub.length * LINE_SUB : 0)
    const gridTop = n.y + 14 + textH + (textH ? 10 : 0)
    const gridW = CORES_COLS * (CORE + CORE_GAP) - CORE_GAP
    const x0 = n.x + (n.w - gridW) / 2
    for (let i = 0; i < c.total; i++) {
      const col = i % CORES_COLS
      const cx = rtl ? x0 + gridW - CORE - col * (CORE + CORE_GAP) : x0 + col * (CORE + CORE_GAP)
      const cy = gridTop + Math.floor(i / CORES_COLS) * (CORE + CORE_GAP)
      out += `<rect x="${cx}" y="${cy}" width="${CORE}" height="${CORE}" rx="3" fill="${i < c.reserved ? '#EF4444' : '#22C55E'}"/>`
    }
    if (labelsOn) {
      const rows = Math.ceil(c.total / CORES_COLS)
      let ly = gridTop + rows * (CORE + CORE_GAP) - CORE_GAP + 10
      const legend: [string, string][] = [
        ['#EF4444', `${c.reservedLabel ?? 'Reserved'} · ${c.reserved}`],
        ['#22C55E', `${c.freeLabel ?? 'Yours'} · ${c.total - c.reserved}`],
      ]
      for (const [color, label] of legend) {
        out += `<rect x="${x0}" y="${ly + (LEGEND_ROW - 12) / 2}" width="12" height="12" rx="3" fill="${color}"/>`
        out += text(x0 + 18, ly + LEGEND_ROW / 2, label, SUB_SIZE, 500, t.text, 'start')
        ly += LEGEND_ROW
      }
    }
    return out
  }

  const drawPlacement = (n: LNode) => {
    const p = n.spec.placement ?? 'regional'
    const custom = n.spec.color
    const look = pillLook(n.spec)
    const gid = custom ? `pl-c${custom.replace(/[^0-9a-z]/gi, '')}` : `pl-${p}`
    pillDefs.set(gid, look)
    const parts = pillParts(n.spec, labelsOn)
    const cy = n.y + PILL_H / 2
    const dotX = rtl ? n.x + n.w - PILL_PAD - PILL_DOT / 2 : n.x + PILL_PAD + PILL_DOT / 2
    // RTL mirrors the pill: glyph on the right, text reading leftwards from it.
    const at = (dx: number) => (rtl ? n.x + n.w - dx : n.x + dx)
    const anchor = rtl ? 'end' : 'start'
    let out = `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${PILL_H}" rx="${PILL_H / 2}" fill="url(#${gid}-bg)" stroke="${look.base}" stroke-opacity="${dark ? 0.6 : 0.45}" stroke-width="1.5"/>`
    out += `<circle cx="${dotX}" cy="${cy}" r="${PILL_DOT / 2}" fill="url(#${gid}-dot)"/>`
    out += placementGlyph(p, dotX, cy)
    if (parts.label) out += text(at(parts.labelX), cy, parts.label, PILL_LABEL, 700, n.spec.textColor ?? (dark ? look.darkText : look.lightText), anchor, ' letter-spacing="0.2"')
    if (parts.sub) {
      out += `<rect x="${at(parts.dividerX) - 0.5}" y="${cy - 8}" width="1" height="16" fill="${look.base}" fill-opacity="0.5"/>`
      out += text(at(parts.subX), cy, parts.sub, SUB_SIZE, 500, t.sub, anchor)
    }
    return out
  }

  const nodeBody = (n: LNode) => {
    if (n.spec.shape === 'placement') return drawPlacement(n)
    if (n.spec.shape === 'cores') return drawCores(n)
    if (n.spec.shape === 'card') {
      const accent = n.spec.color ?? '#ff9900'
      let out = `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="12" fill="${t.cardFill}" stroke="${accent}" stroke-width="2"/>`
      let y = n.y + 16
      if (n.spec.icon) {
        out += image(n.spec.icon, n.x + (n.w - CARD_ICON) / 2, y, CARD_ICON)
        y += CARD_ICON + 10
      }
      return out + textBlock(n, y)
    }
    const size = iconSize(n.spec)
    return image(n.spec.icon, n.x + (n.w - size) / 2, n.y, size) + textBlock(n, n.y + (n.spec.icon ? size + 10 : 0))
  }

  const drawNode = (n: LNode) => {
    const body = nodeBody(n)
    if (!ia) return body
    const hit = `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" fill="transparent"/>`
    const o = px(4)
    const hov = geo
      ? `<rect class="hov" x="${n.x - o}" y="${n.y - o}" width="${n.w + o * 2}" height="${n.h + o * 2}" rx="${px(6)}" fill="none" stroke="${SELECT}" stroke-width="1" vector-effect="non-scaling-stroke"/>`
      : ''
    return `<g data-node="${esc(n.spec.id)}"${lifted.has(n.spec.id) ? ' class="lift"' : ''}>${hit}${body}${hov}</g>`
  }

  const drawGroup = (g: Layout['groups'][number]) => {
    const look = GROUP_LOOK[g.spec.style ?? 'generic']
    const color = g.spec.color ?? (dark && look.dark ? look.dark : look.color)
    const iconRef = g.spec.icon ?? look.icon
    let out = `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="8" fill="${color}" fill-opacity="0.06" stroke="${color}" stroke-width="1.5"${look.dashed ? ' stroke-dasharray="7 5"' : ''}/>`
    out += image(iconRef, rtl ? g.x + g.w - GROUP_ICON : g.x, g.y, GROUP_ICON)
    if (labelsOn && g.spec.label) {
      const lx = groupLabelX(g.spec)
      out += rtl
        ? text(g.x + g.w - lx, g.y + GROUP_ICON / 2, g.spec.label, LABEL_SIZE, 600, t.text, 'end')
        : text(g.x + lx, g.y + GROUP_ICON / 2, g.spec.label, LABEL_SIZE, 600, t.text, 'start')
    }
    if (geo) out += `<rect class="hov" x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="8" fill="none" stroke="${SELECT}" stroke-width="1" vector-effect="non-scaling-stroke"/>`
    return ia ? `<g data-group="${esc(g.spec.id)}"${lifted.has(g.spec.id) ? ' class="lift"' : ''}>${out}</g>` : out
  }

  /** Invisible strips along every box's border and corners, so hovering an edge offers to resize it. */
  const resizeStrips = () => {
    if (!geo || !opts.handles) return ''
    const t2 = px(8)
    return layout.groups
      .map((g) => {
        const id = esc(g.spec.id)
        const r = (h: Handle, x: number, y: number, w: number, hh: number) =>
          `<rect data-handle="${h}" data-for="${id}" data-kind="group" x="${x}" y="${y}" width="${w}" height="${hh}" fill="transparent" style="cursor:${CURSOR[h]}"/>`
        const { x, y, w, h } = g
        return (
          r('n', x, y - t2 / 2, w, t2) +
          r('s', x, y + h - t2 / 2, w, t2) +
          r('w', x - t2 / 2, y, t2, h) +
          r('e', x + w - t2 / 2, y, t2, h) +
          r('nw', x - t2, y - t2, t2 * 2, t2 * 2) +
          r('ne', x + w - t2, y - t2, t2 * 2, t2 * 2) +
          r('sw', x - t2, y + h - t2, t2 * 2, t2 * 2) +
          r('se', x + w - t2, y + h - t2, t2 * 2, t2 * 2)
        )
      })
      .join('')
  }

  const dropHighlight = () => {
    const g = opts.drop && layout.groups.find((x) => x.spec.id === opts.drop)
    if (!g) return ''
    return `<rect x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="8" fill="${SELECT}" fill-opacity="0.06" stroke="${SELECT}" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/>`
  }

  const drawEdge = (e: LEdge) => {
    const pts = e.points.map((p) => `${p.x},${p.y}`).join(' ')
    const picked = opts.selection?.kind === 'edge' && opts.selection.id === e.index
    let out = ''
    if (geo) out += `<polyline data-edge="${e.index}" points="${pts}" fill="none" stroke="transparent" stroke-width="16"/>`
    out += `<polyline points="${pts}" fill="none" stroke="${picked ? SELECT : t.edge}" stroke-width="${picked ? 3 : 2}" stroke-linejoin="round"${e.dashed ? ' stroke-dasharray="7 5"' : ''} marker-end="url(#arrow)"${e.both ? ' marker-start="url(#arrow)"' : ''} pointer-events="none"/>`
    if (e.label && labelsOn) {
      const m = midpoint(e.points)
      const w = textWidth(e.label, SUB_SIZE, 600) + 16
      const hit = geo ? ` data-edge="${e.index}"` : ''
      out += `<rect x="${m.x - w / 2}" y="${m.y - 11}" width="${w}" height="22" rx="11" fill="${t.bg}" stroke="${t.edge}" stroke-opacity="0.5"${hit}/>`
      out += text(m.x, m.y, e.label, SUB_SIZE, 600, t.text, 'middle', hit)
    }
    return out
  }

  const boxFor = (id: string): { x: number; y: number; w: number; h: number } | undefined =>
    layout.nodes.find((n) => n.spec.id === id) ?? layout.groups.find((g) => g.spec.id === id)

  const selectionOutline = () => {
    const s = opts.selection
    if (!ia) return ''
    const ids = new Set(opts.marked ?? [])
    if (s && s.kind !== 'edge') ids.add(s.id)
    let out = ''
    for (const id of ids) {
      const box = boxFor(id)
      if (!box) continue
      const isGroup = layout.groups.some((g) => g.spec.id === id)
      const o = isGroup ? 0 : px(4)
      out += `<rect x="${box.x - o}" y="${box.y - o}" width="${box.w + o * 2}" height="${box.h + o * 2}" rx="${isGroup ? 8 : px(6)}" fill="none" stroke="${SELECT}" stroke-width="1.5" vector-effect="non-scaling-stroke" pointer-events="none"/>`
    }
    if (geo && opts.handles && s && s.kind !== 'edge' && ids.size === 1) {
      const box = boxFor(s.id)
      const node = s.kind === 'node' ? layout.nodes.find((n) => n.spec.id === s.id)?.spec : undefined
      if (box) {
        const o = s.kind === 'group' ? 0 : px(4)
        const x0 = box.x - o
        const y0 = box.y - o
        const x1 = box.x + box.w + o
        const y1 = box.y + box.h + o
        const at: Record<Handle, [number, number]> = {
          nw: [x0, y0], n: [(x0 + x1) / 2, y0], ne: [x1, y0], e: [x1, (y0 + y1) / 2],
          se: [x1, y1], s: [(x0 + x1) / 2, y1], sw: [x0, y1], w: [x0, (y0 + y1) / 2],
        }
        const hs = px(8)
        for (const h of handlesFor(s.kind, node)) {
          const [hx, hy] = at[h]
          out += `<rect data-handle="${h}" data-for="${esc(s.id)}" data-kind="${s.kind}" x="${hx - hs / 2}" y="${hy - hs / 2}" width="${hs}" height="${hs}" rx="${px(2)}" fill="#fff" stroke="${SELECT}" stroke-width="1.5" vector-effect="non-scaling-stroke" style="cursor:${CURSOR[h]}"/>`
        }
        if (opts.measure) {
          const size =
            node && (node.shape ?? 'icon') === 'icon'
              ? `${iconSize(node)} px`
              : node?.shape === 'card'
                ? `${Math.round(box.w)} px wide`
                : `${Math.round(box.w)} × ${Math.round(box.h)}`
          const fs = px(11)
          const bw = textWidth(size, 11, 600) / (opts.zoom || 1) + px(14)
          const bh = px(20)
          const bx = (x0 + x1) / 2 - bw / 2
          const by = y1 + px(10)
          out += `<g pointer-events="none"><rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="${bh / 2}" fill="${SELECT}"/>${text((x0 + x1) / 2, by + bh / 2, size, fs, 600, '#fff')}</g>`
        }
      }
    }
    return out
  }

  const guideLines = () =>
    (opts.guides ?? [])
      .map(
        (g) =>
          `<line x1="${g.x1}" y1="${g.y1}" x2="${g.x2}" y2="${g.y2}" stroke="${GUIDE}" stroke-width="1" vector-effect="non-scaling-stroke" pointer-events="none"/>`,
      )
      .join('')

  const groups = [...layout.groups].sort((a, b) => a.depth - b.depth)
  const body = `${groups.map(drawGroup).join('\n')}
${dropHighlight()}
${resizeStrips()}
${layout.edges.map(drawEdge).join('\n')}
${layout.nodes.map(drawNode).join('\n')}
${guideLines()}
${selectionOutline()}`

  const defs = [...symbols]
    .map(([ref, id]) => {
      const uri = data.get(ref)!
      return `<symbol id="${id}" viewBox="0 0 100 100"><image href="${uri}" xlink:href="${uri}" width="100" height="100"/></symbol>`
    })
    .join('') +
    [...pillDefs]
      .map(([gid, l]) => {
        const [a, b] = dark ? [0.3, 0.1] : [0.16, 0.05]
        return `<linearGradient id="${gid}-bg" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${l.base}" stop-opacity="${a}"/><stop offset="1" stop-color="${l.base}" stop-opacity="${b}"/></linearGradient>` +
          `<linearGradient id="${gid}-dot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${l.tint}"/><stop offset="1" stop-color="${l.base}"/></linearGradient>`
      })
      .join('')
  const style = ia && !geo ? `<style>[data-node],[data-group]{cursor:pointer}</style>` : ''
  // A faint dot grid behind the editor canvas — never part of an export.
  const dots = geo
    ? `<pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse" x="${ox % 16}" y="${oy % 16}"><circle cx="1" cy="1" r="${Math.max(0.6, px(1))}" fill="${t.sub}" fill-opacity="${dark ? 0.35 : 0.4}"/></pattern>`
    : ''
  const cx = W / 2 - (geo ? EDIT_SLACK / 2 : 0)

  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(FONT)}">
${style}<defs><marker id="arrow" viewBox="0 0 10 8" refX="9" refY="4" markerUnits="userSpaceOnUse" markerWidth="11" markerHeight="9" orient="auto-start-reverse"><path d="M0,0 L10,4 L0,8 z" fill="${t.edge}"/></marker>${dots}${defs}</defs>
${spec.background === 'transparent' && !geo ? '' : `<rect width="${W}" height="${H}" fill="${t.bg}"/>`}${geo ? `<rect width="${W}" height="${H}" fill="url(#dots)"/>` : ''}
${headLines.map((l, i) => text(cx, M + i * 30 + 15, l, 22, 700, t.text)).join('\n')}
<g transform="translate(${ox} ${oy})">
${body}
</g>
${capLines.map((l, i) => text(cx, M + headH + gh + 28 + i * 24 + 12, l, 16, 500, t.text)).join('\n')}
</svg>`
}

/** Point halfway along the polyline's length. */
function midpoint(pts: { x: number; y: number }[]) {
  let total = 0
  for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
  let left = total / 2
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y)
    if (left <= d && d > 0) {
      const f = left / d
      return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, y: pts[i - 1].y + (pts[i].y - pts[i - 1].y) * f }
    }
    left -= d
  }
  return pts[0]
}
