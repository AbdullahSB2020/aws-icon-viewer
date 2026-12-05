import type { IconFile, IconRecord, IconSize, VariantKey, FileKind } from '../types'

/**
 * `encodeURI`, NOT `encodeURIComponent`.
 *
 * Vite's static middleware matches request paths against an `encodeURI`-style
 * table, so the two must agree exactly:
 *   - a literal space (`Res_..._Map _48.svg`) MUST become `%20`, or it 404s
 *   - `@` (`..._64@5x.png`) and `&` (`...Appliances-&-Software...`) MUST stay
 *     raw — `%40`/`%26` fall through to the SPA fallback and return index.html
 * encodeURI does exactly that, and leaves `/` intact so the whole path can go
 * through in one call. build-manifest.mjs asserts no filename contains the
 * characters this would fail to escape (`#`, `?`, `%`).
 */
export function iconUrl(file: IconFile, kind: FileKind): string {
  return encodeURI(`/aws-icons/${file.dir}/${rawName(file.stem, kind)}`)
}

/** The RAW filename — for `download` attributes and zip entries, never for an href. */
export function rawName(stem: string, kind: FileKind): string {
  return kind === 'png5x' ? `${stem}@5x.png` : `${stem}.${kind}`
}

/** Source-tree-relative path, for the zip layout and "copy path". */
export function rawPath(file: IconFile, kind: FileKind): string {
  return `${file.dir}/${rawName(file.stem, kind)}`
}

/**
 * One resolver for every family. Handles AWS-Marketplace (light+dark, NO default)
 * and the group icons (default+dark) through the same path.
 */
export function pickVariant(icon: IconRecord, preferDark: boolean): VariantKey {
  const order: VariantKey[] = preferDark
    ? ['dark', 'default', 'light']
    : ['default', 'light', 'dark']
  return order.find((v) => icon.variants.includes(v)) ?? icon.variants[0]
}

/** Resource icons are 48-only and group icons 32-only, so the toolbar size is a *preference*. */
export function pickSize(icon: IconRecord, pref: IconSize | 'auto'): IconSize {
  if (pref !== 'auto' && icon.sizes.includes(pref)) return pref
  return icon.sizes[icon.sizes.length - 1]
}

/** Size map for a variant, falling back to the icon's first declared variant. */
export function filesFor(
  icon: IconRecord,
  variant: VariantKey,
): Partial<Record<`${IconSize}`, IconFile>> {
  return icon.files[variant] ?? icon.files[icon.variants[0]] ?? {}
}

/**
 * Largest file available for a variant — the detail drawer's hero image.
 * Returns undefined rather than asserting: callers must handle the gap.
 */
export function largestFile(icon: IconRecord, variant: VariantKey): IconFile | undefined {
  const bySize = filesFor(icon, variant)
  // Integer-like keys iterate ascending, so the last entry is the largest size.
  return bySize[`${pickSize(icon, 'auto')}`] ?? Object.values(bySize).at(-1)
}

/**
 * The grid's resolver. Non-optional because build-manifest.mjs asserts every
 * record has at least one variant and one size, and pickVariant only ever
 * returns a variant the icon declares.
 */
export function resolveFile(
  icon: IconRecord,
  preferDark: boolean,
  sizePref: IconSize | 'auto',
): IconFile {
  const variant = pickVariant(icon, preferDark)
  const bySize = filesFor(icon, variant)
  const size = pickSize(icon, sizePref)
  const file = bySize[`${size}`] ?? Object.values(bySize).at(-1)
  if (!file) throw new Error(`no file for ${icon.id} (${variant}, ${size})`)
  return file
}
