import { GROUPS, type GroupKey } from './categories'
import { norm } from './events'
import { countryName, focusFor, type Focus, type World } from './places'

/** What the search box decided to do with some text. The app carries it out: it owns the map and the sheet. */
export type QueryResult =
  | { type: 'focus'; focus: Focus; zoom?: number }
  /** A town named in full, by its index in `World.towns`: fly there and let the sheet name the place. */
  | { type: 'town'; i: number }
  | { type: 'home' }
  /** A topic or everything, across the world: fly out a little and list it. */
  | { type: 'showAll'; focus: Focus }
  | { type: 'zoom'; to: 'street' | 'out' | 'in' }
  | { type: 'note'; focus: Focus }

const ALIASES: Record<string, string> = {
  uk: 'united kingdom',
  britain: 'united kingdom',
  england: 'united kingdom',
  usa: 'united states of america',
  america: 'united states of america',
  uae: 'united arab emirates',
  holland: 'netherlands',
}

interface PlaceHit {
  t: 'city' | 'country'
  i: number
  len: number
}

const wordBoundary = (n: string): RegExp => new RegExp('(^|[^a-z0-9])' + n.replace(/[.*+?^()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])')

/** The search box: a place name, a topic, or one of a few plain-language commands. */
export function interpretQuery(w: World, text: string): QueryResult | null {
  const trimmed = (text || '').trim()
  if (!trimmed) return null
  const q = norm(trimmed)
  const has = (re: RegExp) => re.test(q)
  const note = (title: string, sub: string): QueryResult => ({
    type: 'note',
    focus: { id: 'note', kind: 'note', title, sub, ids: [] },
  })

  // The longest city name in the text wins, then the longest country name, then a few aliases.
  const longest = (names: string[], t: PlaceHit['t']): PlaceHit | null => {
    let hit: PlaceHit | null = null
    for (let i = 0; i < names.length; i++) {
      const n = names[i]
      if (n.length > 2 && wordBoundary(n).test(q) && (!hit || n.length > hit.len)) hit = { t, i, len: n.length }
    }
    return hit
  }
  const alias = (): PlaceHit | null => {
    for (const k of Object.keys(ALIASES)) {
      const i = w.ctyN.indexOf(ALIASES[k])
      if (i >= 0 && wordBoundary(k).test(q)) return { t: 'country', i, len: k.length }
    }
    return null
  }
  const place = longest(w.cityN, 'city') ?? longest(w.ctyN, 'country') ?? alias()
  const catKey = (Object.keys(GROUPS) as GroupKey[]).find((k) => new RegExp(GROUPS[k].kw).test(q))
  const street = has(/street|ground|neighbou?rhood|close up/)
  const showAll = (id: string, title: string, ids: number[]): QueryResult => ({
    type: 'showAll',
    focus: { id, kind: 'filter', title, sub: ids.length + ' upcoming worldwide', ids },
  })

  if (has(/^(help|\?)|what can you do/)) return note('Ask me anything', 'Try a city or country, “show music”, or “street level in Paris”.')
  if (has(/\bclear\b|\breset\b|^home$|^world$/)) return { type: 'home' }
  if (place) {
    const focus = focusFor(w, place.t, place.i)
    const zoom = street ? (place.t === 'city' ? 12000 : Math.max(focus.zoom! * 40, 4000)) : undefined
    return { type: 'focus', focus, zoom }
  }
  // A town named in full, with nothing else in the text, and not a ranked place: the biggest of that name. The towns are
  // never matched inside longer text ("street level in Paris"), and a bare command word stays a command: there is a town
  // called Street. It comes before the topics, since town names hold topic words ("Newcastle" holds "castle").
  const town = place || has(/^(street|ground)$/) ? -1 : w.townN.indexOf(q)
  if (town >= 0) return { type: 'town', i: town }
  if (catKey) {
    const ids: number[] = []
    w.events.forEach((e, i) => {
      if (e.grp === catKey) ids.push(i)
    })
    return showAll('filter:' + catKey, GROUPS[catKey].label + ' events', ids)
  }
  if (has(/event|happening|going on|what s on|whats on|upcoming|this week|anything/)) {
    return showAll('filter:all', 'Coming up', w.events.map((_, i) => i))
  }
  if (street) return { type: 'zoom', to: 'street' }
  if (has(/zoom out|whole globe|far away/)) return { type: 'zoom', to: 'out' }
  if (has(/zoom in|closer|\bclose\b/)) return { type: 'zoom', to: 'in' }
  return note('Not sure about that', 'Try a city or country, or “show music”.')
}

export interface Suggestion {
  label: string
  hint: string
  /** Text to run through interpretQuery, or a place to go straight to. */
  run: { type: 'query'; text: string } | { type: 'city' | 'country' | 'town'; i: number }
}

/** Most towns offered at once; the sheet has room for 5 suggestions in all. */
const MAX_TOWNS = 3

/**
 * Search suggestions while typing: topics, then cities, then countries, then towns by size with their country, to fill
 * what is left; otherwise offer to run the text as a question. Towns are matched from the start of their name only, as
 * there are 64,000 of them.
 */
export function suggest(w: World, raw: string): Suggestion[] {
  const text = raw.trim()
  const qn = norm(text)
  if (qn.length < 1) return []
  const out: Suggestion[] = []
  ;(Object.keys(GROUPS) as GroupKey[]).forEach((k) => {
    if (GROUPS[k].label.toLowerCase().indexOf(qn) === 0) {
      out.push({ label: GROUPS[k].label + ' events', hint: 'Filter', run: { type: 'query', text: 'show ' + GROUPS[k].label.toLowerCase() } })
    }
  })
  const cs: number[] = []
  w.cityN.forEach((n, i) => {
    if (n.indexOf(qn) === 0) cs.push(i)
  })
  w.cityN.forEach((n, i) => {
    if (n.indexOf(qn) > 0 && cs.length < 6) cs.push(i)
  })
  cs.slice(0, 4).forEach((i) => out.push({ label: w.cities[i][0], hint: w.cities[i][1], run: { type: 'city', i } }))
  const ks: number[] = []
  w.ctyN.forEach((n, i) => {
    if (n.indexOf(qn) === 0) ks.push(i)
  })
  ks.slice(0, 2).forEach((i) => out.push({ label: w.countries[i][0], hint: 'Country', run: { type: 'country', i } }))
  let nt = 0
  for (let i = 0; i < w.townN.length && nt < MAX_TOWNS; i++) {
    const t = w.towns[i]
    // A town the ranked cities already name has its row above.
    if (w.townN[i].indexOf(qn) !== 0 || (t[5] && w.cityN.includes(w.townN[i]))) continue
    out.push({ label: t[0], hint: countryName(t[4]), run: { type: 'town', i } })
    nt++
  }
  if (!out.length) return [{ label: 'Ask: “' + text + '”', hint: '', run: { type: 'query', text } }]
  return out.slice(0, 5)
}
