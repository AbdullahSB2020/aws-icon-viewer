import { parse, svgDataUrl, viewBoxOf } from './customize'

/** Pixel bounds of everything not fully transparent; x1/y1 are exclusive. */
interface Bounds {
  x0: number
  y0: number
  x1: number
  y1: number
}

function alphaBounds(ctx: CanvasRenderingContext2D, w: number, h: number): Bounds | null {
  const { data } = ctx.getImageData(0, 0, w, h)
  let x0 = w
  let y0 = h
  let x1 = 0
  let y1 = 0
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] === 0) continue
      if (x < x0) x0 = x
      if (x >= x1) x1 = x + 1
      if (y < y0) y0 = y
      if (y >= y1) y1 = y + 1
    }
  }
  return x1 > x0 && y1 > y0 ? { x0, y0, x1, y1 } : null
}

function canvas2d(w: number, h: number) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  return { canvas, ctx: canvas.getContext('2d', { willReadFrequently: true })! }
}

/** Long side the SVG is rasterized at to find its edges — 1/1024 of the viewBox is plenty of precision. */
const PROBE = 1024

/**
 * Shrinks an SVG's viewBox to the artwork's visible edges, so the file has no
 * built-in margin. Edges come from rendered pixels rather than getBBox, which
 * ignores stroke width (104 of the icons are stroked) and masks/clip paths.
 * Full-bleed icons (service tiles) come back unchanged.
 */
export async function trimSvg(source: string): Promise<string> {
  const svg = parse(source)
  if (!svg) return source
  const vb = viewBoxOf(svg)
  const scale = PROBE / Math.max(vb.width, vb.height)
  const w = Math.round(vb.width * scale)
  const h = Math.round(vb.height * scale)

  // Render at the probe size so the vector is rasterized crisp, not upscaled.
  const probe = svg.cloneNode(true) as SVGSVGElement
  probe.setAttribute('width', String(w))
  probe.setAttribute('height', String(h))
  const img = new Image()
  img.src = svgDataUrl(new XMLSerializer().serializeToString(probe))
  await img.decode()
  const { ctx } = canvas2d(w, h)
  ctx.drawImage(img, 0, 0, w, h)

  const b = alphaBounds(ctx, w, h)
  if (!b || (b.x0 === 0 && b.y0 === 0 && b.x1 === w && b.y1 === h)) return source

  const r = (n: number) => +n.toFixed(3)
  const x = r(vb.x + (b.x0 * vb.width) / w)
  const y = r(vb.y + (b.y0 * vb.height) / h)
  const width = r(((b.x1 - b.x0) * vb.width) / w)
  const height = r(((b.y1 - b.y0) * vb.height) / h)
  svg.setAttribute('viewBox', `${x} ${y} ${width} ${height}`)
  svg.setAttribute('width', `${width}px`)
  svg.setAttribute('height', `${height}px`)
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg)
}

/** Crops a PNG to its non-transparent pixels. Already-tight images come back as the same blob. */
export async function trimPng(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob)
  const { width: w, height: h } = bitmap
  const { ctx } = canvas2d(w, h)
  ctx.drawImage(bitmap, 0, 0)
  bitmap.close()

  const b = alphaBounds(ctx, w, h)
  if (!b || (b.x0 === 0 && b.y0 === 0 && b.x1 === w && b.y1 === h)) return blob

  const out = canvas2d(b.x1 - b.x0, b.y1 - b.y0)
  out.ctx.drawImage(ctx.canvas, -b.x0, -b.y0)
  return new Promise((resolve, reject) =>
    out.canvas.toBlob((p) => (p ? resolve(p) : reject(new Error('PNG encoding failed'))), 'image/png'),
  )
}
