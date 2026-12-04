import { GROUPS, type FamKey, type GroupKey } from './categories'

/** Lower-case, accent-free text for matching names. */
export const norm = (s: string): string => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export interface MonthInfo {
  /** Three letters, "Dec". */
  ab: string
  full: string
  y: number
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** The twelve months from `from`'s month on: the scrubber's range. */
export function buildMonths(from: Date): MonthInfo[] {
  return Array.from({ length: 12 }, (_, k) => {
    const d = new Date(from.getFullYear(), from.getMonth() + k, 1)
    return { ab: MONTH_NAMES[d.getMonth()].slice(0, 3), full: MONTH_NAMES[d.getMonth()], y: d.getFullYear() }
  })
}

/** Extra fields of a data row; the keys are short because the file is large. */
export interface RawExtra {
  /** Source: datathistle, google, ... */
  s?: string
  /** Location quality: "h" for a venue, "l" for a town. */
  q?: string
  /** Source page. */
  u?: string
  /** Start time, HH:MM. */
  t?: string
  /** Venue name. */
  v?: string
  /** "map" when the link is a map search because no event page was found. */
  l?: string
  /** Key into the dates file. */
  i?: number
  /** 1 for cinemas, 2 for theatres or venues with a programme. */
  k?: number
  /** Number of dates in a series, how often it repeats, and the last date. */
  n?: number
  c?: string
  d?: string
}

/** [lat, lon, group, "Dec 2", title, place, fresh, extra] */
export type RawRow = [number, number, GroupKey, string, string, string, number, RawExtra | null]

export interface TellusEvent {
  /** Names the event in a shared link ("?event=<id>"); see `eventId`. */
  id: string
  lat: number
  lon: number
  date: string
  title: string
  place: string
  grp: GroupKey
  fam: FamKey
  color: string
  glyph: string
  /** The place, normalised, for matching a country name. */
  pn: string
  /** Index into the months list. */
  mi: number
  /** Sort key: month index and day. */
  ord: number
  fresh?: boolean
  src?: string
  srcUrl?: string
  time?: string
  venue?: string
  approx?: boolean
  mapLink?: boolean
  /** Key into the dates file, when the event has a list of performances. */
  datesId?: number
  hasD?: boolean
  cin?: boolean
  kind?: number
  series?: number
  cad?: string
  last?: string
}

/**
 * What names an event in a link: a hash of its title, venue and place, so it survives a refresh of the data and a
 * reorder of the rows. The date is left out because a series shows its next date, which moves. The same text twice
 * gets "-2", "-3", ... in row order, so those ids last only as long as the rows' order does.
 */
export function eventId(title: string, venue: string | undefined, place: string, taken: ReadonlySet<string> = new Set()): string {
  const text = [title, venue ?? '', place].join('\n')
  // 32-bit FNV-1a: it only has to be short and the same every time.
  let h = 0x811c9dc5
  for (let k = 0; k < text.length; k++) h = Math.imul(h ^ text.charCodeAt(k), 0x01000193)
  const base = (h >>> 0).toString(36)
  let id = base
  for (let n = 2; taken.has(id); n++) id = base + '-' + n
  return id
}

export function parseEvents(rows: RawRow[], months: MonthInfo[]): TellusEvent[] {
  const monthIndex = new Map(months.map((m, k) => [m.ab, k]))
  const ids = new Set<string>()
  return rows.map((r) => {
    const g = GROUPS[r[2]]
    const [mon, day] = r[3].split(' ')
    const mi = monthIndex.get(mon) ?? 0
    const x = r[7]
    const id = eventId(r[4], x?.v, r[5], ids)
    ids.add(id)
    const e: TellusEvent = {
      id, lat: r[0], lon: r[1], date: r[3], title: r[4], place: r[5],
      grp: g.key, fam: g.fam, color: g.color, glyph: g.glyph,
      pn: norm(r[5]), mi, ord: mi * 100 + Number(day),
    }
    if (r[6]) e.fresh = true
    if (x) {
      e.src = x.s
      e.srcUrl = x.u
      e.time = x.t
      e.venue = x.v
      e.approx = x.q === 'l'
      e.mapLink = x.l === 'map'
      if (x.i !== undefined) {
        e.datesId = x.i
        e.hasD = true
        e.cin = !!x.k
        e.kind = x.k || 0
      }
      if (x.n) {
        e.series = x.n
        e.cad = x.c
        e.last = x.d
      }
    }
    return e
  })
}

/**
 * Events stacked on one spot (a venue, or a town-level location) fan out in a small, fixed spiral so their markers
 * separate once you zoom in. Deterministic: the same event always lands in the same place. The spacing is about 90 m, so
 * even the closest zoom pulls them apart.
 */
export function fanOutStacks(events: TellusEvent[]): void {
  const stacks = new Map<string, number[]>()
  events.forEach((e, i) => {
    const key = e.lat.toFixed(4) + ':' + e.lon.toFixed(4)
    const stack = stacks.get(key)
    if (stack) stack.push(i)
    else stacks.set(key, [i])
  })
  stacks.forEach((ids) => {
    if (ids.length < 2) return
    const first = events[ids[0]]
    const lat0 = first.lat
    const lon0 = first.lon
    const cl = Math.max(0.2, Math.cos((lat0 * Math.PI) / 180))
    ids.forEach((id, k) => {
      if (k === 0) return
      const r = 90 * Math.sqrt(k)
      const th = k * 2.399963
      const e = events[id]
      e.lat = lat0 + (r * Math.cos(th)) / 111320
      e.lon = lon0 + (r * Math.sin(th)) / (111320 * cl)
    })
  })
}
