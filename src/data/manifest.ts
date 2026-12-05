import raw from './icons.json'
import type { Family, IconManifest, IconRecord } from '../types'

// The generator's output is structurally correct by construction (it asserts
// counts and shapes on every run); this cast keeps tsc from inferring a
// multi-megabyte literal type for 809 records.
export const manifest = raw as unknown as IconManifest

export const icons: IconRecord[] = manifest.icons
export const families = manifest.families

export const FAMILY_BY_ID = new Map(families.map((f) => [f.id, f]))

export function categoryLabel(family: Family | 'all', categoryId: string): string {
  if (categoryId === 'all') return 'All categories'
  for (const f of families) {
    if (family !== 'all' && f.id !== family) continue
    const c = f.categories.find((c) => c.id === categoryId)
    if (c) return c.label
  }
  return categoryId
}
