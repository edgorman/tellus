import { readFileSync } from 'node:fs'
import { GROUPS } from './lib/categories'
import type { DatesFile } from './lib/detail'
import { buildMonths, parseEvents, type RawRow } from './lib/events'

// The fixed data set is a file in the repository, so these check the file rather than the code.

const read = <T>(name: string) => JSON.parse(readFileSync(new URL('../public/data/' + name, import.meta.url), 'utf8')) as T
const { asOf, rows } = read<{ asOf: string; rows: RawRow[] }>('events.json')
const dates = read<DatesFile>('dates.json')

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
