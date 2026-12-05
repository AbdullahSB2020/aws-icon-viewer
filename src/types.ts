export type Family = 'service' | 'category' | 'resource' | 'group'
/** What the sidebar can show: one Family, every Icon, or the user's Favorites. */
export type SidebarView = Family | 'all' | 'favorites'
export type IconSize = 16 | 32 | 48 | 64
export type VariantKey = 'default' | 'light' | 'dark'
export type FileKind = 'svg' | 'png' | 'png5x'

/** One concrete file on disk. `${stem}.svg` and `${stem}.png` always exist. */
export interface IconFile {
  /** directory relative to /aws-icons, e.g. "Architecture-Service-Icons_07312026/Arch_Compute/64" */
  dir: string
  /** basename without extension, e.g. "Arch_AWS-Lambda_64" */
  stem: string
  /** whether `${stem}@5x.png` also exists (size-64 service & category icons only) */
  hi5x: boolean
}

/** One logical icon, with every size/variant it ships in. */
export interface IconRecord {
  /** includes categoryId — two services are dual-categorized */
  id: string
  family: Family
  /** raw folder token, e.g. "Arch_Compute" */
  categoryId: string
  /** display label, e.g. "Compute" */
  category: string
  /** display name, e.g. "AWS Lambda" */
  name: string
  /** raw filename token, e.g. "AWS-Lambda" */
  slug: string
  /** resource family only, e.g. "Amazon EC2" */
  service?: string
  /** resource family only, e.g. "Thing Coffee-Pot" */
  resource?: string
  sizes: IconSize[]
  variants: VariantKey[]
  files: Partial<Record<VariantKey, Partial<Record<`${IconSize}`, IconFile>>>>
  /** pre-lowercased search haystack */
  terms: string
}

export interface CategoryInfo {
  id: string
  label: string
  count: number
}

export interface FamilyInfo {
  id: Family
  label: string
  count: number
  categories: CategoryInfo[]
}

export interface IconManifest {
  generatedAt: string
  counts: { total: number; byFamily: Record<Family, number> }
  families: FamilyInfo[]
  icons: IconRecord[]
}
