import type { Family, IconRecord } from '../types'
import { icons } from '../data/manifest'
import { iconUrl, resolveFile } from '../lib/urls'
import type { GroupStyle } from './spec'

// Name collisions (e.g. "Amazon EC2 Auto Scaling" is both a service and a resource) resolve in this order.
const FAMILY_PRIORITY: Family[] = ['service', 'resource', 'group', 'category']

const byName = new Map<string, IconRecord[]>()
for (const i of icons) {
  const k = i.name.toLowerCase()
  byName.set(k, [...(byName.get(k) ?? []), i])
}
for (const list of byName.values()) {
  list.sort((a, b) => FAMILY_PRIORITY.indexOf(a.family) - FAMILY_PRIORITY.indexOf(b.family))
}

/** "Amazon EC2 AMI", "resource:Amazon EC2 Auto Scaling", or a full record id. */
export function findIcon(ref: string): IconRecord | null {
  const s = ref.trim()
  const byId = icons.find((i) => i.id === s)
  if (byId) return byId
  const m = /^(service|resource|group|category):(.+)$/i.exec(s)
  const list = byName.get((m ? m[2] : s).toLowerCase()) ?? []
  return (m ? list.find((i) => i.family === m[1].toLowerCase()) : list[0]) ?? null
}

/** The shortest reference that findIcon resolves back to this exact record. */
export function iconRefFor(rec: IconRecord): string {
  const list = byName.get(rec.name.toLowerCase()) ?? []
  return list[0] === rec ? rec.name : `${rec.family}:${rec.name}`
}

/** "Amazon EC2" → "EC2", "AWS Lambda" → "Lambda": compact default labels for icons added by hand. */
export function shortName(rec: IconRecord): string {
  return rec.name.replace(/^(Amazon|AWS)\s+/, '')
}

export interface GroupLook {
  icon: string
  /** Border color; `dark` is used on dark backgrounds where the AWS color would vanish. */
  color: string
  dark?: string
  dashed: boolean
}

// Colors follow the AWS Architecture Icons group guidelines.
export const GROUP_LOOK: Record<GroupStyle, GroupLook> = {
  cloud: { icon: 'AWS Cloud', color: '#232F3E', dark: '#C5CCD6', dashed: false },
  region: { icon: 'Region', color: '#00A4A6', dashed: true },
  // AWS draws an Availability Zone as a dashed box with a title and no corner icon.
  'availability-zone': { icon: '', color: '#00A4A6', dashed: true },
  vpc: { icon: 'Virtual private cloud VPC', color: '#8C4FFF', dashed: false },
  'public-subnet': { icon: 'Public subnet', color: '#7AA116', dashed: false },
  'private-subnet': { icon: 'Private subnet', color: '#00A4A6', dashed: false },
  'auto-scaling': { icon: 'Auto Scaling group', color: '#ED7100', dashed: true },
  ec2: { icon: 'EC2 instance contents', color: '#ED7100', dashed: false },
  datacenter: { icon: 'Corporate data center', color: '#7D8998', dashed: false },
  server: { icon: 'Server contents', color: '#7D8998', dashed: false },
  account: { icon: 'AWS Account', color: '#E7157B', dashed: false },
  generic: { icon: '', color: '#7D8998', dashed: true },
}

const cache = new Map<string, Promise<string | null>>()

/** Icon artwork as a data URI, so exported SVGs are self-contained. null if it can't be loaded. */
export function loadIconData(rec: IconRecord, dark: boolean): Promise<string | null> {
  const file = resolveFile(rec, dark, 'auto')
  const url = iconUrl(file, 'svg')
  let p = cache.get(url)
  if (!p) {
    p = fetch(url)
      .then((r) => (r.ok ? r.text() : ''))
      // Vite's SPA fallback answers unknown paths with index.html, so check it's really an SVG.
      .then((t) => (t.includes('<svg') ? toDataUri(t) : null))
      .catch(() => null)
    cache.set(url, p)
  }
  return p
}

function toDataUri(svg: string): string {
  const bytes = new TextEncoder().encode(svg)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return `data:image/svg+xml;base64,${btoa(bin)}`
}
