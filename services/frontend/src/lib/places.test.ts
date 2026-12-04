import { world as makeWorld } from './fixtures'
import { spotKey } from './events'
import { contextFor, focusFor, nearestCity, parentFor, regionFor, spotFocus, CITIES, COUNTRIES, type World } from './places'

const vp = { W: 390, H: 844, ty: 0.4 }
let w: World
beforeEach(() => {
  w = makeWorld()
})

const cityIndex = (name: string) => w.cities.findIndex((c) => c[0] === name)
const countryIndex = (name: string) => w.countries.findIndex((c) => c[0] === name)

describe('the place tables', () => {
  it('have names to match and finite coordinates', () => {
    expect(CITIES.length).toBeGreaterThan(300)
    expect(COUNTRIES.length).toBeGreaterThan(200)
    for (const c of CITIES) expect([c[2], c[3]].every(Number.isFinite)).toBe(true)
    for (const c of COUNTRIES) expect([c[1], c[2], c[3]].every(Number.isFinite)).toBe(true)
  })
})

describe('focusFor', () => {
  it('collects the events within 250 km of a city', () => {
    const f = focusFor(w, 'city', cityIndex('Leeds'))
    expect(f).toMatchObject({ id: 'city:Leeds', kind: 'city', title: 'Leeds', zoom: 250 })
    expect(f.ids).toEqual([0, 1])
    // London is 270 km or so from Leeds: out of range.
    expect(focusFor(w, 'city', cityIndex('London')).ids).toEqual([2, 3])
  })

  it('collects the events whose place names a country, including its short names', () => {
    expect(focusFor(w, 'country', countryIndex('United Kingdom')).ids).toEqual([0, 1, 2, 3])
    expect(focusFor(w, 'country', countryIndex('France')).ids).toEqual([4])
    expect(focusFor(w, 'country', countryIndex('United States of America')).ids).toEqual([5])
  })
})

describe('spotFocus', () => {
  const leeds = () => spotKey(w.events[0])

  it('is the events at one spot, centred on it, titled by the venue when they share one', () => {
    w.events[1].venue = 'O2 Academy Leeds'
    expect(spotFocus(w, leeds())).toEqual({ id: 'spot:' + leeds(), kind: 'spot', title: 'O2 Academy Leeds', ids: [0, 1], lon: -1.54678, lat: 53.8023 })
  })

  it('is titled by the town when the venues differ, or there is none', () => {
    expect(spotFocus(w, leeds())!.title).toBe('Leeds')
    w.events[0].venue = undefined
    w.events[1].venue = undefined
    expect(spotFocus(w, leeds())!.title).toBe('Leeds')
  })

  it('is nothing for a spot with no events', () => {
    expect(spotFocus(w, '0.0000:0.0000')).toBeNull()
  })
})

describe('nearestCity', () => {
  it('finds the closest city within range, or none', () => {
    expect(w.cities[nearestCity(w, 53.8, -1.55, 100)][0]).toBe('Leeds')
    expect(nearestCity(w, 0, -30, 100)).toBe(-1)
  })
})

describe('regionFor', () => {
  it('names the continent and lists its events', () => {
    const r = regionFor(w, 51, 0)
    expect(r).toMatchObject({ kind: 'region', title: 'Europe' })
    expect(r.ids).toEqual([0, 1, 2, 3, 4])
    expect(regionFor(w, 40, -100).title).toBe('North America')
  })

  it('falls back to the nearest continent for a point in no box', () => {
    expect(regionFor(w, 0, -30).title).toBeTruthy()
  })
})

describe('contextFor: what the view is about at each zoom', () => {
  it('is a continent when zoomed right out', () => {
    expect(contextFor(w, 50, 10, 2.5, vp)).toMatchObject({ kind: 'region', title: 'Europe' })
  })

  it('is the country when the country fills the view, with the sub-region above it', () => {
    const c = contextFor(w, 54.3, -2.2, 12, vp)
    expect(c).toMatchObject({ kind: 'country', title: 'United Kingdom' })
    expect(c.ids).toEqual([0, 1, 2, 3])
    expect(c.parent?.title).toBe('Western Europe')
  })

  it('is a part of the country, then "Around <city>", as you zoom in', () => {
    const part = contextFor(w, 54.3, -2.2, 20, vp)
    expect(part).toMatchObject({ kind: 'view', live: true, title: 'Central UK' })
    expect(part.parent?.title).toBe('UK')
    const around = contextFor(w, 53.8, -1.55, 400, vp)
    expect(around).toMatchObject({ kind: 'view', live: true, title: 'Around Leeds' })
    expect(around.ids).toContain(0)
  })

  it('lists the events in view with the live view, and offers a way back up', () => {
    const around = contextFor(w, 51.5, -0.12, 400, vp)
    expect(around.ids).toEqual(expect.arrayContaining([2, 3]))
    expect(around.parent).toMatchObject({ title: expect.any(String), zoom: expect.any(Number) })
  })
})

describe('parentFor', () => {
  it('goes from a city to its country, and a country to its continent', () => {
    const city = focusFor(w, 'city', cityIndex('Leeds'))
    expect(parentFor(w, city)?.title).toBe('United Kingdom')
    const country = focusFor(w, 'country', countryIndex('France'))
    expect(parentFor(w, country)?.title).toBe('Europe')
  })

  it('has nothing above a continent', () => {
    expect(parentFor(w, regionFor(w, 51, 0))).toBeNull()
  })
})
