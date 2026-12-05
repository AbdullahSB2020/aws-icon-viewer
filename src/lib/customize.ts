const SVG_NS = 'http://www.w3.org/2000/svg'

export type Paint =
  | { kind: 'original' }
  | { kind: 'solid'; color: string }
  | { kind: 'gradient'; from: string; to: string; angle: number }

export interface Customization {
  transparent: boolean
  paint: Paint
}

export const NO_CUSTOMIZATION: Customization = { transparent: false, paint: { kind: 'original' } }

export function isCustomized(c: Customization) {
  return c.transparent || c.paint.kind !== 'original'
}

interface Box {
  x: number
  y: number
  width: number
  height: number
}

export function viewBoxOf(svg: SVGSVGElement): Box {
  const [x, y, width, height] = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
  if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) return { x, y, width, height }
  return { x: 0, y: 0, width: parseFloat(svg.getAttribute('width') ?? '64'), height: parseFloat(svg.getAttribute('height') ?? '64') }
}

const num = (el: Element, attr: string) => parseFloat(el.getAttribute(attr) ?? '0') || 0

/**
 * The background tile: every `<rect>` drawn before the first non-rect shape that
 * covers at least 70% of the viewBox. That catches the full-bleed square on
 * service/group icons and the inset tile + border frame on category icons, and
 * finds nothing on resource icons, which have no background.
 */
export function findBackground(svg: SVGSVGElement): Element[] {
  const vb = viewBoxOf(svg)
  const found: Element[] = []
  for (const el of svg.querySelectorAll('rect, path, circle, ellipse, polygon, polyline, line, text, use, image')) {
    if (el.closest('defs, mask, clipPath, pattern')) continue
    if (el.tagName !== 'rect') break
    if (num(el, 'width') * num(el, 'height') >= vb.width * vb.height * 0.7) found.push(el)
  }
  return found
}

/** Background detection needs the parsed document, so callers can grey out the toggle. */
export function hasBackground(source: string): boolean {
  const svg = parse(source)
  return svg ? findBackground(svg).length > 0 : false
}

export function parse(source: string): SVGSVGElement | null {
  const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
  const svg = doc.documentElement
  return svg instanceof SVGSVGElement && !doc.querySelector('parsererror') ? svg : null
}

/** Artwork bounds in root user space — getBBox only works on a rendered element. */
function measure(svg: SVGSVGElement): Box | null {
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;left:-10000px;top:0;width:0;height:0;overflow:hidden;visibility:hidden'
  const clone = document.importNode(svg, true) as SVGSVGElement
  host.appendChild(clone)
  document.body.appendChild(host)
  try {
    const b = clone.getBBox()
    return b.width > 0 && b.height > 0 ? { x: b.x, y: b.y, width: b.width, height: b.height } : null
  } finally {
    host.remove()
  }
}

/** CSS-style angle (0 = bottom→top, 90 = left→right) turned into endpoints spanning the box. */
function gradientLine(box: Box, angle: number) {
  const rad = (angle * Math.PI) / 180
  const dx = Math.sin(rad)
  const dy = -Math.cos(rad)
  const half = (Math.abs(box.width * dx) + Math.abs(box.height * dy)) / 2
  const cx = box.x + box.width / 2
  const cy = box.y + box.height / 2
  const r = (n: number) => +n.toFixed(3)
  return { x1: r(cx - dx * half), y1: r(cy - dy * half), x2: r(cx + dx * half), y2: r(cy + dy * half) }
}

function el(doc: Document, tag: string, attrs: Record<string, string | number>) {
  const node = doc.createElementNS(SVG_NS, tag)
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v))
  return node
}

/**
 * Applies a customization to an icon's SVG source and returns new markup.
 *
 * Recoloring turns the artwork into a white silhouette inside a `<mask>` and
 * paints one rect through it. That way a gradient runs across the whole artwork
 * as a single sweep (not restarting per path), and it stays correct inside the
 * translated groups the category icons use. The icon's own masks and clip paths
 * are left alone so their cut-outs still work.
 */
export function customizeSvg(source: string, c: Customization): string {
  if (!isCustomized(c)) return source
  const svg = parse(source)
  if (!svg) throw new Error('Could not parse SVG')
  const doc = svg.ownerDocument

  const background = findBackground(svg)
  if (c.transparent) background.forEach((b) => b.remove())

  if (c.paint.kind !== 'original') {
    const vb = viewBoxOf(svg)
    // Measure the artwork without the tile, so the gradient spans the logo itself.
    const kept = c.transparent ? [] : background.map((b) => ({ node: b, next: b.nextSibling, parent: b.parentNode! }))
    kept.forEach((k) => k.node.remove())
    const box = measure(svg) ?? vb

    const defs = el(doc, 'defs', {})
    const maskId = 'custom-mask'
    const mask = el(doc, 'mask', { id: maskId, maskUnits: 'userSpaceOnUse', x: vb.x, y: vb.y, width: vb.width, height: vb.height })
    for (const child of [...svg.childNodes]) {
      if (child instanceof Element && (child.tagName === 'title' || child.tagName === 'desc')) continue
      mask.appendChild(child)
    }
    for (const node of mask.querySelectorAll('*')) {
      if (node.parentElement?.closest('mask, clipPath') !== mask) continue
      for (const attr of ['fill', 'stroke']) {
        const v = node.getAttribute(attr)
        if (v && v !== 'none' && !v.startsWith('url(')) node.setAttribute(attr, '#FFFFFF')
      }
    }
    defs.appendChild(mask)

    let fill: string
    if (c.paint.kind === 'solid') {
      fill = c.paint.color
    } else {
      const grad = el(doc, 'linearGradient', { id: 'custom-gradient', gradientUnits: 'userSpaceOnUse', ...gradientLine(box, c.paint.angle) })
      grad.appendChild(el(doc, 'stop', { offset: 0, 'stop-color': c.paint.from }))
      grad.appendChild(el(doc, 'stop', { offset: 1, 'stop-color': c.paint.to }))
      defs.appendChild(grad)
      fill = 'url(#custom-gradient)'
    }

    svg.appendChild(defs)
    // A kept background goes back underneath, still in its original colour.
    for (const k of kept) svg.appendChild(k.node)
    svg.appendChild(el(doc, 'rect', { x: vb.x, y: vb.y, width: vb.width, height: vb.height, fill, mask: `url(#${maskId})` }))
  }

  return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(svg)
}

export function svgDataUrl(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Rasterizes SVG markup to a PNG whose longest side is `size` pixels, keeping transparency. */
export async function svgToPng(svg: string, size: number): Promise<Blob> {
  const parsed = parse(svg)
  const vb = parsed ? viewBoxOf(parsed) : { x: 0, y: 0, width: 1, height: 1 }
  const scale = size / Math.max(vb.width, vb.height)
  const img = new Image()
  img.src = svgDataUrl(svg)
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(vb.width * scale)
  canvas.height = Math.round(vb.height * scale)
  canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encoding failed'))), 'image/png'),
  )
}
