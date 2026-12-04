import { norm, spotKey, type TellusEvent } from './events'
import { RAD } from './geo'
import type { Focus, World } from './places'

// Searching the events themselves: a title, a venue or a place. The search box decides what to do with what is found
// (see `interpretQuery`); this finds and frames the events.

/** What the search box does with a set of events: open the one, open the spot they all share, or list them. */
export type EventResult =
  | { type: 'event'; i: number }
  | { type: 'spot'; key: string }
  /** The sheet lists them. `extent` is the box to frame, or null where they are too far apart for one view. */
  | { type: 'events'; focus: Focus; extent: Extent | null }

const words = (s: string): string[] => norm(s).replace(/['’]/g, '').match(/[a-z0-9]+/g) ?? []

/** Words that carry no meaning of their own in a question like "events in Leeds" or "show music". */
const FILLER = new Set(['in', 'at', 'on', 'near', 'around', 'the', 'of', 'a', 'an', 'for', 'to', 'and', 'me'])
const VERBS = new Set(['show', 'find', 'search', 'list', 'see'])

/**
 * The words of a search that have to be found: no one-letter words (the "s" of "what's on"), no leading "show", and no
 * filler. When nothing else is left, the words stay as they were.
 */
export function queryWords(text: string): string[] {
  let ws = words(text).filter((x) => x.length > 1 || /\d/.test(x))
  if (ws.length > 1 && VERBS.has(ws[0])) ws = ws.slice(1)
  const kept = ws.filter((x) => !FILLER.has(x))
  return kept.length ? kept : ws
}

interface Fields {
  title: string[]
  venue: string[]
  /** The town or city only, not the country: "Leeds" of "Leeds, United Kingdom", or "united" would match every event. */
  place: string[]
}

const fields = new WeakMap<TellusEvent[], Fields[]>()
const fieldsOf = (w: World): Fields[] => {
  let f = fields.get(w.events)
  if (!f) {
    f = w.events.map((e) => ({ title: words(e.title), venue: words(e.venue ?? ''), place: words(placeName(e)) }))
    fields.set(w.events, f)
  }
  return f
}

const placeName = (e: TellusEvent): string => e.place.split(',')[0].trim()

/**
 * How well an event matches: 0 when every word starts a word of its title, 1 of its venue, 2 of its place, 3 when the
 * words are spread over those. Better matches sort first, then by date.
 */
export interface EventMatch {
  i: number
  rank: 0 | 1 | 2 | 3
}

/** The events that every word of the text starts a word of, in the title, venue or place. Needs two letters. */
export function matchEvents(w: World, text: string): EventMatch[] {
  const q = queryWords(text)
  if (!q.length || q.join('').length < 2) return []
  const all = fieldsOf(w)
  const starts = (ws: string[], t: string) => ws.some((x) => x.startsWith(t))
  const out: EventMatch[] = []
  all.forEach((f, i) => {
    let rank: EventMatch['rank']
    if (q.every((t) => starts(f.title, t))) rank = 0
    else if (q.every((t) => starts(f.venue, t))) rank = 1
    else if (q.every((t) => starts(f.place, t))) rank = 2
    else if (q.every((t) => starts(f.title, t) || starts(f.venue, t) || starts(f.place, t))) rank = 3
    else return
    out.push({ i, rank })
  })
  return out.sort((a, b) => a.rank - b.rank || w.events[a.i].ord - w.events[b.i].ord || a.i - b.i)
}

/** A line of the suggestions: one event, or the events at one venue or in one place. */
export interface EventHit {
  label: string
  hint: string
  ids: number[]
}

/**
 * What to offer for the text: an event whose title matches, with its venue; one line for each venue or place whose name
 * matches, with its number of events (or the event itself when it has only one). A place a ranked city already offers is
 * left out.
 */
export function eventHits(w: World, text: string): EventHit[] {
  const hits: EventHit[] = []
  const groups = new Map<string, EventHit>()
  const one = (i: number): EventHit => ({ label: w.events[i].title, hint: w.events[i].venue || placeName(w.events[i]), ids: [i] })
  for (const { i, rank } of matchEvents(w, text)) {
    const e = w.events[i]
    if (rank === 0 || rank === 3) {
      hits.push(one(i))
      continue
    }
    const name = rank === 1 ? e.venue! : placeName(e)
    if (rank === 2 && w.cityN.includes(norm(name))) continue
    // Two venues of one name in two places are two venues.
    const key = rank + '|' + norm(name) + '|' + (rank === 1 ? norm(placeName(e)) : '')
    const at = groups.get(key)
    if (at) at.ids.push(i)
    else {
      const g: EventHit = { label: name, hint: '', ids: [i] }
      groups.set(key, g)
      hits.push(g)
    }
  }
  return hits.map((h) => (h.ids.length === 1 ? one(h.ids[0]) : { ...h, hint: h.ids.length + ' events' }))
}

/** Events spread over more than this many km are not framed: the globe stays out and the sheet lists them. */
const MAX_FRAME_KM = 4000

/** The box round some events: its centre, and how far apart they are east to west and north to south, in km. */
export interface Extent {
  lon: number
  lat: number
  dx: number
  dy: number
}

function extentOf(events: TellusEvent[], ids: number[]): Extent | null {
  let [s, n, west, east] = [90, -90, 180, -180]
  for (const i of ids) {
    const e = events[i]
    s = Math.min(s, e.lat)
    n = Math.max(n, e.lat)
    west = Math.min(west, e.lon)
    east = Math.max(east, e.lon)
  }
  const lat = (s + n) / 2
  const dx = (east - west) * 111.2 * Math.cos(lat * RAD)
  const dy = (n - s) * 111.2
  return Math.max(dx, dy) > MAX_FRAME_KM || east - west > 180 ? null : { lon: (west + east) / 2, lat, dx, dy }
}

/** What to do with some events found by a search: open the one event, the spot they are all of, or list them under `title`. */
export function resultFor(w: World, ids: number[], title: string): EventResult {
  if (ids.length === 1) return { type: 'event', i: ids[0] }
  const key = spotKey(w.events[ids[0]])
  const here = w.spots.get(key)
  if (here && here.length === ids.length && ids.every((i) => here.includes(i))) return { type: 'spot', key }
  return {
    type: 'events',
    focus: { id: 'search:' + norm(title), kind: 'search', title, ids: ids.slice().sort((a, b) => a - b) },
    extent: extentOf(w.events, ids),
  }
}
