import type { DatesFile } from './detail'
import type { RawRow } from './events'
import { buildWorld } from './places'

// A few events, enough to cover each branch of the logic, in the shape of the data file.

export const AS_OF = new Date(2026, 11, 2)

export const ROWS: RawRow[] = [
  [53.8023, -1.54678, 'music', 'Dec 2', 'Fishies', 'Leeds, United Kingdom', 1,
    { s: 'datathistle', q: 'h', u: 'https://example.com/fishies', t: '23:30', v: 'O2 Academy Leeds', n: 3, c: 'on several dates', d: 'Dec 16', i: 0 }],
  // The same spot as the first: one marker with a count.
  [53.8023, -1.54678, 'theatre', 'Dec 5', 'Hamlet', 'Leeds, United Kingdom', 0, { s: 'datathistle', q: 'h', t: '19:30', v: 'Playhouse', i: 1 }],
  [51.5072, -0.1276, 'film', 'Jan 10', 'Short films', 'London, United Kingdom', 0, { s: 'datathistle', q: 'h', u: 'https://example.com/films', v: 'Rio Cinema', k: 1, i: 2 }],
  [51.52, -0.1, 'music', 'Dec 20', 'Carols', 'London, United Kingdom', 0, { s: 'google', q: 'l', l: 'map' }],
  [48.8566, 2.3522, 'food', 'Feb 3', 'Cheese fair', 'Paris, France', 0, { s: 'datathistle', q: 'h', t: '10:00' }],
  [40.7128, -74.006, 'sport', 'Nov 20', 'Marathon', 'New York, United States of America', 0, null],
]

export const world = () => buildWorld(ROWS, AS_OF)

/** Performances for the events above that have a list: [ISO date, venue or film, times, minutes, link]. */
export const DATES: DatesFile = {
  '0': [
    ['2026-12-02', 'O2 Academy Leeds', '23:30', 0, 'https://example.com/d1'],
    ['2026-12-09', 'O2 Academy Leeds', '19:00,21:30', 90, ''],
  ],
  '2': [
    ['2026-12-11', 'Moonlight', '00:00', 0, ''],
    ['2026-12-12', 'Moonlight', '18:00', 110, 'https://example.com/m'],
  ],
}
