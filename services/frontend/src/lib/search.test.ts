import { world as makeWorld } from './fixtures'
import { withTowns, type Town, type World } from './places'
import { interpretQuery, suggest } from './search'

let w: World
beforeEach(() => {
  w = makeWorld()
})

describe('interpretQuery', () => {
  it('does nothing for empty text', () => {
    expect(interpretQuery(w, '   ')).toBeNull()
  })

  it('goes to a city by name, ignoring case and accents', () => {
    const r = interpretQuery(w, 'LEEDS')
    expect(r).toMatchObject({ type: 'focus', focus: { kind: 'city', title: 'Leeds' } })
    expect(interpretQuery(w, 'events in london please')).toMatchObject({ type: 'focus', focus: { title: 'London' } })
  })

  it('prefers a city to a country, and the longest name', () => {
    expect(interpretQuery(w, 'paris france')).toMatchObject({ type: 'focus', focus: { kind: 'city', title: 'Paris' } })
    expect(interpretQuery(w, 'new york')).toMatchObject({ type: 'focus', focus: { title: 'New York' } })
  })

  it('goes to a country by name or alias', () => {
    expect(interpretQuery(w, 'france')).toMatchObject({ type: 'focus', focus: { kind: 'country', title: 'France' } })
    expect(interpretQuery(w, 'uk')).toMatchObject({ type: 'focus', focus: { title: 'United Kingdom' } })
    expect(interpretQuery(w, 'england')).toMatchObject({ type: 'focus', focus: { title: 'United Kingdom' } })
  })

  it('zooms right in for "street level"', () => {
    expect(interpretQuery(w, 'street level in paris')).toMatchObject({ type: 'focus', zoom: 12000, focus: { title: 'Paris' } })
    const country = interpretQuery(w, 'street level in france')
    expect(country).toMatchObject({ type: 'focus', focus: { title: 'France' } })
    expect((country as { zoom: number }).zoom).toBeGreaterThanOrEqual(4000)
  })

  it('shows a topic across the world', () => {
    const r = interpretQuery(w, 'show music')
    expect(r).toMatchObject({ type: 'showAll', focus: { id: 'filter:music', kind: 'filter', title: 'Music events', ids: [0, 3], sub: '2 upcoming worldwide' } })
    expect(interpretQuery(w, 'cinema')).toMatchObject({ type: 'showAll', focus: { id: 'filter:film' } })
  })

  it('lists everything for "what s on"', () => {
    const r = interpretQuery(w, 'whats on')
    expect(r).toMatchObject({ type: 'showAll', focus: { id: 'filter:all', title: 'Coming up' } })
    expect((r as { focus: { ids: number[] } }).focus.ids).toHaveLength(w.events.length)
  })

  it('understands a few commands', () => {
    expect(interpretQuery(w, 'reset')).toEqual({ type: 'home' })
    expect(interpretQuery(w, 'home')).toEqual({ type: 'home' })
    expect(interpretQuery(w, 'zoom out')).toEqual({ type: 'zoom', to: 'out' })
    expect(interpretQuery(w, 'zoom in')).toEqual({ type: 'zoom', to: 'in' })
    expect(interpretQuery(w, 'street')).toEqual({ type: 'zoom', to: 'street' })
    expect(interpretQuery(w, 'help')).toMatchObject({ type: 'note', focus: { title: 'Ask me anything' } })
  })

  it('says so when it does not understand', () => {
    expect(interpretQuery(w, 'qwertyuiop')).toMatchObject({ type: 'note', focus: { title: 'Not sure about that', ids: [] } })
  })

  it('does not match a city name inside a longer word', () => {
    expect(interpretQuery(w, 'parisian')).toMatchObject({ type: 'note' })
  })
})

describe('suggest', () => {
  it('offers nothing for empty text', () => {
    expect(suggest(w, '')).toEqual([])
    expect(suggest(w, '  ')).toEqual([])
  })

  it('offers topics, then cities, then countries', () => {
    const s = suggest(w, 'mu')
    expect(s[0]).toMatchObject({ label: 'Music events', hint: 'Filter', run: { type: 'query', text: 'show music' } })
    const l = suggest(w, 'leed')
    expect(l[0]).toMatchObject({ label: 'Leeds', hint: 'United Kingdom', run: { type: 'city' } })
    const f = suggest(w, 'fran')
    expect(f.some((x) => x.label === 'France' && x.hint === 'Country' && x.run.type === 'country')).toBe(true)
  })

  it('puts names that start with the text before names that merely contain it, up to five in all', () => {
    const s = suggest(w, 'man')
    expect(s.length).toBeLessThanOrEqual(5)
    expect(s[0].label.toLowerCase().startsWith('man')).toBe(true)
  })

  it('offers to run unmatched text as a question', () => {
    expect(suggest(w, 'qwerty')).toEqual([{ label: 'Ask: “qwerty”', hint: '', run: { type: 'query', text: 'qwerty' } }])
  })
})

// Biggest first, as the file has them. The fixture's ranked cities include London (UK) and Paris.
const TOWNS: Town[] = [
  ['Newcastle', -32.927, 151.776, 405, 'AU'],
  ['London', 42.983, -81.233, 346, 'CA'],
  ['Newcastle upon Tyne', 54.97, -1.61, 300, 'GB'],
  ['London', 51.5, -0.12, 8900, 'GB', 1],
  ['Maidenhead', 51.523, -0.72, 70, 'GB'],
  ['Street', 51.125, -2.74, 13, 'GB'],
  ['Maidenhead', 40.2, -80.1, 6, 'US'],
]
const at = (name: string, code: string) => TOWNS.findIndex((t) => t[0] === name && t[4] === code)

describe('searching for a town', () => {
  let t: World
  beforeEach(() => {
    t = withTowns(w, TOWNS)
  })

  it('goes to a town named in full, ignoring case and accents', () => {
    expect(interpretQuery(t, 'Maidenhead')).toEqual({ type: 'town', i: at('Maidenhead', 'GB') })
    expect(interpretQuery(t, '  MAIDENHEAD ')).toEqual({ type: 'town', i: at('Maidenhead', 'GB') })
  })

  it('takes the biggest town of that name', () => {
    expect(interpretQuery(t, 'newcastle')).toEqual({ type: 'town', i: at('Newcastle', 'AU') })
  })

  it('reads a town name that holds a topic word as the town: "Newcastle" holds "castle"', () => {
    expect(interpretQuery(t, 'newcastle upon tyne')).toEqual({ type: 'town', i: at('Newcastle upon Tyne', 'GB') })
    expect(interpretQuery(t, 'castle')).toMatchObject({ type: 'showAll', focus: { id: 'filter:history' } })
  })

  it('leaves the ranked cities and countries first, so a ranked name keeps its old result', () => {
    expect(interpretQuery(t, 'london')).toMatchObject({ type: 'focus', focus: { kind: 'city', title: 'London' } })
    expect(interpretQuery(t, 'paris france')).toMatchObject({ type: 'focus', focus: { title: 'Paris' } })
  })

  it('does not look for a town inside longer text, so "street level in Paris" still works', () => {
    expect(interpretQuery(t, 'street level in paris')).toMatchObject({ type: 'focus', zoom: 12000, focus: { title: 'Paris' } })
    expect(interpretQuery(t, 'parties in maidenhead')?.type).not.toBe('town')
  })

  it('keeps a bare "street" a command, though there is a town called Street', () => {
    expect(interpretQuery(t, 'street')).toEqual({ type: 'zoom', to: 'street' })
    expect(interpretQuery(t, 'ground')).toEqual({ type: 'zoom', to: 'street' })
  })

  it('does not know a town before the towns have loaded', () => {
    expect(interpretQuery(w, 'maidenhead')).toMatchObject({ type: 'note', focus: { title: 'Not sure about that' } })
  })
})

describe('suggesting towns', () => {
  let t: World
  beforeEach(() => {
    t = withTowns(w, TOWNS)
  })

  it('offers a town with its country, from the start of its name', () => {
    expect(suggest(t, 'maiden')).toEqual([
      { label: 'Maidenhead', hint: 'United Kingdom', run: { type: 'town', i: at('Maidenhead', 'GB') } },
      { label: 'Maidenhead', hint: 'United States', run: { type: 'town', i: at('Maidenhead', 'US') } },
    ])
    expect(suggest(t, 'ENDHEAD').some((x) => x.run.type === 'town')).toBe(false)
  })

  it('tells towns of one name apart by country, the ranked city first and not repeated', () => {
    const s = suggest(t, 'lond')
    expect(s.map((x) => [x.label, x.hint, x.run.type])).toEqual([
      ['London', 'United Kingdom', 'city'],
      ['London', 'Canada', 'town'],
    ])
  })

  it('puts them after the cities and countries, and keeps to five in all', () => {
    // Two ranked cities (New York, New Taipei) and two countries take four of the five places; the biggest town takes the last.
    const s = suggest(t, 'new')
    expect(s.map((x) => x.run.type)).toEqual(['city', 'city', 'country', 'country', 'town'])
    expect(s[4]).toMatchObject({ label: 'Newcastle', hint: 'Australia' })
    const many = withTowns(w, Array.from({ length: 20 }, (_, i): Town => ['Zed' + i, 10 + i, 10, 50, 'FR']))
    expect(suggest(many, 'zed')).toHaveLength(3)
  })

  it('has nothing to offer for a town before the towns have loaded', () => {
    expect(suggest(w, 'maidenhead')).toEqual([{ label: 'Ask: “maidenhead”', hint: '', run: { type: 'query', text: 'maidenhead' } }])
  })
})
