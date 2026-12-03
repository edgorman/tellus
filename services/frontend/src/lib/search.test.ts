import { world as makeWorld } from './fixtures'
import type { World } from './places'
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
