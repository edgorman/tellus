import { CITY_TIERS, TOWN_TIERS, cityFeatures, eventFeatures, markerImage, selectedFeatures, selectedImage, townFeatures } from './features'
import { world as makeWorld } from './fixtures'

describe('eventFeatures', () => {
  const w = makeWorld()

  it('makes a point for each shown event, longitude first', () => {
    const fc = eventFeatures(w.events, [{ i: 2, lit: true }, { i: 4, lit: false }])
    expect(fc.type).toBe('FeatureCollection')
    expect(fc.features).toHaveLength(2)
    expect(fc.features[0].geometry).toEqual({ type: 'Point', coordinates: [-0.1276, 51.5072] })
    expect(fc.features[0].properties).toEqual({ i: 2, img: 'pin-film', lit: 1, k: 2, n: 1 })
  })

  it('dims events outside the focus', () => {
    expect(eventFeatures(w.events, [{ i: 4, lit: false }]).features[0].properties.lit).toBe(0.3)
  })

  it('has nothing for nothing shown', () => {
    expect(eventFeatures(w.events, []).features).toEqual([])
  })

  describe('where events share a spot', () => {
    const both = [{ i: 0, lit: true }, { i: 1, lit: true }]

    it('makes one point with their count, where the first of them is', () => {
      const fc = eventFeatures(w.events, [...both, { i: 2, lit: true }])
      expect(fc.features).toHaveLength(2)
      expect(fc.features[0]).toEqual({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [-1.54678, 53.8023] },
        properties: { spot: '53.8023:-1.5468', lit: 1, n: 2 },
      })
      expect(fc.features[1].properties).toMatchObject({ i: 2 })
    })

    it('counts only the events that are shown, and is a plain pin when one is left', () => {
      const one = eventFeatures(w.events, [{ i: 1, lit: true }])
      expect(one.features).toHaveLength(1)
      expect(one.features[0].properties).toEqual({ i: 1, img: 'pin-theatre', lit: 1, k: 1, n: 1 })
    })

    it('is lit when any of its events is, and dim when none is', () => {
      expect(eventFeatures(w.events, [{ i: 0, lit: false }, { i: 1, lit: true }]).features[0].properties.lit).toBe(1)
      expect(eventFeatures(w.events, [{ i: 0, lit: false }, { i: 1, lit: false }]).features[0].properties.lit).toBe(0.3)
    })

    it('keeps the selected event in the count, so the marker is still the spot', () => {
      expect(eventFeatures(w.events, both, 1).features.map((f) => f.properties)).toEqual([{ spot: '53.8023:-1.5468', lit: 1, n: 2 }])
    })
  })

  it('leaves the selected event to the selected layer when it is alone at its spot', () => {
    const fc = eventFeatures(w.events, [{ i: 2, lit: true }, { i: 4, lit: true }], 2)
    expect(fc.features.map((f) => f.properties)).toEqual([expect.objectContaining({ i: 4 })])
  })
})

describe('selectedFeatures', () => {
  const w = makeWorld()
  it('is the selected event with its bigger picture, or empty', () => {
    expect(selectedFeatures(w.events, 4).features[0].properties).toEqual({ img: 'sel-food' })
    expect(selectedFeatures(w.events, null).features).toEqual([])
  })
})

describe('image names', () => {
  it('are one per group, in two sizes', () => {
    expect(markerImage('music')).toBe('pin-music')
    expect(selectedImage('music')).toBe('sel-music')
  })
})

describe('cityFeatures', () => {
  it('keeps the ranking, so the biggest cities label first', () => {
    const fc = cityFeatures([['Tokyo', 'Japan', 35.69, 139.75], ['New York', 'United States of America', 40.72, -74]])
    expect(fc.features.map((f) => f.properties)).toEqual([{ name: 'Tokyo', rank: 0 }, { name: 'New York', rank: 1 }])
    expect(fc.features[0].geometry.coordinates).toEqual([139.75, 35.69])
  })

  it('shows more cities as you zoom in', () => {
    expect(CITY_TIERS.map((t) => t[0])).toEqual([...CITY_TIERS.map((t) => t[0])].sort((a, b) => a - b))
    expect(CITY_TIERS.map((t) => t[1])).toEqual([25, 70, 160, Infinity])
  })
})

describe('townFeatures', () => {
  it('makes a point for each town longitude first, with its population, and skips those a city already labels', () => {
    const fc = townFeatures([['Southampton', 50.904, -1.404, 270, 'GB'], ['Leeds', 53.796, -1.548, 536, 'GB', 1], ['Totton', 50.919, -1.49, 34, 'GB']])
    expect(fc.features.map((f) => f.properties)).toEqual([{ name: 'Southampton', pop: 270 }, { name: 'Totton', pop: 34 }])
    expect(fc.features[0].geometry.coordinates).toEqual([-1.404, 50.904])
  })

  it('shows smaller towns as you zoom in, down to everything', () => {
    expect(TOWN_TIERS.map((t) => t[0])).toEqual([...TOWN_TIERS.map((t) => t[0])].sort((a, b) => a - b))
    expect(TOWN_TIERS.map((t) => t[1])).toEqual([...TOWN_TIERS.map((t) => t[1])].sort((a, b) => b - a))
    expect(TOWN_TIERS.at(-1)![1]).toBe(0)
  })
})
