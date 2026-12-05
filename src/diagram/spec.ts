export type Direction = 'ltr' | 'rtl' | 'down' | 'up'

export type NodeShape = 'icon' | 'card' | 'cores' | 'placement'
export type Placement = 'az' | 'regional' | 'global'

export interface NodeSpec {
  id: string
  /** Icon display name, e.g. "Amazon EC2 AMI". Prefix with a family to disambiguate: "resource:Amazon EC2 Auto Scaling". */
  icon?: string
  label?: string
  /** Smaller second line under the label. */
  sub?: string
  /** "icon" (default): icon with text underneath. "card": rounded box, good for concepts. "cores": grid of CPU cores, some reserved. "placement": a scope pill (AZ / Regional / Global). */
  shape?: NodeShape
  /** shape "placement" only: which scope the pill shows. `label` overrides its text, `sub` adds a detail after a divider. */
  placement?: Placement
  /** shape "cores" only: how many of `total` cores are taken (red) vs left for you (green). */
  cores?: { total: number; reserved: number; reservedLabel?: string; freeLabel?: string }
  /** Accent color for cards, CPU cores and placement pills (hex). */
  color?: string
  /** shape "placement" only: overrides the pill's label color (hex). */
  textColor?: string
  /** shape "icon" only: edge length of the icon artwork. Default 64. */
  size?: number
  /** shape "card" only: card width. Default 176. */
  width?: number
}

export type EdgeSpec =
  | [from: string, to: string]
  | [from: string, to: string, label: string]
  | { from: string; to: string; label?: string; dashed?: boolean; both?: boolean }

export type GroupStyle =
  | 'cloud'
  | 'region'
  | 'availability-zone'
  | 'vpc'
  | 'public-subnet'
  | 'private-subnet'
  | 'auto-scaling'
  | 'ec2'
  | 'datacenter'
  | 'server'
  | 'account'
  | 'generic'

export interface GroupSpec {
  id: string
  label?: string
  style?: GroupStyle
  /** Overrides the style's default group icon. */
  icon?: string
  /** Overrides the style's border color. */
  color?: string
  /** Node ids and/or other group ids. */
  contains: string[]
  /** Extra room inside the border on each side, beyond what the contents need (set by resizing the box). */
  pad?: { top?: number; right?: number; bottom?: number; left?: number }
}

export interface DiagramSpec {
  title?: string
  /** Big text above the diagram (drawn into the image). */
  heading?: string
  /** Text under the diagram — the takeaway line. */
  caption?: string
  /** Reading direction of the flow. "rtl" flows right-to-left and mirrors group headers. */
  direction?: Direction
  theme?: 'dark' | 'light'
  /** false hides all text — icons and arrows only. */
  labels?: boolean
  background?: 'solid' | 'transparent'
  /** "grid" ignores edges/groups and lays nodes out in rows. Default: grid if there are no edges or groups, else flow. */
  layout?: 'flow' | 'grid'
  /** Grid mode only. Default: min(node count, 5). */
  columns?: number
  nodes: NodeSpec[]
  /** Hand-placed top-left corner per node id. Once every node has one, auto layout is bypassed. */
  positions?: Record<string, { x: number; y: number }>
  edges?: EdgeSpec[]
  groups?: GroupSpec[]
}

export interface NormEdge {
  from: string
  to: string
  label?: string
  dashed?: boolean
  both?: boolean
}

export function normEdge(e: EdgeSpec): NormEdge {
  return Array.isArray(e) ? { from: e[0], to: e[1], label: e[2] } : e
}
