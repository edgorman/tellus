import { FAMILIES, GROUPS, type FamKey, type GroupKey } from './categories'
import { focusFor, type Focus, type World } from './places'

// What the sheet shows for the current place, topic and month. Pure, so it can be tested without a screen.

export interface Chip {
  key: string
  label: string
  glyph?: string
  color: string
  on: boolean
  /** What pressing it changes in the topic filter. */
  patch: { filter?: FamKey | null; sub?: GroupKey | null }
}

export interface EventRow {
  type: 'event'
  i: number
  title: string
  sub: string
  fresh: boolean
  color: string
  glyph: string
}

export interface HeadRow {
  type: 'head'
  text: string
}

export type Row = EventRow | HeadRow

export interface ListModel {
  /** Null on the world view, where the app shows a rotating line instead. */
  title: string | null
  sub: string
  rows: Row[]
  catChips: Chip[]
  subChips: Chip[]
}

export interface ListInput {
  pf: Focus | null
  /** Events in the place that fall in the chosen month. */
  fids: number[]
  /** Chosen month, or -1 for the whole year. */
  mi: number
  filter: FamKey | null
  sub: GroupKey | null
}

const MAX_ROWS = 100

const GLYPH_ALL = 'M5 12h14M12 5v14'

/** The most of the screen an open event's sheet may take, so the event's pin still shows above it. */
const EVENT_SHEET_MAX = 0.65

/**
 * Height of the sheet with an event open: `need` is what it takes to show the event down to its buttons above the search
 * bar. It is never shorter than the list's half-sheet, `clamp(240px, 33.3vh, 400px)`, and never past the share of the
 * screen above, where the rest of the event scrolls.
 */
export function eventSheetHeight(need: number, screenH: number): number {
  const list = Math.min(400, Math.max(240, screenH / 3))
  return Math.round(Math.max(list, Math.min(need, screenH * EVENT_SHEET_MAX)))
}

function eventRow(w: World, i: number): EventRow {
  const ev = w.events[i]
  return { type: 'event', i, title: ev.title, sub: ev.place + ' · ' + ev.date, fresh: !!ev.fresh, color: ev.color, glyph: ev.glyph }
}

/** Event indexes by date: month, then day. */
export function byDate(w: World): number[] {
  return w.events.map((_, i) => i).sort((a, b) => w.events[a].ord - w.events[b].ord)
}

export function listModel(w: World, { pf, fids, mi, filter, sub }: ListInput): ListModel {
  const events = w.events
  const ofMonth = (i: number) => mi < 0 || events[i].mi === mi
  if (!pf) {
    const rows: Row[] = [{ type: 'head', text: 'Coming up' }, ...byDate(w).filter(ofMonth).slice(0, 12).map((i) => eventRow(w, i))]
    return { title: null, sub: '', rows, catChips: [], subChips: [] }
  }
  const eventCount = (n: number) => n + (n === 1 ? ' event' : ' events')
  let subtitle = ''
  if (pf.kind === 'note') subtitle = pf.sub ?? ''
  else if (pf.kind === 'view' && pf.live) subtitle = eventCount(pf.ids.length) + ' in view'
  let ids = fids.slice().sort((a, b) => events[a].ord - events[b].ord)
  const catChips: Chip[] = []
  const subChips: Chip[] = []
  if (fids.length > 2 || filter) {
    const count = <K extends 'fam' | 'grp'>(list: number[], key: K) => {
      const n: Record<string, number> = {}
      list.forEach((i) => {
        const v = events[i][key]
        n[v] = (n[v] || 0) + 1
      })
      return n
    }
    const fc = count(fids, 'fam')
    catChips.push({ key: 'all', label: 'All ' + fids.length, glyph: GLYPH_ALL, color: '#E8EEF3', on: !filter, patch: { filter: null, sub: null } })
    ;(Object.keys(FAMILIES) as FamKey[]).forEach((k) => {
      const on = filter === k
      if (fc[k] || on) {
        catChips.push({
          key: k, label: FAMILIES[k].label + ' ' + (fc[k] || 0), glyph: FAMILIES[k].glyph, color: FAMILIES[k].color, on,
          patch: { filter: on ? null : k, sub: null },
        })
      }
    })
    if (filter) {
      ids = ids.filter((i) => events[i].fam === filter)
      const sc = count(ids, 'grp')
      const ks = Object.keys(sc) as GroupKey[]
      if (ks.length > 1) {
        ks.forEach((k) => {
          const on = sub === k
          subChips.push({ key: k, label: GROUPS[k].label + ' ' + sc[k], color: GROUPS[k].color, on, patch: { sub: on ? null : k } })
        })
      }
      if (sub) ids = ids.filter((i) => events[i].grp === sub)
    }
  }
  // The events here that the topic and month leave: the count on the spot's marker.
  if (pf.kind === 'spot') subtitle = eventCount(ids.length) + ' here'
  else if (pf.kind === 'search') subtitle = eventCount(ids.length) + ' found'
  const rows: Row[] = ids.slice(0, MAX_ROWS).map((i) => eventRow(w, i))
  if (ids.length > MAX_ROWS) rows.push({ type: 'head', text: ids.length - MAX_ROWS + ' more · zoom in or use the filters to narrow down' })
  if (!rows.length) rows.push({ type: 'head', text: pf.ids.length === 0 ? 'No upcoming events here yet' : 'Nothing on this month' })
  return { title: pf.title || 'In this view', sub: subtitle, rows, catChips, subChips }
}

export interface CountryChip {
  k: number
  name: string
  n: number
}

interface CountryBase {
  k: number
  name: string
  ids: number[]
}

const baseCache = new WeakMap<World, CountryBase[]>()

/** Every country that has events, with the events: worked out once per data set. */
function countryBase(w: World): CountryBase[] {
  let base = baseCache.get(w)
  if (!base) {
    base = []
    w.countries.forEach((c, k) => {
      const ids = focusFor(w, 'country', k).ids
      if (ids.length) base!.push({ k, name: c[0], ids })
    })
    baseCache.set(w, base)
  }
  return base
}

/** The busiest countries as quick links on the world view; for a month if it has any events, otherwise the whole year. */
export function countryChips(w: World, mi: number): CountryChip[] {
  const wc = countryBase(w).map((c) => ({
    k: c.k, name: c.name, n: c.ids.filter((i) => mi < 0 || w.events[i].mi === mi).length, all: c.ids.length,
  }))
  const anyMonth = wc.some((c) => c.n > 0)
  return wc
    .filter((c) => (anyMonth ? c.n > 0 : c.all > 0))
    .sort((a, b) => b.n - a.n || b.all - a.all)
    .slice(0, 12)
    .map((c) => ({ k: c.k, name: c.name, n: anyMonth ? c.n : c.all }))
}
