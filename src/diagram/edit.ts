import type { DiagramSpec, GroupSpec, NodeSpec, NormEdge } from './spec'
import { normEdge } from './spec'

export type Pt = { x: number; y: number }

export function uniqueId(spec: DiagramSpec, base: string): string {
  const taken = new Set([...spec.nodes.map((n) => n.id), ...(spec.groups ?? []).map((g) => g.id)])
  for (let i = 1; ; i++) if (!taken.has(`${base}${i}`)) return `${base}${i}`
}

/** Every node inside a group, including nodes of nested groups. */
export function nodesUnder(spec: DiagramSpec, groupId: string): string[] {
  const groups = new Map((spec.groups ?? []).map((g) => [g.id, g]))
  const nodeIds = new Set(spec.nodes.map((n) => n.id))
  const out = new Set<string>()
  const seen = new Set<string>()
  const walk = (id: string) => {
    if (seen.has(id)) return
    seen.add(id)
    for (const c of groups.get(id)?.contains ?? []) {
      if (groups.has(c)) walk(c)
      else if (nodeIds.has(c)) out.add(c)
    }
  }
  walk(groupId)
  return [...out]
}

/** Which box holds each node and box. Membership is a tree, so the first box that claims something wins. */
export function parentMap(spec: DiagramSpec): Map<string, string> {
  const parent = new Map<string, string>()
  for (const g of spec.groups ?? []) for (const c of g.contains) if (!parent.has(c)) parent.set(c, g.id)
  return parent
}

/** How many boxes each node and box sits inside — every level needs header room above it. */
export function depths(spec: DiagramSpec): Map<string, number> {
  const parent = parentMap(spec)
  const out = new Map<string, number>()
  for (const id of parent.keys()) {
    let d = 0
    for (let p = parent.get(id); p && d < 20; p = parent.get(p)) d++
    out.set(id, d)
  }
  return out
}

export function addNode(spec: DiagramSpec, node: NodeSpec, pos: Pt): DiagramSpec {
  return { ...spec, nodes: [...spec.nodes, node], positions: { ...spec.positions, [node.id]: pos } }
}

export function updateNode(spec: DiagramSpec, id: string, patch: Partial<NodeSpec>): DiagramSpec {
  return { ...spec, nodes: spec.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) }
}

export function updateGroup(spec: DiagramSpec, id: string, patch: Partial<GroupSpec>): DiagramSpec {
  return { ...spec, groups: (spec.groups ?? []).map((g) => (g.id === id ? { ...g, ...patch } : g)) }
}

const touches = (e: NormEdge, id: string) => e.from === id || e.to === id

export function removeNode(spec: DiagramSpec, id: string): DiagramSpec {
  const positions = { ...spec.positions }
  delete positions[id]
  return {
    ...spec,
    nodes: spec.nodes.filter((n) => n.id !== id),
    positions,
    edges: (spec.edges ?? []).filter((e) => !touches(normEdge(e), id)),
    groups: (spec.groups ?? []).map((g) => ({ ...g, contains: g.contains.filter((c) => c !== id) })),
  }
}

/** Removes the box only; what was inside stays where it is and moves up into the box that held it. */
export function removeGroup(spec: DiagramSpec, id: string): DiagramSpec {
  const inner = (spec.groups ?? []).find((g) => g.id === id)?.contains ?? []
  return {
    ...spec,
    edges: (spec.edges ?? []).filter((e) => !touches(normEdge(e), id)),
    groups: (spec.groups ?? [])
      .filter((g) => g.id !== id)
      .map((g) => ({ ...g, contains: g.contains.flatMap((c) => (c === id ? inner : [c])) })),
  }
}

/** Drops ids that another selected box already holds — the box brings them along by itself. */
export function outermost(spec: DiagramSpec, ids: string[]): string[] {
  const parent = parentMap(spec)
  const picked = new Set(ids)
  return ids.filter((id) => {
    for (let p = parent.get(id), i = 0; p && i < 20; p = parent.get(p), i++) if (picked.has(p)) return false
    return true
  })
}

/** True when `id` sits inside `root`, or is `root` itself. */
function within(spec: DiagramSpec, id: string, root: string): boolean {
  const parent = parentMap(spec)
  for (let p: string | undefined = id, i = 0; p && i < 20; p = parent.get(p), i++) if (p === root) return true
  return false
}

/**
 * Wraps nodes and boxes in a new box. The new box takes their place: inside the box that held all of
 * them, or at the top level when the selection came from more than one.
 */
export function wrapInGroup(spec: DiagramSpec, ids: string[], group: Omit<GroupSpec, 'contains'>): DiagramSpec {
  const inner = outermost(spec, ids)
  if (!inner.length) return spec
  const taken = new Set(inner)
  const holders = new Set<string>()
  for (const g of spec.groups ?? []) for (const c of g.contains) if (taken.has(c)) holders.add(g.id)
  const host = holders.size === 1 ? [...holders][0] : null
  const groups = (spec.groups ?? []).map((g) => {
    const contains = g.contains.filter((c) => !taken.has(c))
    return { ...g, contains: g.id === host ? [...contains, group.id] : contains }
  })
  return { ...spec, groups: [...groups, { ...group, contains: inner }] }
}

/** Puts nodes and boxes inside a box, taking them out of whatever held them. A box can't go inside itself. */
export function moveInto(spec: DiagramSpec, ids: string[], groupId: string): DiagramSpec {
  const moving = outermost(spec, ids).filter((id) => id !== groupId && !within(spec, groupId, id))
  if (!moving.length) return spec
  const taken = new Set(moving)
  return {
    ...spec,
    groups: (spec.groups ?? []).map((g) => {
      const contains = g.contains.filter((c) => !taken.has(c))
      return { ...g, contains: g.id === groupId ? [...contains, ...moving] : contains }
    }),
  }
}

/** Takes nodes and boxes out of whatever box holds them; they stay where they are on the canvas. */
export function takeOut(spec: DiagramSpec, ids: string[]): DiagramSpec {
  const taken = new Set(ids)
  return { ...spec, groups: (spec.groups ?? []).map((g) => ({ ...g, contains: g.contains.filter((c) => !taken.has(c)) })) }
}

export function addEdge(spec: DiagramSpec, from: string, to: string): DiagramSpec {
  return { ...spec, edges: [...(spec.edges ?? []), [from, to]] }
}

export function updateEdge(spec: DiagramSpec, index: number, patch: Partial<NormEdge>): DiagramSpec {
  return { ...spec, edges: (spec.edges ?? []).map((e, i) => (i === index ? { ...normEdge(e), ...patch } : e)) }
}

export function removeEdge(spec: DiagramSpec, index: number): DiagramSpec {
  return { ...spec, edges: (spec.edges ?? []).filter((_, i) => i !== index) }
}

/** A stand-alone spec holding just one node, or one box with everything inside it, at the positions given. */
export function cropSpec(spec: DiagramSpec, positions: Record<string, Pt>, kind: 'node' | 'group', id: string): DiagramSpec | null {
  const groups = spec.groups ?? []
  const groupIds = new Set<string>()
  const nodeIds = new Set<string>()
  if (kind === 'node') nodeIds.add(id)
  else {
    for (const n of nodesUnder(spec, id)) nodeIds.add(n)
    const walk = (gid: string) => {
      if (groupIds.has(gid)) return
      groupIds.add(gid)
      for (const c of groups.find((g) => g.id === gid)?.contains ?? []) if (groups.some((g) => g.id === c)) walk(c)
    }
    walk(id)
  }
  const nodes = spec.nodes.filter((n) => nodeIds.has(n.id) && positions[n.id])
  if (!nodes.length) return null
  const keep = (x: string) => nodeIds.has(x) || groupIds.has(x)
  const { heading: _h, caption: _c, ...rest } = spec
  void _h
  void _c
  return {
    ...rest,
    layout: 'flow',
    nodes,
    positions: Object.fromEntries(nodes.map((n) => [n.id, positions[n.id]])),
    groups: groups.filter((g) => groupIds.has(g.id)).map((g) => ({ ...g, contains: g.contains.filter(keep) })),
    edges: (spec.edges ?? []).filter((e) => {
      const n = normEdge(e)
      return keep(n.from) && keep(n.to)
    }),
  }
}

/** Every node and box inside a box, at any depth. */
export function descendants(spec: DiagramSpec, groupId: string): string[] {
  const groups = new Map((spec.groups ?? []).map((g) => [g.id, g]))
  const out = new Set<string>()
  const walk = (id: string) => {
    for (const c of groups.get(id)?.contains ?? []) {
      if (out.has(c)) continue
      out.add(c)
      if (groups.has(c)) walk(c)
    }
  }
  walk(groupId)
  return [...out]
}

/**
 * Moves items into `target` (null = the top level) as a drag drops them there. Returns null when that would
 * leave a box empty — a box with nothing in it has nowhere to be drawn.
 */
export function regroup(spec: DiagramSpec, ids: string[], target: string | null): DiagramSpec | null {
  const parent = parentMap(spec)
  const moving = ids.filter((id) => (parent.get(id) ?? null) !== target)
  if (!moving.length) return spec
  const next = target ? moveInto(spec, moving, target) : takeOut(spec, moving)
  const emptied = (next.groups ?? []).some((g) => !g.contains.length && (spec.groups ?? []).find((o) => o.id === g.id)?.contains.length)
  return emptied ? null : next
}
