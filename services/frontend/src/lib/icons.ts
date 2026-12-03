// Marker pictures for the map. Mapbox draws symbols from images, so each topic's round glyph badge is painted once
// onto a canvas from the same 24x24 stroke paths the sheet uses.

const INK = '#0C1824'
const RING = '#5EEAD4'

export interface BadgeOptions {
  color: string
  glyph: string
  /** The marker for the selected event: bigger, with a teal ring. */
  selected?: boolean
}

/** CSS pixels: the badge is 30 (38 selected), plus room for the ring and a soft shadow. */
export function badgeSize(selected: boolean): number {
  return selected ? 54 : 38
}

export function drawBadge(ctx: CanvasRenderingContext2D, scale: number, { color, glyph, selected = false }: BadgeOptions): void {
  const size = badgeSize(selected)
  const d = selected ? 38 : 30
  const c = (size / 2) * scale
  ctx.save()
  ctx.clearRect(0, 0, size * scale, size * scale)
  if (selected) {
    ctx.beginPath()
    ctx.arc(c, c, (d / 2 + 4) * scale, 0, Math.PI * 2)
    ctx.fillStyle = RING
    ctx.shadowColor = 'rgba(0,0,0,0.5)'
    ctx.shadowBlur = 12 * scale
    ctx.shadowOffsetY = 4 * scale
    ctx.fill()
    ctx.shadowColor = 'transparent'
  } else {
    ctx.shadowColor = 'rgba(0,0,0,0.6)'
    ctx.shadowBlur = 6 * scale
    ctx.shadowOffsetY = 2 * scale
  }
  ctx.beginPath()
  ctx.arc(c, c, (d / 2) * scale, 0, Math.PI * 2)
  ctx.fillStyle = INK
  ctx.fill()
  ctx.shadowColor = 'transparent'
  ctx.beginPath()
  ctx.arc(c, c, (d / 2 - 2) * scale, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
  // The glyph: a 24x24 path drawn at 16 px (18 selected), centred.
  const g = (selected ? 18 : 16) * scale
  ctx.translate(c - g / 2, c - g / 2)
  ctx.scale(g / 24, g / 24)
  ctx.lineWidth = 2.4
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = INK
  ctx.stroke(new Path2D(glyph))
  ctx.restore()
}

/** The badge as pixels, or null where there is no canvas to paint on. */
export function badgeImage(opts: BadgeOptions, scale = 2): ImageData | null {
  if (typeof document === 'undefined' || typeof Path2D === 'undefined') return null
  const size = badgeSize(!!opts.selected)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.round(size * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  drawBadge(ctx, scale, opts)
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}

/** The small white dot beside a city label. */
export function dotImage(scale = 2): ImageData | null {
  if (typeof document === 'undefined') return null
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = Math.round(10 * scale)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.beginPath()
  ctx.arc(5 * scale, 5 * scale, 4.5 * scale, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(0,0,0,0.45)'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(5 * scale, 5 * scale, 2.5 * scale, 0, Math.PI * 2)
  ctx.fillStyle = '#EAF1F6'
  ctx.fill()
  return ctx.getImageData(0, 0, canvas.width, canvas.height)
}
