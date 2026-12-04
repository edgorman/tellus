import { readFileSync } from 'node:fs'
import { GROUPS } from './lib/categories'
import type { DatesFile } from './lib/detail'
import { buildMonths, parseEvents, type RawRow } from './lib/events'
import type { Town } from './lib/places'

// The fixed data set is a file in the repository, so these check the file rather than the code.

const read = <T>(name: string) => JSON.parse(readFileSync(new URL('../public/data/' + name, import.meta.url), 'utf8')) as T
const { asOf, rows } = read<{ asOf: string; rows: RawRow[] }>('events.json')
const dates = read<DatesFile>('dates.json')
const towns = read<Town[]>('towns.json')

describe('public/data/events.json', () => {
  it('says when it was collected', () => {
    expect(asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('has rows with a valid place, topic, month and a title', () => {
    const [y, m, d] = asOf.split('-').map(Number)
    const months = new Set(buildMonths(new Date(y, m - 1, d)).map((x) => x.ab))
    expect(rows.length).toBeGreaterThan(100)
    for (const r of rows) {
      expect(r[0]).toBeGreaterThanOrEqual(-90)
      expect(r[0]).toBeLessThanOrEqual(90)
      expect(r[1]).toBeGreaterThanOrEqual(-180)
      expect(r[1]).toBeLessThanOrEqual(180)
      expect(Object.keys(GROUPS)).toContain(r[2])
      expect(months.has(r[3].split(' ')[0])).toBe(true)
      expect(Number(r[3].split(' ')[1])).toBeGreaterThanOrEqual(1)
      expect(r[4]).not.toBe('')
      expect(r[5]).not.toBe('')
    }
  })

  it('gives every event an id of its own from its title, venue and place, so a shared link never depends on row order', () => {
    const [y, m, d] = asOf.split('-').map(Number)
    const ids = parseEvents(rows, buildMonths(new Date(y, m - 1, d))).map((e) => e.id)
    expect(new Set(ids).size).toBe(rows.length)
    expect(ids.filter((id) => id.includes('-'))).toEqual([])
  })

  it('has a list of dates for every event that points at one', () => {
    for (const r of rows) {
      const i = r[7]?.i
      if (i !== undefined) expect(dates[String(i)]?.length).toBeGreaterThan(0)
    }
  })
})

describe('public/data/dates.json', () => {
  it('has rows of ISO date, name, times, minutes and link', () => {
    for (const list of Object.values(dates)) {
      for (const r of list) {
        expect(r[0]).toMatch(/^\d{4}-\d{2}-\d{2}$/)
        expect(typeof r[1]).toBe('string')
        expect(r[2]).toMatch(/^\d{2}:\d{2}(,\d{2}:\d{2})*$/)
        expect(typeof r[3]).toBe('number')
      }
    }
  })
})

describe('public/data/towns.json', () => {
  it('has rows of name, position, population in thousands and country, biggest first', () => {
    expect(towns.length).toBeGreaterThan(50000)
    towns.forEach((t, i) => {
      expect(t[0]).not.toBe('')
      expect(t[1]).toBeGreaterThanOrEqual(-90)
      expect(t[1]).toBeLessThanOrEqual(90)
      expect(t[2]).toBeGreaterThanOrEqual(-180)
      expect(t[2]).toBeLessThanOrEqual(180)
      expect(t[3]).toBeGreaterThanOrEqual(5)
      if (i > 0) expect(t[3]).toBeLessThanOrEqual(towns[i - 1][3])
      expect(t[4]).toMatch(/^[A-Z]{2}$/)
      expect(t[5] === undefined || t[5] === 1).toBe(true)
    })
  })

  it('has no town bigger than the radius the place naming looks for', () => {
    expect(Math.sqrt(towns[0][3] / 12.566)).toBeLessThanOrEqual(50)
  })

  it('has the towns the ranked cities lack, and marks the cities it repeats', () => {
    const named = (name: string) => towns.filter((t) => t[0] === name && Math.abs(t[1] - 51) < 3 && Math.abs(t[2] + 1) < 3)
    expect(named('Southampton')).toEqual([['Southampton', 50.904, -1.404, expect.any(Number), 'GB']])
    // Leeds is one of the ranked cities, so its label comes from there.
    expect(named('Eastleigh')).toHaveLength(1)
    expect(towns.find((t) => t[0] === 'Leeds' && t[1] > 53 && t[1] < 54)![5]).toBe(1)
  })

  it('has Maidenhead, which only the towns have, and tells the Londons apart by country', () => {
    expect(towns.filter((t) => t[0] === 'Maidenhead')).toEqual([['Maidenhead', 51.523, -0.72, expect.any(Number), 'GB']])
    expect(towns.filter((t) => t[0] === 'London').map((t) => t[4])).toEqual(expect.arrayContaining(['GB', 'CA']))
  })
})
