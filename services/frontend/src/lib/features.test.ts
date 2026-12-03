import { CITY_TIERS, cityFeatures, eventFeatures, markerImage, selectedFeatures, selectedImage } from './features'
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
