import citiesData from '../data/cities.json'
import countriesData from '../data/countries.json'
import { buildMonths, groupBySpot, norm, parseEvents, type MonthInfo, type RawRow, type TellusEvent } from './events'
import { km, visibleIds, type LatLon, type Viewport } from './geo'

/** [name, country, lat, lon]; ranked, biggest first. */
export type City = [string, string, number, number]
/** [name, lat, lon, zoom that frames the country]. */
export type Country = [string, number, number, number]
/** [name, lat, lon, population in thousands, ISO country code, 1 if a ranked city already labels it]; biggest first. */
export type Town = [string, number, number, number, string, 1?]

export const CITIES = citiesData as City[]
export const COUNTRIES = countriesData as Country[]

export interface World {
  events: TellusEvent[]
  /** Event indexes by spot (events at the same coordinates): a spot's events share one marker. */
  spots: Map<string, number[]>
  cities: City[]
  /** Places of about 5,000 people or more. They arrive after the globe is up, so this is empty until then. */
  towns: Town[]
  countries: Country[]
  cityN: string[]
  /** The town names, as `norm` makes them, in the order of `towns`; empty until they have loaded. */
  townN: string[]
  ctyN: string[]
  months: MonthInfo[]
}

/** The fixed data set: events from the rows file, months counted from the date it was collected. */
export function buildWorld(rows: RawRow[], asOf: Date, cities: City[] = CITIES, countries: Country[] = COUNTRIES): World {
  const months = buildMonths(asOf)
  const events = parseEvents(rows, months)
  return {
    events,
    spots: groupBySpot(events),
    cities,
    towns: [],
    countries,
    cityN: cities.map((c) => norm(c[0])),
    townN: [],
    ctyN: countries.map((c) => norm(c[0])),
    months,
  }
}

export const withTowns = (w: World, towns: Town[]): World => ({ ...w, towns, townN: towns.map((t) => norm(t[0])) })

let regionNames: Intl.DisplayNames | null | undefined
/** "United Kingdom" for "GB": how the search tells apart towns of one name. The code itself where the browser has no name for it. */
export function countryName(code: string): string {
  if (regionNames === undefined) {
    try {
      regionNames = new Intl.DisplayNames(['en'], { type: 'region' })
    } catch {
      regionNames = null
    }
  }
  try {
    return regionNames?.of(code) || code
  } catch {
    return code
  }
}

/** A place a view is about: how far it is from the centre, and how far out its streets run. */
interface Near {
  name: string
  d: number
  r: number
}

/** Rough radius in km of a place of this many thousand people: a town packs about 4,000 people into each square km. */
const townRadius = (popK: number): number => Math.sqrt(popK / 12.566)
/** The radius of the biggest town in the file, in km, rounded up. */
const MAX_TOWN_RADIUS = 50

/**
 * The app zoom a search for a town flies to: twice the town's radius across, but between 15 km and 40 km so that the
 * events around it are in view too. The town is then the one `placeNear` names, unless a bigger town covers its centre.
 */
export const townZoom = (popK: number): number => 7600 / Math.min(40, Math.max(15, 2 * townRadius(popK)))

/**
 * The place a view of half-width V km, centred here, is about. Once the towns have loaded: the biggest one whose streets
 * reach the centre, else the biggest in the middle of the view, else the nearest within a few views. Until then, the
 * nearest ranked city.
 */
export function placeNear(w: World, lat: number, lon: number, V: number): Near | null {
  const here = { lat, lon }
  const core = 0.25 * Math.min(V, 300)
  const reach = Math.min(300, Math.max(60, 3 * V))
  if (!w.towns.length) {
    const i = nearestCity(w, lat, lon, 300)
    return i < 0 ? null : { name: w.cities[i][0], d: km(here, { lat: w.cities[i][2], lon: w.cities[i][3] }), r: 0 }
  }
  let inside: Near | null = null
  let central: Near | null = null
  let nearest: Near | null = null
  let nd = reach
  for (const t of w.towns) {
    // A town further north or south than any that could count cannot count.
    if (Math.abs(t[1] - lat) * 111.2 >= Math.max(nd, core, MAX_TOWN_RADIUS)) continue
    const d = km(here, { lat: t[1], lon: t[2] })
    const r = townRadius(t[3])
    // The towns are biggest first, so the first of each kind is the biggest.
    if (!inside && d <= r) inside = { name: t[0], d, r }
    if (!central && d <= core) central = { name: t[0], d, r }
    if (d < nd) {
      nd = d
      nearest = { name: t[0], d, r }
    }
  }
  return inside ?? central ?? nearest
}

/**
 * "Southampton" once it fills the view, "Around Southampton" with it in view, "Near Southampton" when it is just out of
 * view. A ranked city has no size (r is 0) and is always "Around", as before the towns.
 */
const placeTitle = (p: Near, V: number): string =>
  p.d <= p.r && V <= p.r ? p.name : (p.r === 0 || p.d <= V ? 'Around ' : 'Near ') + p.name

/** Where a breadcrumb or a chip sends the globe. */
export interface Parent {
  title: string
  lon: number
  lat: number
  zoom: number
}

export type FocusKind = 'city' | 'country' | 'region' | 'view' | 'filter' | 'note' | 'spot' | 'search'

/** What the sheet is about: a place, the events at one spot, the events a search found, the part of the world in view, a topic across the world, or a message. */
export interface Focus {
  id: string
  kind: FocusKind
  title: string
  sub?: string
  ids: number[]
  lon?: number
  lat?: number
  zoom?: number
  /** A view that follows the globe, rather than one saved in place. */
  live?: boolean
  parent?: Parent | null
}

// name, lat0, lat1, lon0, lon1, centre lon, centre lat, zoom
type RegionBox = [string, number, number, number, number, number, number, number]
const REGIONS: RegionBox[] = [
  ['Europe', 34, 72, -25, 45, 12, 50, 3],
  ['North America', 7, 84, -170, -50, -100, 45, 2.6],
  ['South America', -56, 13, -82, -34, -60, -15, 2.8],
  ['Africa', -35, 37, -18, 52, 20, 2, 2.6],
  ['Oceania', -50, 0, 110, 180, 140, -25, 3],
  ['Asia', 1, 78, 45, 180, 95, 35, 2.6],
]

// name, lat0, lat1, lon0, lon1, centre lat, centre lon, zoom
type SubBox = [string, number, number, number, number, number, number, number]
const SUBREGIONS: SubBox[] = [
  ['Western Europe', 35, 60, -12, 8, 47, -1, 4], ['Northern Europe', 55, 72, 4, 35, 62, 16, 3.6], ['Southern Europe', 34, 44.5, 8, 30, 40, 16, 4.2],
  ['Central Europe', 44, 56, 8, 24, 49, 14, 4.4], ['Eastern Europe', 44, 70, 24, 60, 52, 36, 3.6],
  ['Middle East', 12, 42, 25, 63, 29, 45, 3.8], ['South Asia', 5, 36, 60, 100, 22, 79, 3.4], ['Central Asia', 35, 56, 46, 90, 44, 67, 3.4],
  ['Southeast Asia', -11, 25, 92, 141, 8, 110, 3.6], ['East Asia', 20, 55, 100, 150, 36, 118, 3.2],
  ['North Africa', 18, 38, -18, 35, 28, 10, 3.4], ['West Africa', 3, 18, -18, 16, 11, -2, 4], ['East Africa', -12, 18, 28, 52, 3, 38, 3.8],
  ['Central Africa', -12, 5, 8, 30, -2, 20, 3.8], ['Southern Africa', -36, -12, 10, 42, -24, 25, 3.6],
  ['Mexico & Central America', 7, 23, -118, -76, 17, -97, 4], ['Western North America', 23, 72, -170, -100, 44, -118, 3.2], ['Eastern North America', 23, 72, -100, -50, 42, -78, 3.4],
  ['Northern South America', -5, 13, -82, -34, 3, -64, 3.4], ['Southern South America', -56, -5, -82, -34, -26, -62, 3],
  ['Australia', -45, -10, 112, 155, -26, 134, 3.4], ['New Zealand & Pacific', -50, 5, 155, 180, -30, 172, 3],
]

/** First box [name, lat0, lat1, lon0, lon1, ...] containing the point; otherwise the one whose centre is nearest. */
function boxFor<T extends [string, number, number, number, number, ...number[]]>(boxes: T[], p: LatLon, centre: (box: T) => LatLon): T {
  const hit = boxes.find((x) => p.lat >= x[1] && p.lat <= x[2] && p.lon >= x[3] && p.lon <= x[4])
  if (hit) return hit
  let best = boxes[0]
  let bd = Infinity
  boxes.forEach((x) => {
    const d = km(p, centre(x))
    if (d < bd) {
      bd = d
      best = x
    }
  })
  return best
}

export function regionFor(w: World, lat: number, lon: number): Focus {
  const r = boxFor(REGIONS, { lat, lon }, (x) => ({ lat: x[6], lon: x[5] }))
  const ids: number[] = []
  w.events.forEach((e, i) => {
    if (e.lat >= r[1] && e.lat <= r[2] && e.lon >= r[3] && e.lon <= r[4]) ids.push(i)
  })
  return { id: 'region:' + r[0], kind: 'region', title: r[0], ids, lon: r[5], lat: r[6], zoom: r[7] }
}

interface SubRegion extends Parent {
  far: boolean
}

function subFor(lat: number, lon: number): SubRegion {
  const r = boxFor(SUBREGIONS, { lat, lon }, (x) => ({ lat: x[5], lon: x[6] }))
  return { title: r[0], lat: r[5], lon: r[6], zoom: r[7], far: km({ lat, lon }, { lat: r[5], lon: r[6] }) > 2200 }
}

export function nearestCity(w: World, lat: number, lon: number, maxKm: number): number {
  let best = -1
  let bd = maxKm
  w.cities.forEach((c, i) => {
    const d = km({ lat, lon }, { lat: c[2], lon: c[3] })
    if (d < bd) {
      bd = d
      best = i
    }
  })
  return best
}

export function focusFor(w: World, kind: 'city' | 'country', i: number): Focus {
  const ids: number[] = []
  if (kind === 'city') {
    const c = w.cities[i]
    w.events.forEach((e, k) => {
      if (km(e, { lat: c[2], lon: c[3] }) <= 250) ids.push(k)
    })
    return { id: 'city:' + c[0], kind: 'city', title: c[0], ids, lon: c[3], lat: c[2], zoom: 250 }
  }
  const c = w.countries[i]
  const n = w.ctyN[i]
  const names = [n]
  if (n === 'united states of america') names.push('usa')
  if (n === 'united kingdom') names.push('uk')
  w.events.forEach((e, k) => {
    if (names.some((x) => e.pn.indexOf(x) >= 0)) ids.push(k)
  })
  return { id: 'country:' + c[0], kind: 'country', title: c[0], ids, lon: c[2], lat: c[1], zoom: c[3] }
}

/** The events at one spot, for when its marker is tapped: titled by the venue when they share one, otherwise by the town. */
export function spotFocus(w: World, key: string): Focus | null {
  const ids = w.spots.get(key)
  if (!ids?.length) return null
  const first = w.events[ids[0]]
  const sameVenue = !!first.venue && ids.every((i) => w.events[i].venue === first.venue)
  return {
    id: 'spot:' + key, kind: 'spot', title: sameVenue ? first.venue! : first.place.split(',')[0], ids, lon: first.lon, lat: first.lat,
  }
}

const short = (n: string): string => (n === 'United States of America' ? 'US' : n === 'United Kingdom' ? 'UK' : n)

/**
 * The place a view is about. One ladder: World > continent > sub-region > country group > country > part of country >
 * Around <city>. The level follows the visible span V and the size of the nearest country, so it only changes with zoom.
 */
export function contextFor(w: World, lat: number, lon: number, z: number, vp: Viewport): Focus {
  const V = 7600 / z
  const here = { lat, lon }
  const C = w.countries
  // The country is the one owning a city within 350 km of the centre; otherwise the nearest centroid, but only if the
  // centre is well inside its extent.
  let bi = -1
  const c0 = nearestCity(w, lat, lon, 350)
  if (c0 >= 0) bi = w.ctyN.indexOf(norm(w.cities[c0][1]))
  if (bi < 0) {
    let bs = Infinity
    C.forEach((c, k) => {
      const cs = Math.max(7600 / c[3], 350)
      const s = km(here, { lat: c[1], lon: c[2] }) / cs
      if (s <= 0.55 && s < bs) {
        bs = s
        bi = k
      }
    })
  }
  const near = bi >= 0
  const cc = near ? C[bi] : null
  const Cs = cc ? Math.max(7600 / cc[3], 350) : 0
  const grp = (hv: number): [number, number] | null => {
    const cand: { k: number; d: number }[] = []
    C.forEach((c, k) => {
      if (c[3] > 25) return
      const d = km(here, { lat: c[1], lon: c[2] })
      if (d <= 0.8 * hv) cand.push({ k, d })
    })
    cand.sort((a, b) => a.d - b.d)
    return cand.length >= 2 ? ([cand[0].k, cand[1].k].sort((a, b) => C[a][2] - C[b][2]) as [number, number]) : null
  }
  let place: Near | null | undefined
  const placeAt = () => (place === undefined ? (place = placeNear(w, lat, lon, V)) : place)
  const sub = subFor(lat, lon)
  let lv: number
  const r = Cs ? V / Cs : 99
  if (V >= 2400) lv = 1
  else if (!near) lv = V > 1300 ? 2 : placeAt() ? 6 : 2
  else if (V > Math.min(1.9 * Cs, 1300)) lv = Cs > 1300 ? 4 : 2
  else if (r > 1.3 && grp(V)) lv = 3
  else if (r > 0.8) lv = 4
  else if (r > 0.3 && V > 260) lv = 5
  else lv = placeAt() ? 6 : 5
  if (lv === 2 && sub.far) lv = 1
  if (lv === 1) return regionFor(w, lat, lon)

  const partName = (): string => {
    if (!cc) return 'Central'
    const dy = (lat - cc[1]) * 111
    const dx = (lon - cc[2]) * 111 * Math.cos((lat * Math.PI) / 180)
    const t = 0.15 * Cs
    const v = dy > t ? 'North' : dy < -t ? 'South' : ''
    const h = dx > t ? 'East' : dx < -t ? 'West' : ''
    const nm = v ? v + h.toLowerCase() : h
    return (nm || 'Central') + ' ' + short(cc[0])
  }
  const grpTitle = (g: [number, number]): string => short(C[g[0]][0]) + ' & ' + short(C[g[1]][0])
  // What the breadcrumb zooms out to from level l.
  const pobj = (l: number): Parent => {
    if (l === 1) {
      const rg = regionFor(w, lat, lon)
      return { title: rg.title, lon: rg.lon!, lat: rg.lat!, zoom: rg.zoom! }
    }
    if (l === 2) return sub
    if (l === 3) {
      const g = grp(1.6 * Cs)!
      const a = C[g[0]]
      const b = C[g[1]]
      return { title: grpTitle(g), lon: (a[2] + b[2]) / 2, lat: (a[1] + b[1]) / 2, zoom: 7600 / (1.6 * Cs) }
    }
    if (l === 4) return { title: short(cc![0]), lon: cc![2], lat: cc![1], zoom: Math.min(cc![3], 7600 / 350) }
    return { title: partName(), lon, lat, zoom: 7600 / (0.55 * Cs) }
  }
  const parentOf = (l: number, self: string): Parent | null => {
    for (let k = l - 1; k >= 1; k--) {
      if ((k === 5 || k === 4) && !near) continue
      if (k === 3 && !(near && Cs <= 1300 && grp(1.6 * Cs))) continue
      if (k === 2 && near && Cs > 1300) continue
      const p = pobj(k)
      const pt = p.title.toLowerCase()
      const st = self.toLowerCase()
      if (pt === st || (cc && pt === cc[0].toLowerCase() && st === short(cc[0]).toLowerCase())) continue
      return p
    }
    return null
  }
  if (lv === 4) {
    const cf = focusFor(w, 'country', bi)
    return { ...cf, parent: parentOf(4, cf.title) }
  }
  const title = lv === 2 ? sub.title : lv === 3 ? grpTitle(grp(V)!) : lv === 5 ? partName() : placeTitle(placeAt()!, V)
  return {
    id: 'view', kind: 'view', live: true, title,
    ids: visibleIds(w.events, { lon, lat, zoom: z }, vp),
    lon, lat, zoom: z, parent: parentOf(lv, title),
  }
}

/** The parent a breadcrumb offers from a city, country or region focus: the next place up. */
export function parentFor(w: World, pf: Focus): Focus | null {
  if (pf.kind === 'city') {
    const c = w.cities.find((x) => x[0] === pf.title)
    const ci = c ? w.ctyN.indexOf(norm(c[1])) : -1
    return ci >= 0 ? focusFor(w, 'country', ci) : regionFor(w, pf.lat!, pf.lon!)
  }
  if (pf.kind === 'country') return regionFor(w, pf.lat!, pf.lon!)
  return null
}
