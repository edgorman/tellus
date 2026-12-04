import { spotKey } from './events'
import { eventHits, matchEvents, queryWords, resultFor } from './eventSearch'
import { searchWorld } from './fixtures'
import type { World } from './places'

let w: World
beforeEach(() => {
  w = searchWorld()
})

// Events: 0 Fishies (O2 Academy Leeds), 1 Hamlet (Playhouse, Leeds), 2 Short films (Rio Cinema, London), 3 Carols (London),
// 4 Cheese fair (Paris), 5 Marathon (New York), 6 and 7 Saturday Night Comedy (Frog and Bucket, Manchester; Soho Comedy
// Club, London), 8 Late Show and 9 Open Mic (Soho Comedy Club), 10 and 11 the Wood Green cinemas, 12 Open Mic (Sydney).
const ids = (text: string) => matchEvents(w, text).map((m) => m.i)

describe('queryWords', () => {
  it('drops a leading "show", filler and one-letter words, and keeps what is left', () => {
    expect(queryWords('show music')).toEqual(['music'])
    expect(queryWords('Events in Leeds, please')).toEqual(['events', 'leeds', 'please'])
    expect(queryWords('what’s on')).toEqual(['whats'])
    expect(queryWords('Rock of Ages')).toEqual(['rock', 'ages'])
  })

  it('keeps the words as they were when nothing else is left', () => {
    expect(queryWords('in')).toEqual(['in'])
    expect(queryWords('show')).toEqual(['show'])
  })

  it('reads an apostrophe as part of the word, and ignores case, accents and punctuation', () => {
    expect(queryWords('Valentine’s Day, ÉCLAIR!')).toEqual(['valentines', 'day', 'eclair'])
  })
})

describe('matchEvents', () => {
  it('needs every word to start a word of the title, venue or place, in any order', () => {
    expect(ids('o2 acad')).toEqual([0])
    expect(ids('academy o2')).toEqual([0])
    expect(ids('fish')).toEqual([0])
    expect(ids('fishies zzz')).toEqual([])
    // Not from the middle of a word.
    expect(ids('ishies')).toEqual([])
  })

  it('ignores case and accents', () => {
    expect(ids('FÍSHÏES')).toEqual([0])
  })

  it('looks at the town of a place but not its country, or "united" would match every event', () => {
    expect(ids('united')).toEqual([])
    expect(ids('kingdom')).toEqual([])
    expect(ids('london').sort()).toContain(3)
  })

  it('needs two letters', () => {
    expect(ids('f')).toEqual([])
    expect(ids('')).toEqual([])
  })

  it('puts a match in the title first, then the venue, then the place, then a mixture, and by date within each', () => {
    const m = matchEvents(w, 'comedy')
    // The two Saturday Night Comedy events by title; the rest are at the Soho Comedy Club, a venue.
    expect(m.map((x) => [x.i, x.rank])).toEqual([[6, 0], [7, 0], [8, 1], [9, 1]])
    const leeds = matchEvents(w, 'leeds').map((x) => [x.i, x.rank])
    // Fishies by its venue, O2 Academy Leeds; Hamlet only by its place.
    expect(leeds).toEqual([[0, 1], [1, 2]])
    // Spread over title and place: "hamlet" is the title, "leeds" the place.
    expect(matchEvents(w, 'hamlet leeds').map((x) => [x.i, x.rank])).toEqual([[1, 3]])
  })

  it('finds an event by an apostrophe-less spelling', () => {
    const v = { ...w, events: w.events.map((e, i) => (i === 2 ? { ...e, title: 'Valentine’s Night' } : e)) }
    expect(matchEvents(v, 'valentines night').map((x) => x.i)).toEqual([2])
  })
})

describe('eventHits', () => {
  it('offers an event whose title matches, with its venue, or its town where it has no venue', () => {
    expect(eventHits(w, 'fish')).toEqual([{ label: 'Fishies', hint: 'O2 Academy Leeds', ids: [0] }])
    expect(eventHits(w, 'carol')).toEqual([{ label: 'Carols', hint: 'London', ids: [3] }])
  })

  it('offers one line for the events at a venue whose name matches, with their number', () => {
    // By date: Late Show, Open Mic, then Saturday Night Comedy.
    expect(eventHits(w, 'soho')).toEqual([{ label: 'Soho Comedy Club', hint: '3 events', ids: [8, 9, 7] }])
  })

  it('offers the event itself when only one is at a venue', () => {
    expect(eventHits(w, 'frog')).toEqual([{ label: 'Saturday Night Comedy', hint: 'Frog and Bucket', ids: [6] }])
  })

  it('keeps the same venue name in two places as two venues', () => {
    const v = { ...w, events: w.events.map((e, i) => (i === 0 ? { ...e, venue: 'Soho Comedy Club' } : e)) }
    expect(eventHits(v, 'soho').map((h) => [h.label, h.hint, h.ids])).toEqual([
      ['Fishies', 'Soho Comedy Club', [0]],
      ['Soho Comedy Club', '3 events', [8, 9, 7]],
    ])
  })

  it('offers one line for a place with several events, unless a ranked city already offers it', () => {
    // The Wood Green cinemas are matched by venue; with their venues and titles changed, by their town.
    const v = { ...w, events: w.events.map((e, i) => (i === 10 || i === 11 ? { ...e, venue: undefined, title: 'Screenings ' + i } : e)) }
    expect(eventHits(v, 'wood gr')).toEqual([{ label: 'Wood Green', hint: '2 events', ids: [10, 11] }])
    // London is a ranked city, so its events are not offered as a place.
    expect(eventHits(w, 'lond').every((h) => h.label !== 'London')).toBe(true)
  })
})

describe('resultFor', () => {
  it('opens the one event', () => {
    expect(resultFor(w, [4], 'x')).toEqual({ type: 'event', i: 4 })
  })

  it('opens the spot when the events are all of it', () => {
    expect(resultFor(w, [7, 8, 9], 'Soho Comedy Club')).toEqual({ type: 'spot', key: spotKey(w.events[7]) })
  })

  it('lists them, with the box to frame, when they are some of a spot or at several', () => {
    const some = resultFor(w, [8, 9], '“late”')
    expect(some).toMatchObject({ type: 'events', focus: { kind: 'search', title: '“late”', ids: [8, 9] } })
    const two = resultFor(w, [6, 7], '“saturday night comedy”')
    expect(two).toMatchObject({ type: 'events', focus: { id: 'search:“saturday night comedy”', ids: [6, 7] } })
    const x = (two as { extent: { lon: number; lat: number; dx: number; dy: number } }).extent
    expect(x.lon).toBeCloseTo((-2.2426 + -0.1365) / 2, 6)
    expect(x.lat).toBeCloseTo((53.4808 + 51.5136) / 2, 6)
    // London to Manchester is about 260 km, nearly all of it north to south.
    expect(x.dy).toBeGreaterThan(200)
    expect(x.dx).toBeLessThan(x.dy)
  })

  it('does not frame events on other sides of the world', () => {
    expect(resultFor(w, [9, 12], 'Open Mic')).toMatchObject({ type: 'events', extent: null })
  })
})
