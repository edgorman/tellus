// Spherical maths and the link between the app's own zoom and Mapbox's.
//
// "Zoom" in this app is the prototype's: 1 shows the whole globe, and the globe's radius on screen is
// 0.42 * zoom * min(width, height) pixels. Mapbox zoom is logarithmic and relative to a 512 px world, so the two are
// related by the globe radius: 512 * 2^Z / (2 * pi) pixels. The place logic (which region or country a view is
// "about") works in app zoom, so it keeps the same behaviour wherever the map is drawn.

export const RAD = Math.PI / 180

export interface LatLon {
  lat: number
  lon: number
}

export interface View extends LatLon {
  zoom: number
}

export const MIN_ZOOM = 0.8
export const MAX_ZOOM = 20000

const GLOBE_PX_AT_Z0 = 512 / (2 * Math.PI)
const GLOBE_FRACTION = 0.42

export const clampZoom = (z: number): number => Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z))
export const clampLat = (lat: number): number => Math.max(-80, Math.min(80, lat))

export function zoomToMapbox(zoom: number, side: number): number {
  return Math.log2((GLOBE_FRACTION * zoom * side) / GLOBE_PX_AT_Z0)
}

export function mapboxToZoom(mapboxZoom: number, side: number): number {
  return (Math.pow(2, mapboxZoom) * GLOBE_PX_AT_Z0) / (GLOBE_FRACTION * side)
}

/** Shortest signed difference between two longitudes, in degrees (-180..180). */
export const wrap = (d: number): number => ((((d + 540) % 360) + 360) % 360) - 180

/** Great-circle distance in kilometres. */
export function km(a: LatLon, b: LatLon): number {
  const p1 = a.lat * RAD
  const p2 = b.lat * RAD
  const dl = (b.lon - a.lon) * RAD
  return 6371 * Math.acos(Math.max(-1, Math.min(1, Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(dl))))
}

/** Kilometres from the centre of the view to the edge of the globe at this zoom, for one pixel. */
export function kmPerPixel(zoom: number, side: number): number {
  return 6371 / (side * GLOBE_FRACTION * zoom)
}

/** As close as a list of events flies, though they be all in one street. */
const CLOSEST_FIT = 400
/** The share of the screen's width, and of the height above the sheet, that a box fills when it is framed. */
const FIT_WIDTH = 0.8
const FIT_HEIGHT = 0.512

/**
 * The app zoom at which a box `dx` by `dy` km across, at this latitude, fills most of the screen above the sheet. Mapbox's
 * map is Mercator at these zooms, which stretches distances by 1/cos(latitude), so at 53 degrees north the same
 * zoom shows less ground.
 */
export function fitZoom(box: { lat: number; dx: number; dy: number }, vp: { W: number; H: number }): number {
  const side = Math.min(vp.W, vp.H)
  const kmPerPx = Math.max(box.dx / (FIT_WIDTH * vp.W), box.dy / (FIT_HEIGHT * vp.H)) / Math.cos(box.lat * RAD)
  return Math.max(MIN_ZOOM, Math.min(CLOSEST_FIT, 6371 / (side * GLOBE_FRACTION * kmPerPx)))
}

export interface Viewport {
  W: number
  H: number
  /** Where the globe's centre sits, as a fraction of the height (it rides above the sheet). */
  ty: number
}

/** Indexes of the points whose markers fall on the visible part of the screen above the sheet. */
export function visibleIds(points: LatLon[], v: View, vp: Viewport): number[] {
  const { W, H, ty } = vp
  const u = Math.min(W, H) / 1000
  const R = 420 * v.zoom
  const cx = W / 2
  const cy = H * ty
  const l0 = v.lon * RAD
  const p0 = v.lat * RAD
  const s0 = Math.sin(p0)
  const c0 = Math.cos(p0)
  const ids: number[] = []
  points.forEach((e, i) => {
    const dl = e.lon * RAD - l0
    const p = e.lat * RAD
    const cp = Math.cos(p)
    const sp = Math.sin(p)
    const cd = Math.cos(dl)
    if (s0 * sp + c0 * cp * cd <= 0.04) return
    const x = cx + R * cp * Math.sin(dl) * u
    const y = cy - R * (c0 * sp - s0 * cp * cd) * u
    if (x >= 0 && x <= W && y >= 0 && y <= H * 0.66) ids.push(i)
  })
  return ids
}
