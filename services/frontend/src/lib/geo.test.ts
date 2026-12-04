import { clampLat, clampZoom, fitZoom, km, kmPerPixel, mapboxToZoom, visibleIds, wrap, zoomToMapbox } from './geo'

describe('zoom conversion', () => {
  it('round-trips between the app zoom and Mapbox zoom', () => {
    for (const side of [390, 800, 1200]) {
      for (const z of [0.8, 1, 2.5, 90, 20000]) {
        expect(mapboxToZoom(zoomToMapbox(z, side), side)).toBeCloseTo(z, 6)
      }
    }
  })

  it('puts the whole globe at about Mapbox zoom 1 on a phone, because the globe fills 42% of the short side', () => {
    expect(zoomToMapbox(1, 390)).toBeCloseTo(1, 0)
  })

  it('gains one Mapbox zoom level for every doubling', () => {
    expect(zoomToMapbox(8, 600) - zoomToMapbox(4, 600)).toBeCloseTo(1, 9)
  })
})

describe('clamps', () => {
  it('keeps zoom and latitude in range', () => {
    expect(clampZoom(0.1)).toBe(0.8)
    expect(clampZoom(1e9)).toBe(20000)
    expect(clampZoom(5)).toBe(5)
    expect(clampLat(95)).toBe(80)
    expect(clampLat(-95)).toBe(-80)
  })
})

describe('wrap', () => {
  it('gives the shortest signed longitude difference', () => {
    expect(wrap(190)).toBe(-170)
    expect(wrap(-190)).toBe(170)
    expect(wrap(10)).toBe(10)
    expect(wrap(360)).toBe(0)
  })
})

describe('km', () => {
  it('measures great-circle distance', () => {
    expect(km({ lat: 0, lon: 0 }, { lat: 0, lon: 0 })).toBe(0)
    expect(km({ lat: 0, lon: 0 }, { lat: 0, lon: 90 })).toBeCloseTo((Math.PI / 2) * 6371, 3)
    // London to Paris is about 344 km.
    expect(km({ lat: 51.5072, lon: -0.1276 }, { lat: 48.8566, lon: 2.3522 })).toBeGreaterThan(335)
    expect(km({ lat: 51.5072, lon: -0.1276 }, { lat: 48.8566, lon: 2.3522 })).toBeLessThan(350)
  })
})

describe('kmPerPixel', () => {
  it('shrinks as you zoom in', () => {
    expect(kmPerPixel(2, 400)).toBeCloseTo(kmPerPixel(1, 400) / 2, 9)
  })
})

describe('visibleIds', () => {
  const vp = { W: 390, H: 844, ty: 0.4 }
  const points = [
    { lat: 51.5, lon: -0.1 }, // London
    { lat: -33.9, lon: 151.2 }, // Sydney: the far side from London
    { lat: 51.5, lon: 40 }, // far to the east
  ]

  it('finds the points on the near side of the globe', () => {
    expect(visibleIds(points, { lon: -0.1, lat: 51.5, zoom: 1 }, vp)).toEqual([0, 2])
  })

  it('leaves out points off the edge of the screen when zoomed in', () => {
    expect(visibleIds(points, { lon: -0.1, lat: 51.5, zoom: 12 }, vp)).toEqual([0])
    expect(visibleIds(points, { lon: 151.2, lat: -33.9, zoom: 12 }, vp)).toEqual([1])
  })

  it('leaves out points that would sit under the sheet', () => {
    // Look at a spot well north of London, close up: London is on screen but low down, under the sheet.
    expect(visibleIds(points, { lon: -0.1, lat: 70, zoom: 8 }, vp)).toEqual([])
  })
})

describe('fitZoom', () => {
  const phone = { W: 390, H: 844 }

  it('fits the box across the width of the screen when that is what limits it', () => {
    // A box wider than tall: 60 km across fills 80% of the width, once Mapbox's stretch away from the equator is allowed for.
    const z = fitZoom({ lat: 0, dx: 60, dy: 10 }, phone)
    expect(60 / kmPerPixel(z, 390)).toBeCloseTo(0.8 * 390, 6)
    const north = fitZoom({ lat: 60, dx: 60, dy: 10 }, phone)
    expect(60 / (kmPerPixel(north, 390) * Math.cos((60 * Math.PI) / 180))).toBeCloseTo(0.8 * 390, 6)
    expect(north).toBeLessThan(z)
  })

  it('fits the box down the part of the screen above the sheet when that is what limits it', () => {
    const z = fitZoom({ lat: 0, dx: 10, dy: 200 }, phone)
    expect(200 / kmPerPixel(z, 390)).toBeCloseTo(0.512 * 844, 6)
  })

  it('zooms out for a bigger box, and has limits', () => {
    expect(fitZoom({ lat: 50, dx: 500, dy: 500 }, phone)).toBeLessThan(fitZoom({ lat: 50, dx: 50, dy: 50 }, phone))
    expect(fitZoom({ lat: 50, dx: 0, dy: 0.01 }, phone)).toBe(400)
    expect(fitZoom({ lat: 0, dx: 1e6, dy: 1e6 }, phone)).toBe(0.8)
  })
})
