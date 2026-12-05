import type { ElkNode, ElkExtendedEdge } from 'elkjs/lib/elk-api'
import type { DiagramSpec, GroupSpec, NodeSpec, NormEdge, Placement } from './spec'
import { normEdge } from './spec'
import { GROUP_LOOK } from './icons'

export const FONT =
  "-apple-system, 'SF Pro Text', 'Segoe UI', 'Helvetica Neue', Arial, 'Geeza Pro', 'Noto Naskh Arabic', sans-serif"

export const ICON = 64
export const CARD_ICON = 48
export const GROUP_ICON = 32
export const LABEL_SIZE = 15
export const SUB_SIZE = 13
export const LINE_LABEL = 19
export const LINE_SUB = 17
export const CORES_COLS = 8
export const CORE = 16
export const CORE_GAP = 4
export const LEGEND_ROW = 18
export const CORES_W = 200

export interface LNode {
  spec: NodeSpec
  x: number
  y: number
  w: number
  h: number
  lines: string[]
  sub: string[]
}

export interface LGroup {
  spec: GroupSpec
  x: number
  y: number
  w: number
  h: number
  depth: number
}

export interface LEdge {
  /** Position in the spec's `edges` array. */
  index: number
  points: { x: number; y: number }[]
  label?: string
  dashed?: boolean
  both?: boolean
}

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export interface Layout {
  /** Set for hand-placed layouts: the extent of everything drawn. */
  free?: Bounds
  width: number
  height: number
  nodes: LNode[]
  groups: LGroup[]
  edges: LEdge[]
  warnings: string[]
}

let ctx: CanvasRenderingContext2D | null = null
export function textWidth(text: string, size: number, weight: number): number {
  ctx ??= document.createElement('canvas').getContext('2d')!
  ctx.font = `${weight} ${size}px ${FONT}`
  return ctx.measureText(text).width
}

export function wrap(text: string, maxW: number, size: number, weight: number): string[] {
  const out: string[] = []
  for (const para of text.split('\n')) {
    let cur = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = cur ? `${cur} ${word}` : word
      if (cur && textWidth(next, size, weight) > maxW) {
        out.push(cur)
        cur = word
      } else cur = next
    }
    if (cur) out.push(cur)
  }
  return out
}

/** Room a box keeps around its contents; the top strip is where its header is drawn. */
export const GROUP_PAD = { top: 52, side: 24, bottom: 24 }

/** Where a box's title starts, measured from its left edge: after the corner icon, or at the border when it has none. */
export function groupLabelX(g: GroupSpec): number {
  return g.icon ?? GROUP_LOOK[g.style ?? 'generic'].icon ? GROUP_ICON + 8 : 12
}

/** Narrowest a box can be and still fit its own header. */
export function groupHeaderWidth(g: GroupSpec, labels: boolean): number {
  const label = labels && g.label ? textWidth(g.label, LABEL_SIZE, 600) : 0
  return Math.ceil(groupLabelX(g) + label + 24)
}

export const CARD_W = 176

/** Edge length of an icon node's artwork. */
export const iconSize = (spec: NodeSpec) => spec.size ?? ICON

/** A box's padding on each side: the fixed room around its contents plus whatever resizing added. */
export function groupPad(g: GroupSpec) {
  const p = g.pad ?? {}
  return {
    top: GROUP_PAD.top + (p.top ?? 0),
    right: GROUP_PAD.side + (p.right ?? 0),
    bottom: GROUP_PAD.bottom + (p.bottom ?? 0),
    left: GROUP_PAD.side + (p.left ?? 0),
  }
}

export const PILL_H = 34
export const PILL_DOT = 24
export const PILL_LABEL = 14
export const PILL_PAD = 5
export const PILL_GAP = 8
export const PILL_DIVIDER_GAP = 10
export const PILL_END = 14
export const PLACEMENT_TEXT: Record<Placement, string> = { az: 'AZ', regional: 'Regional', global: 'Global' }

/** Horizontal layout of a placement pill: where the label, divider and sub text start. */
export function pillParts(spec: NodeSpec, labels: boolean) {
  const label = labels ? (spec.label || PLACEMENT_TEXT[spec.placement ?? 'regional']) : ''
  const sub = labels ? (spec.sub ?? '') : ''
  const labelX = PILL_PAD + PILL_DOT + PILL_GAP
  const labelW = label ? textWidth(label, PILL_LABEL, 700) : 0
  const dividerX = labelX + labelW + PILL_DIVIDER_GAP
  const subX = dividerX + PILL_DIVIDER_GAP
  const subW = sub ? textWidth(sub, SUB_SIZE, 500) : 0
  const w = sub ? subX + subW + PILL_END : label ? labelX + labelW + PILL_END : PILL_PAD * 2 + PILL_DOT
  return { label, sub, labelX, dividerX, subX, w: Math.ceil(w) }
}

export function measureNode(spec: NodeSpec, labels: boolean): LNode {
  if (spec.shape === 'placement') return { spec, x: 0, y: 0, w: pillParts(spec, labels).w, h: PILL_H, lines: [], sub: [] }
  const cores = spec.shape === 'cores'
  const card = spec.shape === 'card' || cores
  const cardW = spec.width ?? CARD_W
  const maxW = cores ? CORES_W - 24 : card ? cardW - 24 : 150
  const lines = labels && spec.label ? wrap(spec.label, maxW, LABEL_SIZE, 600) : []
  const sub = labels && spec.sub ? wrap(spec.sub, maxW, SUB_SIZE, 400) : []
  const textH = lines.length * LINE_LABEL + (sub.length ? (lines.length ? 2 : 0) + sub.length * LINE_SUB : 0)

  if (cores) {
    const rows = Math.ceil((spec.cores?.total ?? 16) / CORES_COLS)
    const gridH = rows * (CORE + CORE_GAP) - CORE_GAP
    const h = 14 + textH + (textH ? 10 : 0) + gridH + (labels ? 10 + 2 * LEGEND_ROW : 0) + 14
    return { spec, x: 0, y: 0, w: CORES_W, h, lines, sub }
  }
  if (card) {
    const iconH = spec.icon ? CARD_ICON : 0
    const h = 16 + iconH + (iconH && textH ? 10 : 0) + textH + 16
    return { spec, x: 0, y: 0, w: cardW, h: Math.max(h, 56), lines, sub }
  }
  const iconH = spec.icon ? iconSize(spec) : 0
  const tw = Math.max(0, ...lines.map((l) => textWidth(l, LABEL_SIZE, 600)), ...sub.map((l) => textWidth(l, SUB_SIZE, 400)))
  return {
    spec,
    x: 0,
    y: 0,
    w: Math.max(iconH, Math.ceil(tw) + 8),
    h: iconH + (iconH && textH ? 10 : 0) + textH,
    lines,
    sub,
  }
}

const DIRECTION = { ltr: 'RIGHT', rtl: 'LEFT', down: 'DOWN', up: 'UP' } as const

export async function layoutDiagram(spec: DiagramSpec): Promise<Layout> {
  const labels = spec.labels !== false
  const warnings: string[] = []
  const nodes = new Map<string, LNode>()
  for (const n of spec.nodes) {
    if (nodes.has(n.id)) warnings.push(`duplicate node id "${n.id}"`)
    else nodes.set(n.id, measureNode(n, labels))
  }
  const groupSpecs = new Map((spec.groups ?? []).map((g) => [g.id, g]))
  const edgesIn = (spec.edges ?? []).map(normEdge)

  const mode = spec.layout ?? (edgesIn.length || groupSpecs.size ? 'flow' : 'grid')
  if (mode === 'grid') return gridLayout(spec, [...nodes.values()], warnings)

  // Membership: each node/group has at most one parent group.
  const parentOf = new Map<string, string>()
  for (const g of groupSpecs.values()) {
    for (const c of g.contains) {
      if (!nodes.has(c) && !groupSpecs.has(c)) warnings.push(`group "${g.id}" contains unknown id "${c}"`)
      else if (parentOf.has(c)) warnings.push(`"${c}" is in more than one group`)
      else parentOf.set(c, g.id)
    }
  }

  const building = new Set<string>()
  const build = (id: string): ElkNode => {
    const g = groupSpecs.get(id)
    if (!g) {
      const n = nodes.get(id)!
      return { id, width: n.w, height: n.h }
    }
    building.add(id)
    const kids = g.contains.filter((c) => parentOf.get(c) === id && !building.has(c)).map(build)
    building.delete(id)
    const pad = groupPad(g)
    return {
      id,
      children: kids,
      layoutOptions: {
        'elk.padding': `[top=${pad.top},left=${pad.left},bottom=${pad.bottom},right=${pad.right}]`,
        'elk.nodeSize.constraints': 'MINIMUM_SIZE',
        'elk.nodeSize.minimum': `(${groupHeaderWidth(g, labels)}, 80)`,
      },
    }
  }

  const rootChildren = [...nodes.keys(), ...groupSpecs.keys()].filter((id) => !parentOf.has(id)).map(build)
  const known = new Set([...nodes.keys(), ...groupSpecs.keys()])
  const edges: ElkExtendedEdge[] = []
  const edgeMeta: (NormEdge & { index: number })[] = []
  edgesIn.forEach((e, index) => {
    if (!known.has(e.from) || !known.has(e.to)) warnings.push(`edge ${e.from} → ${e.to} refers to an unknown id`)
    else {
      edges.push({ id: `e${edges.length}`, sources: [e.from], targets: [e.to] })
      edgeMeta.push({ ...e, index })
    }
  })

  const hasEdgeLabels = edgeMeta.some((e) => e.label)
  const { default: ELK } = await import('elkjs/lib/elk.bundled.js')
  const graph: ElkNode = {
    id: 'root',
    children: rootChildren,
    edges,
    layoutOptions: {
      'elk.algorithm': 'layered',
      'elk.direction': DIRECTION[spec.direction ?? 'ltr'],
      'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
      'elk.edgeRouting': 'ORTHOGONAL',
      // Keep siblings in the order the spec declares them, so a spec author can steer the layout.
      'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      'elk.spacing.nodeNode': '48',
      'elk.layered.spacing.nodeNodeBetweenLayers': hasEdgeLabels ? '110' : '80',
      'elk.spacing.edgeNode': '24',
    },
  }
  const laid: ElkNode = await new ELK().layout(graph)

  const out: Layout = { width: laid.width ?? 0, height: laid.height ?? 0, nodes: [], groups: [], edges: [], warnings }
  const groupPos = new Map<string, { x: number; y: number }>()
  const walk = (parent: ElkNode, ox: number, oy: number, depth: number) => {
    for (const c of parent.children ?? []) {
      const x = ox + (c.x ?? 0)
      const y = oy + (c.y ?? 0)
      const g = groupSpecs.get(c.id)
      if (g) {
        out.groups.push({ spec: g, x, y, w: c.width ?? 0, h: c.height ?? 0, depth })
        groupPos.set(c.id, { x, y })
        walk(c, x, y, depth + 1)
      } else {
        const n = nodes.get(c.id)!
        out.nodes.push({ ...n, x, y })
      }
    }
  }
  walk(laid, 0, 0, 0)

  // ELK reports each edge relative to its container: the closest group holding both ends.
  const ancestors = (id: string) => {
    const list: string[] = []
    for (let p = parentOf.get(id); p && !list.includes(p); p = parentOf.get(p)) list.push(p)
    return list
  }
  laid.edges?.forEach((e, i) => {
    const s = (e as ElkExtendedEdge).sections?.[0]
    if (!s) return
    const meta = edgeMeta[i]
    const fromAnc = ancestors(meta.from)
    const toAnc = new Set(ancestors(meta.to))
    const container = fromAnc.find((a) => toAnc.has(a))
    const o = (container && groupPos.get(container)) || { x: 0, y: 0 }
    out.edges.push({
      index: meta.index,
      points: [s.startPoint, ...(s.bendPoints ?? []), s.endPoint].map((p) => ({ x: p.x + o.x, y: p.y + o.y })),
      label: meta.label,
      dashed: meta.dashed,
      both: meta.both,
    })
  })
  return out
}

function gridLayout(spec: DiagramSpec, list: LNode[], warnings: string[]): Layout {
  const cols = Math.max(1, Math.min(spec.columns ?? 5, list.length))
  const gap = 40
  const rtl = spec.direction === 'rtl'
  const rows: LNode[][] = []
  for (let i = 0; i < list.length; i += cols) rows.push(list.slice(i, i + cols))

  const rowW = rows.map((r) => r.reduce((s, n) => s + n.w, 0) + gap * (r.length - 1))
  const width = Math.max(...rowW, 0)
  let y = 0
  const nodes: LNode[] = []
  for (const [ri, row] of rows.entries()) {
    const rowH = Math.max(...row.map((n) => n.h))
    let x = (width - rowW[ri]) / 2
    for (const n of rtl ? [...row].reverse() : row) {
      nodes.push({ ...n, x, y })
      x += n.w + gap
    }
    y += rowH + gap
  }
  return { width, height: Math.max(0, y - gap), nodes, groups: [], edges: [], warnings }
}

// ---------------------------------------------------------------- hand-placed layout

export interface Box {
  x: number
  y: number
  w: number
  h: number
}
type Pt = { x: number; y: number }

/** True once every node has a saved position — the layout is then computed here, not by ELK. */
export function hasFreeform(spec: DiagramSpec): boolean {
  return spec.nodes.length > 0 && !!spec.positions && spec.nodes.every((n) => spec.positions![n.id])
}

/** Positions of every node in an auto layout, nudged in so there's room to drag left/up. */
export function positionsFrom(layout: Layout, pad = 60): Record<string, Pt> {
  return Object.fromEntries(layout.nodes.map((n) => [n.spec.id, { x: Math.round(n.x + pad), y: Math.round(n.y + pad) }]))
}

/** Where an edge attaches: the icon itself for icon nodes, the whole box otherwise. */
export function bodyBox(n: LNode): Box {
  if ((n.spec.shape ?? 'icon') === 'icon' && n.spec.icon) {
    const s = iconSize(n.spec)
    return { x: n.x + (n.w - s) / 2, y: n.y, w: s, h: s }
  }
  return { x: n.x, y: n.y, w: n.w, h: n.h }
}

function route(a: Box, b: Box): Pt[] {
  const ac = { x: a.x + a.w / 2, y: a.y + a.h / 2 }
  const bc = { x: b.x + b.w / 2, y: b.y + b.h / 2 }
  const dx = bc.x - ac.x
  const dy = bc.y - ac.y
  if (Math.abs(dx) >= Math.abs(dy)) {
    const sx = dx >= 0 ? a.x + a.w : a.x
    const tx = dx >= 0 ? b.x : b.x + b.w
    if (Math.abs(ac.y - bc.y) < 2) return [{ x: sx, y: ac.y }, { x: tx, y: bc.y }]
    const mx = (sx + tx) / 2
    return [{ x: sx, y: ac.y }, { x: mx, y: ac.y }, { x: mx, y: bc.y }, { x: tx, y: bc.y }]
  }
  const sy = dy >= 0 ? a.y + a.h : a.y
  const ty = dy >= 0 ? b.y : b.y + b.h
  if (Math.abs(ac.x - bc.x) < 2) return [{ x: ac.x, y: sy }, { x: bc.x, y: ty }]
  const my = (sy + ty) / 2
  return [{ x: ac.x, y: sy }, { x: ac.x, y: my }, { x: bc.x, y: my }, { x: bc.x, y: ty }]
}

/** Synchronous layout from `spec.positions`: groups wrap their contents, edges are re-routed. */
export function freeformLayout(spec: DiagramSpec): Layout {
  const labels = spec.labels !== false
  const warnings: string[] = []
  const nodes = new Map<string, LNode>()
  for (const n of spec.nodes) {
    if (nodes.has(n.id)) continue
    const p = spec.positions?.[n.id] ?? { x: 0, y: 0 }
    nodes.set(n.id, { ...measureNode(n, labels), x: p.x, y: p.y })
  }
  const gs = new Map((spec.groups ?? []).map((g) => [g.id, g]))

  const parentOf = new Map<string, string>()
  for (const g of gs.values()) for (const c of g.contains) if ((nodes.has(c) || gs.has(c)) && !parentOf.has(c)) parentOf.set(c, g.id)

  const boxes = new Map<string, Box>()
  for (const [id, n] of nodes) boxes.set(id, { x: n.x, y: n.y, w: n.w, h: n.h })
  const visiting = new Set<string>()
  const boxOf = (id: string): Box | null => {
    const known = boxes.get(id)
    if (known) return known
    const g = gs.get(id)
    if (!g || visiting.has(id)) return null
    visiting.add(id)
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const c of g.contains) {
      const b = boxOf(c)
      if (!b) continue
      minX = Math.min(minX, b.x)
      minY = Math.min(minY, b.y)
      maxX = Math.max(maxX, b.x + b.w)
      maxY = Math.max(maxY, b.y + b.h)
    }
    visiting.delete(id)
    if (minX === Infinity) return null
    const pad = groupPad(g)
    const box = {
      x: minX - pad.left,
      y: minY - pad.top,
      w: Math.max(maxX - minX + pad.left + pad.right, groupHeaderWidth(g, labels)),
      h: Math.max(maxY - minY + pad.top + pad.bottom, 80),
    }
    boxes.set(id, box)
    return box
  }

  const out: Layout = { width: 0, height: 0, nodes: [...nodes.values()], groups: [], edges: [], warnings }
  const depthOf = (id: string) => {
    let d = 0
    for (let p = parentOf.get(id); p && d < 20; p = parentOf.get(p)) d++
    return d
  }
  for (const g of gs.values()) {
    const b = boxOf(g.id)
    if (b) out.groups.push({ spec: g, ...b, depth: depthOf(g.id) })
  }

  ;(spec.edges ?? []).map(normEdge).forEach((e, index) => {
    const from = nodes.has(e.from) ? bodyBox(nodes.get(e.from)!) : boxOf(e.from)
    const to = nodes.has(e.to) ? bodyBox(nodes.get(e.to)!) : boxOf(e.to)
    if (!from || !to) return void warnings.push(`edge ${e.from} → ${e.to} refers to an unknown id`)
    out.edges.push({ index, points: route(from, to), label: e.label, dashed: e.dashed, both: e.both })
  })

  const all = [...boxes.values()]
  const free: Bounds = all.length
    ? {
        minX: Math.min(...all.map((b) => b.x)),
        minY: Math.min(...all.map((b) => b.y)),
        maxX: Math.max(...all.map((b) => b.x + b.w)),
        maxY: Math.max(...all.map((b) => b.y + b.h)),
      }
    : { minX: 0, minY: 0, maxX: 0, maxY: 0 }
  out.free = free
  out.width = free.maxX
  out.height = free.maxY
  return out
}
