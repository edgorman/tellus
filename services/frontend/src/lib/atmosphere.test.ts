import { ATMOSPHERE_GONE_AT, atmosphereFog, atmosphereStrength } from './atmosphere'

type Stops = Array<number | string>

/** What Mapbox does with an `interpolate` on zoom: a straight line between stops, held beyond the ends. */
function at(expression: unknown[], zoom: number): number {
  const stops = expression.slice(3) as Stops
  const zs = stops.filter((_, i) => i % 2 === 0) as number[]
  const vs = stops.filter((_, i) => i % 2 === 1).map((v) => (typeof v === 'string' ? Number(/,\s*([\d.]+)\)$/.exec(v)![1]) : v))
  if (zoom <= zs[0]) return vs[0]
  for (let i = 1; i < zs.length; i++) {
    if (zoom <= zs[i]) return vs[i - 1] + ((vs[i] - vs[i - 1]) * (zoom - zs[i - 1])) / (zs[i] - zs[i - 1])
  }
  return vs[vs.length - 1]
}

describe('atmosphereStrength', () => {
  it('is full fully zoomed out, gone where the fade ends, and only ever goes down', () => {
    expect(atmosphereStrength(0)).toBe(1)
    expect(atmosphereStrength(1)).toBe(0)
    let last = 1
    for (let p = 0.05; p <= 1.0001; p += 0.05) {
      const s = atmosphereStrength(p)
      expect(s).toBeLessThanOrEqual(last)
      last = s
    }
  })

  it('holds at the ends for a progress outside 0..1', () => {
    expect(atmosphereStrength(-1)).toBe(1)
    expect(atmosphereStrength(2)).toBe(0)
  })
})

describe('atmosphereFog', () => {
  const MIN = 1.7
  const MAX = 15.3
  const GONE = MIN + ATMOSPHERE_GONE_AT * (MAX - MIN)
  const fog = atmosphereFog(MIN, MAX) as unknown as Record<string, unknown[]>

  it('is at full strength fully zoomed out', () => {
    expect(at(fog['horizon-blend'], MIN)).toBe(0.035)
    expect(at(fog.color, MIN)).toBe(1)
    expect(at(fog['high-color'], MIN)).toBe(1)
  })

  it('is gone 60% of the way from fully zoomed out to the closest zoom, and stays gone', () => {
    expect(ATMOSPHERE_GONE_AT).toBe(0.6)
    for (const property of ['color', 'high-color', 'horizon-blend']) {
      expect(at(fog[property], GONE)).toBeCloseTo(0, 9)
      expect(at(fog[property], MAX)).toBe(0)
    }
  })

  it('thins steadily in between, for every part of it', () => {
    for (const property of ['color', 'high-color', 'horizon-blend']) {
      const full = at(fog[property], MIN)
      let last = full
      for (let z = MIN; z <= MAX; z += 0.25) {
        const v = at(fog[property], z)
        expect(v).toBeLessThanOrEqual(last)
        last = v
      }
      // Halfway to where it is gone it is part-way out, on the curve.
      expect(at(fog[property], (MIN + GONE) / 2) / full).toBeCloseTo(atmosphereStrength(0.5), 3)
    }
  })

  it('has zoom stops that rise, as Mapbox needs', () => {
    for (const property of ['color', 'high-color', 'horizon-blend']) {
      const zs = (fog[property].slice(3) as Stops).filter((_, i) => i % 2 === 0) as number[]
      zs.slice(1).forEach((z, i) => expect(z).toBeGreaterThan(zs[i]))
    }
  })

  it('leaves the stars and space as they are: they are not atmosphere', () => {
    expect(fog['star-intensity']).toBe(0.75)
    expect(fog['space-color']).toBe('rgb(5, 8, 12)')
  })
})
