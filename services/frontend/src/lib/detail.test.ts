import { describeEvent, describePerformance, eventIcs, eventShare, mapsUrl, performanceIcs, performanceShare } from './detail'
import { DATES, world as makeWorld } from './fixtures'
import type { World } from './places'

let w: World
beforeEach(() => {
  w = makeWorld()
})

const NOW = new Date(2026, 11, 3, 9, 30)

describe('describeEvent', () => {
  it('reads the date, with the time when there is one', () => {
    expect(describeEvent(w.events[0], w.months)).toMatchObject({
      title: 'Fishies', category: 'Music', when: 'Wed 2 December 2026 · 23:30', place: 'Leeds, United Kingdom', fresh: true,
    })
    // 10 Jan 2027 is a Sunday, and the cinema row has no time.
    expect(describeEvent(w.events[2], w.months).when).toBe('Sun 10 January 2027')
  })

  it('describes where, and what the list below holds', () => {
    expect(describeEvent(w.events[0], w.months).description).toBe('At O2 Academy Leeds, Leeds. Repeats on several dates: 3 dates, next shown here, last Dec 16.')
    expect(describeEvent(w.events[2], w.months).description).toBe('At Rio Cinema, London. Screenings are listed below.')
    expect(describeEvent(w.events[3], w.months).description).toBe('In London. Approximate location (town level).')
  })

  it('names the source and links it', () => {
    expect(describeEvent(w.events[0], w.months)).toMatchObject({ sourceName: 'Data Thistle', sourceUrl: 'https://example.com/fishies', sourceNote: '' })
    expect(describeEvent(w.events[3], w.months)).toMatchObject({ sourceName: 'Venue on Google Maps', sourceNote: ' · no event page found' })
    expect(describeEvent(w.events[5], w.months).sourceName).toBe('')
  })
})

describe('mapsUrl', () => {
  it('searches Google Maps for the venue and its place', () => {
    expect(mapsUrl(w.events[0])).toBe('https://www.google.com/maps/search/?api=1&query=O2%20Academy%20Leeds%2C%20Leeds%2C%20United%20Kingdom')
    expect(describeEvent(w.events[0], w.months).mapsUrl).toBe(mapsUrl(w.events[0]))
  })

  it('searches the place alone when the source gave no venue', () => {
    expect(mapsUrl(w.events[5])).toBe('https://www.google.com/maps/search/?api=1&query=New%20York%2C%20United%20States%20of%20America')
  })
})

describe('describePerformance', () => {
  it('lists a show by date and time, with the venue beneath', () => {
    const p = describePerformance(w.events[0], DATES['0'][1])
    expect(p).toMatchObject({ when: 'Wed 9 Dec 2026 · 19:00, 21:30', venue: 'O2 Academy Leeds', href: '', what: 'Fishies', where: 'O2 Academy Leeds' })
    expect(p.calendarLabel).toBe('Add to calendar: Fishies, Wed 9 Dec 2026 · 19:00, 21:30, O2 Academy Leeds')
    expect(p.shareLabel).toBe('Share: Fishies, Wed 9 Dec 2026 · 19:00, 21:30, O2 Academy Leeds')
  })

  it('lists a film by title with the date beneath, for a cinema', () => {
    const p = describePerformance(w.events[2], DATES['2'][1])
    expect(p).toMatchObject({ when: 'Moonlight', venue: 'Sat 12 Dec 2026 · 18:00', what: 'Moonlight', where: 'Rio Cinema', href: 'https://example.com/m' })
  })

  it('leaves out the time for an all-day row', () => {
    expect(describePerformance(w.events[2], DATES['2'][0]).venue).toBe('Fri 11 Dec 2026')
  })
})

describe('performanceShare', () => {
  it('shares the show, where and when, with the link', () => {
    const p = describePerformance(w.events[0], DATES['0'][0])
    expect(performanceShare(p)).toEqual({ text: 'Fishies · O2 Academy Leeds · Wed 2 Dec 2026 · 23:30', url: 'https://example.com/d1' })
  })
})

describe('eventShare', () => {
  it('shares title, place and day', () => {
    expect(eventShare(w.events[4], w.months)).toBe('Cheese fair · Paris, France · Wed 3 February')
  })
})

describe('performanceIcs', () => {
  it('writes one event per showtime, ending after the given minutes', () => {
    const p = describePerformance(w.events[0], DATES['0'][1])
    const ics = performanceIcs(w.events[0], 0, p, NOW)
    const lines = ics.split('\r\n')
    expect(lines[0]).toBe('BEGIN:VCALENDAR')
    expect(lines.at(-1)).toBe('END:VCALENDAR')
    expect(lines.filter((l) => l === 'BEGIN:VEVENT')).toHaveLength(2)
    expect(lines).toContain('DTSTART:20261209T190000')
    expect(lines).toContain('DTEND:20261209T203000')
    expect(lines).toContain('DTSTART:20261209T213000')
    expect(lines).toContain('DTEND:20261209T230000')
    expect(lines).toContain('SUMMARY:Fishies')
    expect(lines).toContain('LOCATION:O2 Academy Leeds\\, Leeds\\, United Kingdom')
    expect(lines).toContain('DTSTAMP:20261203T093000')
  })

  it('makes an all-day event for 00:00, and adds the link when there is one', () => {
    const p = describePerformance(w.events[2], DATES['2'][0])
    const lines = performanceIcs(w.events[2], 2, p, NOW).split('\r\n')
    expect(lines).toContain('DTSTART;VALUE=DATE:20261211')
    expect(lines).toContain('DTEND;VALUE=DATE:20261212')
    expect(lines.some((l) => l.startsWith('URL:'))).toBe(false)
    const withLink = performanceIcs(w.events[0], 0, describePerformance(w.events[0], DATES['0'][0]), NOW)
    expect(withLink).toContain('URL:https://example.com/d1')
  })

  it('escapes commas, semicolons and backslashes in text', () => {
    const p = describePerformance(w.events[0], ['2026-12-09', 'A; B, C', '19:00', 60, ''])
    expect(performanceIcs(w.events[0], 0, p, NOW)).toContain('LOCATION:A\\; B\\, C\\, Leeds\\, United Kingdom')
  })
})

describe('eventIcs', () => {
  it('runs two hours from the start time', () => {
    const lines = eventIcs(w.events[0], 0, w.months, NOW).split('\r\n')
    expect(lines).toContain('DTSTART:20261202T233000')
    expect(lines).toContain('DTEND:20261203T013000')
    expect(lines).toContain('SUMMARY:Fishies')
    expect(lines).toContain('LOCATION:O2 Academy Leeds\\, Leeds\\, United Kingdom')
    expect(lines).toContain('URL:https://example.com/fishies')
  })

  it('is an all-day event when the source gave no time, rather than inventing one', () => {
    const lines = eventIcs(w.events[2], 2, w.months, NOW).split('\r\n')
    expect(lines).toContain('DTSTART;VALUE=DATE:20270110')
    expect(lines).toContain('DTEND;VALUE=DATE:20270111')
    expect(lines.some((l) => l.startsWith('DTSTART:'))).toBe(false)
  })
})
