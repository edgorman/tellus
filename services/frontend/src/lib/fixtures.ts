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

/** More events, for searching them: one title at two venues, three at one venue, a town that is no ranked city, and one far away. */
export const SEARCH_ROWS: RawRow[] = [
  [53.4808, -2.2426, 'theatre', 'Dec 6', 'Saturday Night Comedy', 'Manchester, United Kingdom', 0, { s: 'datathistle', q: 'h', v: 'Frog and Bucket' }],
  [51.5136, -0.1365, 'theatre', 'Dec 13', 'Saturday Night Comedy', 'London, United Kingdom', 0, { s: 'datathistle', q: 'h', v: 'Soho Comedy Club' }],
  [51.5136, -0.1365, 'theatre', 'Dec 7', 'Late Show', 'London, United Kingdom', 0, { s: 'datathistle', q: 'h', v: 'Soho Comedy Club' }],
  [51.5136, -0.1365, 'theatre', 'Dec 9', 'Open Mic', 'London, United Kingdom', 0, { s: 'datathistle', q: 'h', v: 'Soho Comedy Club' }],
  [51.5946, -0.1096, 'film', 'Dec 4', 'Vue Wood Green · screenings', 'Wood Green, United Kingdom', 0, { s: 'datathistle', q: 'h', v: 'Vue Wood Green', k: 1 }],
  [51.5953, -0.1085, 'film', 'Dec 5', 'Cineworld Wood Green · screenings', 'Wood Green, United Kingdom', 0, { s: 'datathistle', q: 'h', v: 'Cineworld Wood Green', k: 1 }],
  [-33.8688, 151.2093, 'music', 'Dec 12', 'Open Mic', 'Sydney, Australia', 0, { s: 'datathistle', q: 'h', v: 'The Basement' }],
]

/** The fixture world with those events after the others: indexes 6 to 12. */
export const searchWorld = () => buildWorld([...ROWS, ...SEARCH_ROWS], AS_OF)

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
