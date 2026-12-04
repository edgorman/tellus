import { spotKey } from './events'
import { searchWorld, world as makeWorld } from './fixtures'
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

describe('searching for events', () => {
  let e: World
  beforeEach(() => {
    e = searchWorld()
  })

  it('opens an event by its title, a word of it, or its venue', () => {
    expect(interpretQuery(e, 'Fishies')).toEqual({ type: 'event', i: 0 })
    expect(interpretQuery(e, 'carols')).toEqual({ type: 'event', i: 3 })
    expect(interpretQuery(e, 'short')).toEqual({ type: 'event', i: 2 })
    expect(interpretQuery(e, 'rio cinema')).toEqual({ type: 'event', i: 2 })
    expect(interpretQuery(e, 'frog bucket')).toEqual({ type: 'event', i: 6 })
  })

  it('goes to the venue, not the city in its name, when there is more than one word', () => {
    expect(interpretQuery(e, 'O2 Academy Leeds')).toEqual({ type: 'event', i: 0 })
    expect(interpretQuery(e, 'hamlet in leeds')).toEqual({ type: 'event', i: 1 })
    expect(interpretQuery(e, 'leeds')).toMatchObject({ type: 'focus', focus: { kind: 'city', title: 'Leeds' } })
  })

  it('opens the spot when the events found are all of it, and lists them otherwise', () => {
    expect(interpretQuery(e, 'soho comedy club')).toEqual({ type: 'spot', key: spotKey(e.events[7]) })
    const r = interpretQuery(e, 'saturday night comedy')
    expect(r).toMatchObject({ type: 'events', focus: { kind: 'search', title: '“saturday night comedy”', ids: [6, 7] } })
    // Events a world apart are listed, and left for the globe to show from further out.
    expect(interpretQuery(e, 'open mic')).toMatchObject({ type: 'events', focus: { ids: [9, 12] }, extent: null })
  })

  it('finds events by a place that is no ranked city, as the text or a topic word would not', () => {
    expect(interpretQuery(e, 'wood green')).toMatchObject({ type: 'events', focus: { ids: [10, 11] } })
  })

  it('leaves a ranked city, a country and a town named in full as they were', () => {
    expect(interpretQuery(e, 'london')).toMatchObject({ type: 'focus', focus: { title: 'London' } })
    expect(interpretQuery(e, 'uk')).toMatchObject({ type: 'focus', focus: { title: 'United Kingdom' } })
    const t = withTowns(e, [['Wood Green', 51.59, -0.11, 20, 'GB']])
    expect(interpretQuery(t, 'wood green')).toEqual({ type: 'town', i: 0 })
  })

  it('keeps the commands, topics and place questions it had', () => {
    expect(interpretQuery(e, 'show music')).toMatchObject({ type: 'showAll', focus: { id: 'filter:music' } })
    expect(interpretQuery(e, 'show theatre')).toMatchObject({ type: 'showAll', focus: { id: 'filter:theatre' } })
    expect(interpretQuery(e, 'street level in paris')).toMatchObject({ type: 'focus', zoom: 12000, focus: { title: 'Paris' } })
    expect(interpretQuery(e, 'events in london please')).toMatchObject({ type: 'focus', focus: { title: 'London' } })
    expect(interpretQuery(e, 'paris france')).toMatchObject({ type: 'focus', focus: { title: 'Paris' } })
    expect(interpretQuery(e, 'whats on')).toMatchObject({ type: 'showAll', focus: { id: 'filter:all' } })
    expect(interpretQuery(e, 'what s on')).toMatchObject({ type: 'showAll', focus: { id: 'filter:all' } })
    for (const [text, want] of [['reset', { type: 'home' }], ['home', { type: 'home' }], ['zoom out', { type: 'zoom', to: 'out' }], ['zoom in', { type: 'zoom', to: 'in' }], ['street', { type: 'zoom', to: 'street' }]] as const) {
      expect(interpretQuery(e, text)).toEqual(want)
    }
    expect(interpretQuery(e, 'help')).toMatchObject({ type: 'note', focus: { title: 'Ask me anything' } })
  })

  it('reads a topic word on its own as the topic, though it is in some titles and venues', () => {
    expect(interpretQuery(e, 'comedy')).toMatchObject({ type: 'showAll', focus: { id: 'filter:theatre' } })
    expect(interpretQuery(e, 'marathon')).toMatchObject({ type: 'showAll', focus: { id: 'filter:sport' } })
  })

  it('says so when no event matches either', () => {
    expect(interpretQuery(e, 'qwertyuiop')).toMatchObject({ type: 'note', focus: { title: 'Not sure about that' } })
    expect(interpretQuery(e, 'fishies zebra')).toMatchObject({ type: 'note', focus: { title: 'Not sure about that' } })
  })
})

describe('suggesting events', () => {
  let e: World
  beforeEach(() => {
    e = searchWorld()
  })

  it('offers an event with its venue, which opens it', () => {
    expect(suggest(e, 'fish')).toEqual([{ label: 'Fishies', hint: 'O2 Academy Leeds', run: { type: 'result', result: { type: 'event', i: 0 } } }])
  })

  it('offers a venue with its number of events, which opens them', () => {
    expect(suggest(e, 'soho')).toEqual([
      { label: 'Soho Comedy Club', hint: '3 events', run: { type: 'result', result: { type: 'spot', key: spotKey(e.events[7]) } } },
    ])
  })

  it('puts events after the places, but keeps two of the five rows for them', () => {
    // "new" has four places (two cities, two countries); two events starting with it take the last two rows.
    const more = { ...e, events: [...e.events, { ...e.events[0], title: 'New Year Party', venue: 'Hall A' }, { ...e.events[0], title: 'Newcomers Night', venue: 'Hall B' }] }
    expect(suggest(e, 'new').map((x) => x.run.type)).toEqual(['city', 'city', 'country', 'country'])
    const s = suggest(more, 'new')
    expect(s.map((x) => x.run.type)).toEqual(['city', 'city', 'country', 'result', 'result'])
    expect(s.slice(3).map((x) => x.label)).toEqual(['New Year Party', 'Newcomers Night'])
  })

  it('offers cities and events together', () => {
    const s = suggest(e, 'lee')
    expect(s[0]).toMatchObject({ label: 'Leeds', run: { type: 'city' } })
    expect(s.some((x) => x.label === 'Fishies' && x.run.type === 'result')).toBe(true)
  })

  it('does not repeat a line', () => {
    const twice = { ...e, events: [...e.events, { ...e.events[0] }] }
    const s = suggest(twice, 'fishies')
    expect(s).toHaveLength(1)
  })

  it('still offers to ask when nothing matches', () => {
    expect(suggest(e, 'qwerty')).toEqual([{ label: 'Ask: “qwerty”', hint: '', run: { type: 'query', text: 'qwerty' } }])
  })
})
