import { CITY_TIERS, TOWN_TIERS, cityFeatures, eventFeatures, markerImage, selectedFeatures, selectedImage, townFeatures } from './features'
import { world as makeWorld } from './fixtures'

describe('eventFeatures', () => {
  const w = makeWorld()

  it('makes a point for each shown event, longitude first', () => {
    const fc = eventFeatures(w.events, [{ i: 2, lit: true }, { i: 4, lit: false }])
    expect(fc.type).toBe('FeatureCollection')
    expect(fc.features).toHaveLength(2)
    expect(fc.features[0].geometry).toEqual({ type: 'Point', coordinates: [-0.1276, 51.5072] })
    expect(fc.features[0].properties).toEqual({ i: 2, img: 'pin-film', lit: 1, k: 2 })
  })

  it('dims events outside the focus', () => {
    expect(eventFeatures(w.events, [{ i: 4, lit: false }]).features[0].properties.lit).toBe(0.3)
  })

  it('has nothing for nothing shown', () => {
    expect(eventFeatures(w.events, []).features).toEqual([])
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
    const fc = townFeatures([['Southampton', 50.904, -1.404, 270], ['Leeds', 53.796, -1.548, 536, 1], ['Totton', 50.919, -1.49, 34]])
    expect(fc.features.map((f) => f.properties)).toEqual([{ name: 'Southampton', pop: 270 }, { name: 'Totton', pop: 34 }])
    expect(fc.features[0].geometry.coordinates).toEqual([-1.404, 50.904])
  })

  it('shows smaller towns as you zoom in, down to everything', () => {
    expect(TOWN_TIERS.map((t) => t[0])).toEqual([...TOWN_TIERS.map((t) => t[0])].sort((a, b) => a - b))
    expect(TOWN_TIERS.map((t) => t[1])).toEqual([...TOWN_TIERS.map((t) => t[1])].sort((a, b) => b - a))
    expect(TOWN_TIERS.at(-1)![1]).toBe(0)
  })
})
