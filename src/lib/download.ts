import { downloadZip } from 'client-zip'
import type { FileKind, IconFile } from '../types'
import { iconUrl, rawName, rawPath } from './urls'
import { trimPng, trimSvg } from './trim'

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: filename })
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}

/** An original file with its built-in margin cropped away, so the image ends at the artwork's edges. */
export async function fetchTrimmed(file: IconFile, kind: FileKind): Promise<Blob> {
  const res = await fetch(iconUrl(file, kind))
  if (!res.ok) throw new Error(`${res.status} fetching ${rawName(file.stem, kind)}`)
  if (kind === 'svg') return new Blob([await trimSvg(await res.text())], { type: 'image/svg+xml' })
  return trimPng(await res.blob())
}

/** Downloads one file (SVG, PNG or PNG @5x), trimmed, under its raw AWS filename. */
export async function downloadFile(file: IconFile, kind: FileKind) {
  saveBlob(await fetchTrimmed(file, kind), rawName(file.stem, kind))
}

export async function copyText(text: string) {
  await navigator.clipboard.writeText(text)
}

/** Fetch an icon's SVG markup so it can go straight into a design tool or JSX. */
export async function fetchSvgSource(file: IconFile): Promise<string> {
  const res = await fetch(iconUrl(file, 'svg'))
  if (!res.ok) throw new Error(`${res.status} fetching ${rawName(file.stem, 'svg')}`)
  return res.text()
}

export async function copySvgSource(file: IconFile) {
  await copyText(await fetchSvgSource(file))
}

export async function copyDataUri(file: IconFile) {
  const svg = await fetchSvgSource(file)
  await copyText(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`)
}

/** `Arch_AWS-Lambda_64` -> `ArchAwsLambda64`, a legal React component name. */
function componentName(stem: string) {
  const cleaned = stem.replace(/[^a-zA-Z0-9]+(.)?/g, (_, c: string | undefined) =>
    c ? c.toUpperCase() : '',
  )
  const pascal = cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
  return /^\d/.test(pascal) ? `Icon${pascal}` : pascal
}

export async function copyReactComponent(file: IconFile) {
  const svg = await fetchSvgSource(file)
  const jsx = svg
    .replace(/<\?xml[\s\S]*?\?>\s*/g, '')
    .replace(/<!--[\s\S]*?-->\s*/g, '')
    // Camel-case ONLY attribute names (anchored on the leading space and the
    // trailing `=`), never ids, titles or path data. Across all 1852 icons the
    // full set is stroke-width, fill-rule, clip-path, clip-rule and xmlns:xlink
    // — which map to strokeWidth, fillRule, clipPath, clipRule and xmlnsXlink.
    .replace(/\s([a-zA-Z]+(?:[-:][a-zA-Z]+)+)=/g, (m, name: string) =>
      /^(?:data|aria)-/.test(name)
        ? m
        : ' ' + name.replace(/[-:]([a-zA-Z])/g, (_, c: string) => c.toUpperCase()) + '=',
    )
    .replace(/<svg /, '<svg {...props} ')
    .trim()
  await copyText(
    `export function ${componentName(file.stem)}(props: React.SVGProps<SVGSVGElement>) {\n` +
      `  return (\n    ${jsx.replace(/\n/g, '\n    ')}\n  )\n}\n`,
  )
}

export interface ZipEntry {
  file: IconFile
  kind: FileKind
}

/**
 * Streams entries into client-zip as they arrive. STORE (no deflate) keeps the
 * main thread free — PNGs are already compressed and the SVGs are ~1KB each.
 */
async function* zipEntries(entries: ZipEntry[], onProgress: (done: number) => void) {
  const CONCURRENCY = 10 // never fire 800 fetches at once
  for (let i = 0; i < entries.length; i += CONCURRENCY) {
    const slice = entries.slice(i, i + CONCURRENCY)
    const blobs = await Promise.all(slice.map((e) => fetchTrimmed(e.file, e.kind)))
    for (let j = 0; j < slice.length; j++) {
      // Mirror the source tree, with RAW (unencoded) entry names.
      yield { name: rawPath(slice[j].file, slice[j].kind), input: blobs[j] }
      onProgress(i + j + 1)
    }
  }
}

export async function downloadZipOf(
  entries: ZipEntry[],
  filename: string,
  onProgress: (done: number) => void = () => {},
) {
  const blob = await downloadZip(zipEntries(entries, onProgress)).blob()
  saveBlob(blob, filename)
}
