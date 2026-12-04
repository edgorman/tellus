import { world as makeWorld } from './fixtures'
import { spotKey } from './events'
import { focusFor, spotFocus, type Focus, type World } from './places'
import { byDate, countryChips, eventSheetHeight, listModel, type EventRow } from './sheet'

let w: World
beforeEach(() => {
  w = makeWorld()
})

const ukFocus = (): Focus => focusFor(w, 'country', w.countries.findIndex((c) => c[0] === 'United Kingdom'))
const noFilter = { filter: null, sub: null } as const

describe('byDate', () => {
  it('sorts by month, then day, with the first month of the range first', () => {
    expect(byDate(w)).toEqual([0, 1, 3, 2, 4, 5])
  })
})

describe('listModel on the world view', () => {
  it('lists what is coming up next, soonest first, with no title of its own', () => {
    const m = listModel(w, { pf: null, fids: [], mi: -1, ...noFilter })
    expect(m.title).toBeNull()
    expect(m.rows[0]).toEqual({ type: 'head', text: 'Coming up' })
    expect(m.rows.slice(1).map((r) => (r as EventRow).title)).toEqual(['Fishies', 'Hamlet', 'Carols', 'Short films', 'Cheese fair', 'Marathon'])
    expect(m.catChips).toEqual([])
  })

  it('limits the list to the chosen month', () => {
    const m = listModel(w, { pf: null, fids: [], mi: 1, ...noFilter })
    expect(m.rows.slice(1).map((r) => (r as EventRow).title)).toEqual(['Short films'])
  })
})

describe('listModel for a spot', () => {
  it('titles the sheet with the spot, and counts the events here that the month leaves', () => {
    const pf = spotFocus(w, spotKey(w.events[0]))!
    const all = listModel(w, { pf, fids: pf.ids, mi: -1, ...noFilter })
    expect(all.title).toBe('Leeds')
    expect(all.sub).toBe('2 events here')
    expect(all.rows.map((r) => (r as EventRow).title)).toEqual(['Fishies', 'Hamlet'])
    // The month and the topic narrow the list, and the count with it: it is the count on the spot's marker.
    expect(listModel(w, { pf, fids: [1], mi: 0, ...noFilter }).sub).toBe('1 event here')
    expect(listModel(w, { pf, fids: pf.ids, mi: -1, filter: 'arts', sub: null }).sub).toBe('2 events here')
    expect(listModel(w, { pf, fids: pf.ids, mi: -1, filter: 'arts', sub: 'music' }).sub).toBe('1 event here')
  })
})

describe('listModel for a place', () => {
  it('titles the sheet with the place and lists its events by date, with the place and date as the subtitle of each', () => {
    const pf = ukFocus()
    const m = listModel(w, { pf, fids: pf.ids, mi: -1, ...noFilter })
    expect(m.title).toBe('United Kingdom')
    expect(m.rows.map((r) => (r as EventRow).title)).toEqual(['Fishies', 'Hamlet', 'Carols', 'Short films'])
    expect((m.rows[0] as EventRow).sub).toBe('Leeds, United Kingdom · Dec 2')
    expect((m.rows[0] as EventRow).fresh).toBe(true)
  })

  it('offers topic chips with counts when there is more than a couple of events', () => {
    const pf = ukFocus()
    const m = listModel(w, { pf, fids: pf.ids, mi: -1, ...noFilter })
    expect(m.catChips.map((c) => [c.label, c.on])).toEqual([['All 4', true], ['Arts & culture 4', false]])
    expect(m.catChips[0].patch).toEqual({ filter: null, sub: null })
    expect(m.catChips[1].patch).toEqual({ filter: 'arts', sub: null })
    expect(m.subChips).toEqual([])
  })

  it('narrows to a family, and offers its kinds of event', () => {
    const pf = ukFocus()
    const m = listModel(w, { pf, fids: pf.ids, mi: -1, filter: 'arts', sub: null })
    expect(m.catChips[1]).toMatchObject({ label: 'Arts & culture 4', on: true, patch: { filter: null, sub: null } })
    expect(m.subChips.map((c) => c.label)).toEqual(['Music 2', 'Theatre 1', 'Film 1'])
    const sub = listModel(w, { pf, fids: pf.ids, mi: -1, filter: 'arts', sub: 'music' })
    expect(sub.rows.map((r) => (r as EventRow).title)).toEqual(['Fishies', 'Carols'])
    expect(sub.subChips.find((c) => c.on)).toMatchObject({ label: 'Music 2', patch: { sub: null } })
  })

  it('says why the list is empty', () => {
    const pf = focusFor(w, 'country', w.countries.findIndex((c) => c[0] === 'Japan'))
    expect(listModel(w, { pf, fids: [], mi: -1, ...noFilter }).rows).toEqual([{ type: 'head', text: 'No upcoming events here yet' }])
    const uk = ukFocus()
    expect(listModel(w, { pf: uk, fids: [], mi: 5, ...noFilter }).rows).toEqual([{ type: 'head', text: 'Nothing on this month' }])
  })

  it('shows a message focus as its subtitle, and counts the events in a live view', () => {
    const note: Focus = { id: 'note', kind: 'note', title: 'Not sure about that', sub: 'Try a city or country.', ids: [] }
    expect(listModel(w, { pf: note, fids: [], mi: -1, ...noFilter })).toMatchObject({ title: 'Not sure about that', sub: 'Try a city or country.' })
    const view: Focus = { id: 'view', kind: 'view', live: true, title: 'Around Leeds', ids: [0, 1] }
    expect(listModel(w, { pf: view, fids: view.ids, mi: -1, ...noFilter }).sub).toBe('2 events in view')
    expect(listModel(w, { pf: { ...view, ids: [0] }, fids: [0], mi: -1, ...noFilter }).sub).toBe('1 event in view')
  })

  it('caps a long list and says how many more there are', () => {
    const big: World = { ...w, events: Array.from({ length: 130 }, (_, i) => ({ ...w.events[0], ord: i })) }
    const ids = big.events.map((_, i) => i)
    const m = listModel(big, { pf: { id: 'x', kind: 'filter', title: 'Everything', ids }, fids: ids, mi: -1, ...noFilter })
    expect(m.rows).toHaveLength(101)
    expect(m.rows.at(-1)).toEqual({ type: 'head', text: '30 more · zoom in or use the filters to narrow down' })
  })
})

describe('countryChips', () => {
  it('lists the countries that have events, busiest first', () => {
    expect(countryChips(w, -1)).toEqual([
      { k: expect.any(Number), name: 'United Kingdom', n: 4 },
      { k: expect.any(Number), name: 'France', n: 1 },
      { k: expect.any(Number), name: 'United States of America', n: 1 },
    ])
  })

  it('counts a chosen month, and drops countries with nothing in it', () => {
    expect(countryChips(w, 0).map((c) => [c.name, c.n])).toEqual([['United Kingdom', 3]])
    expect(countryChips(w, 2).map((c) => [c.name, c.n])).toEqual([['France', 1]])
  })

  it('falls back to the whole year for a month with nothing anywhere', () => {
    expect(countryChips(w, 7)[0]).toMatchObject({ name: 'United Kingdom', n: 4 })
  })
})

describe('eventSheetHeight', () => {
  it('is what the event needs when that fits', () => {
    expect(eventSheetHeight(447, 844)).toBe(447)
  })

  it('is never shorter than the list, which is a third of the screen between 240 and 400 px', () => {
    expect(eventSheetHeight(100, 844)).toBe(281)
    expect(eventSheetHeight(100, 600)).toBe(240)
    expect(eventSheetHeight(100, 1500)).toBe(400)
  })

  it('stops at 65% of the screen, where the rest of the event scrolls', () => {
    expect(eventSheetHeight(900, 844)).toBe(549)
    expect(eventSheetHeight(447, 600)).toBe(390)
  })

  it('keeps the list height on a screen too short for both', () => {
    expect(eventSheetHeight(447, 300)).toBe(240)
  })
})

describe('listModel for a search', () => {
  it('titles the sheet with the search and counts the events found, which the month leaves', () => {
    const pf: Focus = { id: 'search:x', kind: 'search', title: '“x”', ids: [0, 1, 3] }
    const m = listModel(w, { pf, fids: [0, 1, 3], mi: -1, ...noFilter })
    expect(m.title).toBe('“x”')
    expect(m.sub).toBe('3 events found')
    expect(m.rows.map((r) => (r as EventRow).title)).toEqual(['Fishies', 'Hamlet', 'Carols'])
    expect(listModel(w, { pf, fids: [3], mi: 0, ...noFilter }).sub).toBe('1 event found')
  })
})
