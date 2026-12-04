import { buildMonths, fanOutStacks, norm, parseEvents } from './events'
import { AS_OF, ROWS } from './fixtures'

describe('buildMonths', () => {
  it('lists twelve months from the given one, rolling over the year', () => {
    const months = buildMonths(AS_OF)
    expect(months).toHaveLength(12)
    expect(months[0]).toEqual({ ab: 'Dec', full: 'December', y: 2026 })
    expect(months[1]).toEqual({ ab: 'Jan', full: 'January', y: 2027 })
    expect(months[11]).toEqual({ ab: 'Nov', full: 'November', y: 2027 })
  })
})

describe('norm', () => {
  it('drops accents and case', () => {
    expect(norm('São Paulo')).toBe('sao paulo')
    expect(norm('Zürich')).toBe('zurich')
  })
})

describe('parseEvents', () => {
  const events = parseEvents(ROWS, buildMonths(AS_OF))

  it('takes colour, family and glyph from the topic group', () => {
    expect(events[0]).toMatchObject({ grp: 'music', fam: 'arts', title: 'Fishies', place: 'Leeds, United Kingdom' })
    expect(events[0].color).toMatch(/^#/)
    expect(events[0].glyph).toMatch(/^M/)
  })

  it('numbers the month from the first month of the range and sorts by day within it', () => {
    expect(events[0].mi).toBe(0)
    expect(events[2].mi).toBe(1)
    expect(events[5].mi).toBe(11)
    expect(events[0].ord).toBe(2)
    expect(events[1].ord).toBe(5)
    expect(events[2].ord).toBe(110)
  })

  it('reads the extra fields', () => {
    expect(events[0]).toMatchObject({ fresh: true, src: 'datathistle', time: '23:30', venue: 'O2 Academy Leeds', datesId: 0, hasD: true, series: 3, cad: 'on several dates', last: 'Dec 16' })
    expect(events[2]).toMatchObject({ cin: true, kind: 1 })
    expect(events[3]).toMatchObject({ approx: true, mapLink: true })
    expect(events[5].src).toBeUndefined()
  })

  it('normalises the place for matching a country', () => {
    expect(events[4].pn).toBe('paris, france')
  })
})

describe('fanOutStacks', () => {
  it('spreads events at one spot into a fixed spiral about 90 m apart, leaving the first in place', () => {
    const events = parseEvents(ROWS, buildMonths(AS_OF))
    fanOutStacks(events)
    expect(events[0].lat).toBe(53.8023)
    expect(events[0].lon).toBe(-1.54678)
    const dLat = (events[1].lat - 53.8023) * 111320
    const dLon = (events[1].lon - -1.54678) * 111320 * Math.cos((53.8023 * Math.PI) / 180)
    expect(Math.hypot(dLat, dLon)).toBeCloseTo(90, 0)
    // Events that are not stacked stay where they are.
    expect(events[4].lat).toBe(48.8566)
  })

  it('is deterministic', () => {
    const a = parseEvents(ROWS, buildMonths(AS_OF))
    const b = parseEvents(ROWS, buildMonths(AS_OF))
    fanOutStacks(a)
    fanOutStacks(b)
    expect(a.map((e) => [e.lat, e.lon])).toEqual(b.map((e) => [e.lat, e.lon]))
  })
})
