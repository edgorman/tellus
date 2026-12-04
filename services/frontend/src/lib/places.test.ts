import { world as makeWorld } from './fixtures'
import { spotKey } from './events'
import { contextFor, countryName, focusFor, nearestCity, parentFor, placeNear, regionFor, spotFocus, townZoom, withTowns, CITIES, COUNTRIES, type Town, type World } from './places'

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

// [name, lat, lon, population in thousands, country]; the fixture's only UK cities are far off, so these are all that is near.
const TOWNS: Town[] = [
  ['Southampton', 50.904, -1.404, 270, 'GB'],
  ['Winchester', 51.063, -1.308, 45, 'GB'],
  ['Eastleigh', 50.967, -1.35, 54, 'GB'],
  ['Totton', 50.919, -1.49, 34, 'GB'],
  ['Netley', 50.875, -1.355, 6, 'GB'],
]

describe('naming a view after the towns near it', () => {
  it('before the towns have loaded, is "Around" the nearest ranked city, which can be far off', () => {
    expect(placeNear(w, 50.904, -1.404, 19)).toMatchObject({ name: 'London', r: 0 })
    expect(contextFor(w, 50.904, -1.404, 400, vp).title).toBe('Around London')
  })

  it('is the town you are in, even with a smaller one nearer', () => {
    const t = withTowns(w, TOWNS)
    // Netley is nearer, but this is inside Southampton, which runs about 4.6 km out from its centre.
    expect(contextFor(t, 50.9, -1.36, 400, vp)).toMatchObject({ kind: 'view', live: true, title: 'Around Southampton' })
    // Totton is a town of its own: Southampton does not reach this far.
    expect(contextFor(t, 50.919, -1.49, 400, vp).title).toBe('Around Totton')
  })

  it('between towns, is the biggest in the middle of a wide view, and the nearest in a tight one', () => {
    const t = withTowns(w, TOWNS)
    expect(contextFor(t, 51, -1.45, 100, vp).title).toBe('Around Southampton')
    expect(contextFor(t, 51, -1.45, 400, vp).title).toBe('Around Eastleigh')
  })

  it('is the town itself once it fills the view', () => {
    const t = withTowns(w, TOWNS)
    expect(contextFor(t, 50.904, -1.404, 3000, vp).title).toBe('Southampton')
    // Southampton is about 4.6 km across from its centre: a view wider than that is around it.
    expect(contextFor(t, 50.904, -1.404, 1000, vp).title).toBe('Around Southampton')
    // Past its edge, with it out of view, a tight view is near it.
    expect(contextFor(withTowns(w, TOWNS.slice(0, 1)), 50.904, -1.52, 3000, vp).title).toBe('Near Southampton')
  })

  it('is near the closest town when none is in view, and not named for one far away', () => {
    const t = withTowns(w, TOWNS)
    expect(placeNear(t, 50.9, -2.0, 19)).toMatchObject({ name: 'Totton' })
    expect(contextFor(t, 50.9, -2.0, 400, vp).title).toBe('Near Totton')
    expect(placeNear(t, 40, -30, 19)).toBeNull()
  })

  it('keeps the rest of the ladder: the country, and a way back up', () => {
    const t = withTowns(w, TOWNS)
    expect(contextFor(t, 54.3, -2.2, 12, vp)).toMatchObject({ kind: 'country', title: 'United Kingdom' })
    expect(contextFor(t, 50.95, -1.42, 400, vp).parent).toMatchObject({ title: expect.any(String), zoom: expect.any(Number) })
  })
})

describe('flying to a town', () => {
  const MAIDENHEAD: Town = ['Maidenhead', 51.523, -0.72, 70, 'GB']

  it('keeps the names as the search needs them, once the towns are in', () => {
    expect(w.townN).toEqual([])
    expect(withTowns(w, [['Zürich', 47.37, 8.54, 420, 'CH'], MAIDENHEAD]).townN).toEqual(['zurich', 'maidenhead'])
  })

  it('shows 15 to 40 km either side: twice the size of the town, but not tighter or wider', () => {
    const V = (popK: number) => 7600 / townZoom(popK)
    expect(V(70)).toBeCloseTo(15, 5)
    expect(V(5)).toBeCloseTo(15, 5)
    expect(V(37000)).toBeCloseTo(40, 5)
    // A city of two million runs about 12.6 km out from its centre: twice that is between.
    expect(V(2000)).toBeCloseTo(2 * Math.sqrt(2000 / 12.566), 5)
  })

  it('lands on a view that the sheet names after the town, even with a bigger one 18 km off', () => {
    const t = withTowns(w, [['Reading', 51.454, -0.978, 230, 'GB'], MAIDENHEAD])
    expect(contextFor(t, MAIDENHEAD[1], MAIDENHEAD[2], townZoom(MAIDENHEAD[3]), vp)).toMatchObject({ kind: 'view', live: true, title: 'Around Maidenhead' })
  })

  it('is the bare name for a town bigger than the view', () => {
    const tokyo: Town = ['Tokyo', 35.689, 139.692, 37000, 'JP']
    expect(contextFor(withTowns(w, [tokyo]), tokyo[1], tokyo[2], townZoom(tokyo[3]), vp).title).toBe('Tokyo')
  })
})

describe('countryName', () => {
  it('says the country for a code, and falls back to the code', () => {
    expect(countryName('GB')).toBe('United Kingdom')
    expect(countryName('FR')).toBe('France')
    expect(countryName('not a code')).toBe('not a code')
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
