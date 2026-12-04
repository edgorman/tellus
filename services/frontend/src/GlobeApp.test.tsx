import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import GlobeApp from './GlobeApp'
import type { DatesFile } from './lib/detail'
import { spotKey } from './lib/events'
import { DATES, searchWorld, world as makeWorld } from './lib/fixtures'
import { townZoom, withTowns, type Town } from './lib/places'
import type { GlobeProps } from './components/Globe'

// The real map needs WebGL, so the app is tested against a stand-in that records what it was given and what it was asked to do.
const globe = vi.hoisted(() => ({
  props: null as unknown as GlobeProps,
  flyTo: vi.fn(),
  view: vi.fn(() => ({ lon: -8, lat: 30, zoom: 1 })),
}))
vi.mock('./components/Globe', async () => {
  const { useImperativeHandle } = await import('react')
  return {
    default: function GlobeStub(props: GlobeProps) {
      globe.props = props
      useImperativeHandle(props.ref, () => ({ flyTo: globe.flyTo, view: globe.view }))
      return <div data-testid="globe" />
    },
  }
})

const browser = vi.hoisted(() => ({
  downloadFile: vi.fn(() => true),
  shareOrCopy: vi.fn(async () => 'copied' as const),
  locate: vi.fn(),
}))
vi.mock('./lib/browser', () => browser)

const config = { siteUrl: 'https://tellus.example.com', siteName: 'tellus', mapboxAccessToken: 'pk.test', version: 'abc1234', githubRepo: 'owner/repo' }
const noDates = () => new Promise<never>(() => {})

function setup(loadDates: () => Promise<DatesFile> = noDates) {
  const user = userEvent.setup()
  const world = makeWorld()
  render(<GlobeApp world={world} config={config} loadDates={loadDates} />)
  return { user, world }
}

beforeEach(() => {
  window.history.replaceState(null, '', '/')
  globe.flyTo.mockClear()
  globe.view.mockReturnValue({ lon: -8, lat: 30, zoom: 1 })
  browser.downloadFile.mockClear()
  browser.shareOrCopy.mockClear()
  browser.locate.mockReset()
})

const search = (_user: ReturnType<typeof userEvent.setup>) => screen.getByRole('textbox', { name: /search a place/i })
const expand = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: 'Drag to resize, tap to expand' }))

describe('the world view', () => {
  it('gives the map its token, the events, and the idle spin', () => {
    setup()
    expect(globe.props.token).toBe('pk.test')
    expect(globe.props.shown).toHaveLength(6)
    expect(globe.props.shown.every((s) => s.lit)).toBe(true)
    expect(globe.props.spin).toBe(true)
    expect(globe.props.ty).toBe(0.4)
  })

  it('shows a line to start from and the busiest countries, then the soonest events when the sheet is opened', async () => {
    const { user } = setup()
    expect(screen.getByRole('heading', { level: 2, name: 'Find your next event' })).toBeInTheDocument()
    expect(screen.queryByText('Coming up')).not.toBeInTheDocument()
    await expand(user)
    expect(screen.getByText('Coming up')).toBeInTheDocument()
    const rows = screen.getAllByRole('button', { name: /·/ })
    expect(rows[0]).toHaveTextContent('Fishies')
    expect(screen.queryByRole('group', { name: 'Busiest countries' })).toBeInTheDocument()
    const chips = screen.getByRole('group', { name: 'Busiest countries' })
    expect(within(chips).getByRole('button', { name: /United Kingdom/ })).toHaveTextContent('4')
    expect(within(chips).getByRole('button', { name: /France/ })).toBeInTheDocument()
  })

  it('has no watch, profile or sign-in, which wait for a server', () => {
    setup()
    expect(screen.queryByRole('button', { name: /watch|profile|sign in/i })).not.toBeInTheDocument()
  })
})

describe('the map credits', () => {
  // Mapbox's terms keep its logo and attribution on screen. They sit beside the side controls, at the height this variable gives them.
  const watchers = new Set<() => void>()
  let screenW: number
  let sheetH: number
  beforeEach(() => {
    screenW = 390
    sheetH = 194
    vi.stubGlobal(
      'ResizeObserver',
      class {
        notify: () => void
        constructor(notify: () => void) {
          this.notify = notify
        }
        observe() {
          watchers.add(this.notify)
          this.notify()
        }
        disconnect() {
          watchers.delete(this.notify)
        }
      },
    )
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => screenW)
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => 844)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return { height: this.classList.contains('tl-dock') ? sheetH : 0 } as DOMRect
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    watchers.clear()
  })

  const creditBottom = () => document.querySelector<HTMLElement>('.tl-root')!.style.getPropertyValue('--tl-credit-bottom')
  const sideControls = () => screen.getByRole('button', { name: 'Zoom out to the whole world' }).parentElement!
  const resizeSheet = (h: number) => {
    sheetH = h
    act(() => watchers.forEach((notify) => notify()))
  }

  it('ride level with the side controls, just above the sheet', () => {
    setup()
    expect(creditBottom()).toBe('204px')
    expect(sideControls().style.bottom).toBe('204px')
    resizeSheet(300)
    expect(creditBottom()).toBe('310px')
    expect(sideControls().style.bottom).toBe('310px')
  })

  it('stay beside the side controls on a wide screen while the sheet grows', () => {
    screenW = 1440
    setup()
    expect(creditBottom()).toBe('204px')
    resizeSheet(600)
    expect(creditBottom()).toBe('204px')
    expect(sideControls().style.bottom).toBe('204px')
  })

  it('stay on screen, above the sheet, when it leaves the side controls no room', () => {
    setup()
    resizeSheet(720)
    expect(sideControls()).toHaveStyle({ opacity: '0' })
    expect(creditBottom()).toBe('730px')
    // The sheet stops 90 px short of the top, so at its tallest they are still clear of it.
    resizeSheet(754)
    expect(creditBottom()).toBe('764px')
    resizeSheet(800)
    expect(creditBottom()).toBe('764px')
  })
})

describe('searching', () => {
  it('suggests places and topics as you type', async () => {
    const { user } = setup()
    await user.type(search(user), 'lee')
    const options = screen.getAllByRole('option')
    expect(options[0]).toHaveTextContent('Leeds')
    expect(options[0]).toHaveTextContent('United Kingdom')
    expect(globe.props.spin).toBe(false)
  })

  describe('for a town', () => {
    const MAIDENHEAD: Town = ['Maidenhead', 51.523, -0.72, 70, 'GB']
    const withTown = () => {
      const user = userEvent.setup()
      render(<GlobeApp world={withTowns(makeWorld(), [MAIDENHEAD])} config={config} loadDates={noDates} />)
      return user
    }

    it('flies to a suggested town with the sheet open, and the sheet names the place it lands on', async () => {
      const user = withTown()
      await user.type(search(user), 'maidenh')
      expect(screen.getByRole('option', { name: /Maidenhead.*United Kingdom/ })).toBeInTheDocument()
      await user.click(screen.getByRole('option', { name: /Maidenhead/ }))
      expect(globe.flyTo).toHaveBeenCalledWith(-0.72, 51.523, townZoom(70), 0.32)
      expect(search(user)).toHaveValue('')
      await act(async () => globe.props.onSettle({ lon: -0.72, lat: 51.523, zoom: townZoom(70) }))
      expect(screen.getByRole('heading', { level: 2, name: 'Around Maidenhead' })).toBeInTheDocument()
    })

    it('goes there too when the name is typed in full and sent', async () => {
      const user = withTown()
      await user.type(search(user), 'Maidenhead{Enter}')
      expect(globe.flyTo).toHaveBeenCalledWith(-0.72, 51.523, townZoom(70), 0.32)
      expect(screen.queryByText('Not sure about that')).not.toBeInTheDocument()
    })
  })

  describe('for events', () => {
    const withEvents = () => {
      const user = userEvent.setup()
      render(<GlobeApp world={searchWorld()} config={config} loadDates={noDates} />)
      return user
    }

    it('flies to a suggested event and opens it, as a tap on its pin does', async () => {
      const user = withEvents()
      await user.type(search(user), 'fish')
      await user.click(screen.getByRole('option', { name: /Fishies.*O2 Academy Leeds/ }))
      expect(globe.flyTo).toHaveBeenCalledWith(-1.54678, 53.8023, 90, 0.26)
      expect(globe.props.selected).toBe(0)
      expect(screen.getByRole('heading', { name: 'Fishies' })).toBeInTheDocument()
      expect(search(user)).toHaveValue('')
    })

    it('goes to an event named in full and sent', async () => {
      const user = withEvents()
      await user.type(search(user), 'O2 Academy Leeds{Enter}')
      expect(globe.flyTo).toHaveBeenCalledWith(-1.54678, 53.8023, 90, 0.26)
      expect(globe.props.selected).toBe(0)
      expect(screen.queryByText('Not sure about that')).not.toBeInTheDocument()
    })

    it('lists the events at a venue, as a tap on their count marker does', async () => {
      const user = withEvents()
      await user.type(search(user), 'soho')
      await user.click(screen.getByRole('option', { name: /Soho Comedy Club.*3 events/ }))
      expect(globe.flyTo).toHaveBeenCalledWith(-0.1365, 51.5136, 90, 0.32)
      expect(screen.getByRole('heading', { level: 2, name: 'Soho Comedy Club' })).toBeInTheDocument()
      expect(screen.getByText('3 events here')).toBeInTheDocument()
    })

    it('lists events in several places and frames them, with the others dimmed', async () => {
      const user = withEvents()
      await user.type(search(user), 'saturday night comedy{Enter}')
      expect(screen.getByRole('heading', { level: 2, name: '“saturday night comedy”' })).toBeInTheDocument()
      expect(screen.getByText('2 events found')).toBeInTheDocument()
      const [lon, lat, zoom, ty] = globe.flyTo.mock.calls.at(-1)!
      expect(lon).toBeCloseTo((-2.2426 + -0.1365) / 2, 6)
      expect(lat).toBeCloseTo((53.4808 + 51.5136) / 2, 6)
      // Manchester to London is about 260 km: far enough out to hold both, in far enough that they are not specks.
      expect(zoom).toBeGreaterThan(5)
      expect(zoom).toBeLessThan(60)
      expect(ty).toBe(0.32)
      expect(globe.props.shown.filter((x) => x.lit).map((x) => x.i)).toEqual([6, 7])
      expect(search(user)).toHaveValue('')
    })

    it('lists events too far apart to frame, and flies out to show them', async () => {
      const user = withEvents()
      await user.type(search(user), 'open mic{Enter}')
      expect(screen.getByText('2 events found')).toBeInTheDocument()
      expect(globe.flyTo).toHaveBeenLastCalledWith(-8, 30, 1, 0.32)
      expect(globe.props.shown.filter((x) => x.lit).map((x) => x.i)).toEqual([9, 12])
    })

    it('drops the topic chosen before, so the events found are not hidden by it', async () => {
      const user = withEvents()
      await user.type(search(user), 'whats on{Enter}')
      await user.click(screen.getByRole('button', { name: /^Festivals & food/ }))
      await user.type(search(user), 'soho comedy club{Enter}')
      expect(screen.getByText('3 events here')).toBeInTheDocument()
    })
  })

  it('goes to a suggested city: flies there and lists its events, with a way back up', async () => {
    const { user } = setup()
    await user.type(search(user), 'lee')
    await user.click(screen.getByRole('option', { name: /^Leeds/ }))
    expect(globe.flyTo).toHaveBeenCalledWith(-1.55, 53.79, 250, 0.32)
    expect(screen.getByRole('heading', { level: 2, name: 'Leeds' })).toBeInTheDocument()
    expect(screen.getByText('Fishies')).toBeInTheDocument()
    expect(screen.getByText('Hamlet')).toBeInTheDocument()
    expect(screen.queryByText('Short films')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zoom out to United Kingdom' })).toBeInTheDocument()
    expect(globe.props.ty).toBe(0.32)
    expect(globe.props.spin).toBe(false)
    // The rest stay on the map, dimmed.
    expect(globe.props.shown.filter((s) => s.lit).map((s) => s.i)).toEqual([0, 1])
    expect(globe.props.shown).toHaveLength(6)
    expect(screen.getByRole('textbox', { name: /search a place/i })).toHaveValue('')
  })

  it('runs a question: a topic across the world', async () => {
    const { user } = setup()
    await user.type(search(user), 'show music{Enter}')
    expect(screen.getByRole('heading', { level: 2, name: 'Music events' })).toBeInTheDocument()
    expect(globe.flyTo).toHaveBeenCalledWith(-8, 30, 1, 0.32)
    expect(globe.props.shown.filter((s) => s.lit).map((s) => s.i)).toEqual([0, 3])
  })

  it('says so when it does not understand', async () => {
    const { user } = setup()
    await user.type(search(user), 'qwertyuiop')
    await user.click(screen.getByRole('option', { name: /Ask/ }))
    expect(screen.getByRole('heading', { level: 2, name: 'Not sure about that' })).toBeInTheDocument()
  })

  it('zooms with plain commands', async () => {
    const { user } = setup()
    globe.view.mockReturnValue({ lon: 10, lat: 20, zoom: 5 })
    await user.type(search(user), 'zoom in{Enter}')
    expect(globe.flyTo).toHaveBeenLastCalledWith(10, 20, 30, 0.4)
    await user.type(search(user), 'zoom out{Enter}')
    expect(globe.flyTo).toHaveBeenLastCalledWith(10, 20, 1, 0.4)
  })

  it('goes back to the world with the world button and with "reset"', async () => {
    const { user } = setup()
    await user.type(search(user), 'leeds{Enter}')
    expect(screen.getByRole('heading', { level: 2, name: 'Leeds' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Zoom out to the whole world' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Find your next event' })).toBeInTheDocument()
    expect(globe.flyTo).toHaveBeenLastCalledWith(-8, 30, 1, 0.4)
    await user.type(search(user), 'london{Enter}')
    await user.type(search(user), 'reset{Enter}')
    expect(screen.getByRole('heading', { level: 2, name: 'Find your next event' })).toBeInTheDocument()
  })
})

describe('the place the view is about', () => {
  it('follows the globe once it settles zoomed in, and offers a way up', async () => {
    const { user } = setup()
    await act(async () => globe.props.onSettle({ lon: 10, lat: 50, zoom: 2.5 }))
    expect(screen.getByRole('heading', { level: 2, name: 'Europe' })).toBeInTheDocument()
    await expand(user)
    expect(screen.getByText('Fishies')).toBeInTheDocument()
    await act(async () => globe.props.onSettle({ lon: -1.55, lat: 53.8, zoom: 400 }))
    expect(screen.getByRole('heading', { level: 2, name: 'Around Leeds' })).toBeInTheDocument()
    expect(screen.getByText('2 events in view')).toBeInTheDocument()
    // The way up flies out and returns to following the globe.
    await user.click(screen.getByRole('button', { name: /^Zoom out to (?!the whole world)/ }))
    expect(globe.flyTo).toHaveBeenCalled()
  })

  it('is named after the town in view, and is the town itself once it fills the screen', async () => {
    const world = withTowns(makeWorld(), [['Southampton', 50.904, -1.404, 270, 'GB'], ['Totton', 50.919, -1.49, 34, 'GB']])
    render(<GlobeApp world={world} config={config} loadDates={noDates} />)
    expect(globe.props.towns).toBe(world.towns)
    await act(async () => globe.props.onSettle({ lon: -1.45, lat: 50.92, zoom: 400 }))
    expect(screen.getByRole('heading', { level: 2, name: 'Around Southampton' })).toBeInTheDocument()
    await act(async () => globe.props.onSettle({ lon: -1.404, lat: 50.904, zoom: 3000 }))
    expect(screen.getByRole('heading', { level: 2, name: 'Southampton' })).toBeInTheDocument()
  })

  it('goes back to the world view when zoomed right out', async () => {
    setup()
    await act(async () => globe.props.onSettle({ lon: 10, lat: 50, zoom: 2.5 }))
    await act(async () => globe.props.onSettle({ lon: 10, lat: 50, zoom: 1 }))
    expect(screen.getByRole('heading', { level: 2, name: 'Find your next event' })).toBeInTheDocument()
  })
})

describe('tapping the globe', () => {
  it('opens the city that was tapped, and collapses the sheet for bare globe', async () => {
    setup()
    await act(async () => globe.props.onTap({ lat: 53.8, lon: -1.55 }, 6))
    expect(screen.getByRole('heading', { level: 2, name: 'Leeds' })).toBeInTheDocument()
    expect(globe.flyTo).toHaveBeenCalledWith(-1.55, 53.79, 15, 0.32)
    await act(async () => globe.props.onTap({ lat: 0, lon: -30 }, 6))
    expect(globe.props.ty).toBe(0.4)
  })
})

describe('the events at one spot', () => {
  const tapSpot = (world: ReturnType<typeof makeWorld>, i = 0) => act(async () => globe.props.onSpot(spotKey(world.events[i])))

  it('open in the sheet when their count marker is tapped, and the globe flies there', async () => {
    const { world } = setup()
    await tapSpot(world)
    expect(screen.getByRole('heading', { level: 2, name: 'Leeds' })).toBeInTheDocument()
    expect(screen.getByText('2 events here')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Fishies/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Hamlet/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Carols/ })).not.toBeInTheDocument()
    expect(globe.flyTo).toHaveBeenCalledWith(-1.54678, 53.8023, 90, 0.32)
    expect(globe.props.ty).toBe(0.32)
    // The rest of the map dims behind it.
    expect(globe.props.shown.filter((s) => s.lit).map((s) => s.i)).toEqual([0, 1])
    expect(globe.props.shown).toHaveLength(6)
    expect(globe.props.selected).toBeNull()
  })

  it('do not zoom the globe back out when it is already closer', async () => {
    const { world } = setup()
    globe.view.mockReturnValue({ lon: -1.5, lat: 53.8, zoom: 400 })
    await tapSpot(world)
    expect(globe.flyTo).toHaveBeenCalledWith(-1.54678, 53.8023, 400, 0.32)
  })

  it('list the event that is opened from them again when you go back', async () => {
    const { user, world } = setup()
    await tapSpot(world)
    await user.click(screen.getByRole('button', { name: /Hamlet/ }))
    expect(globe.props.selected).toBe(1)
    expect(screen.getByRole('heading', { level: 2, name: 'Hamlet' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Leeds' }))
    expect(globe.props.selected).toBeNull()
    expect(screen.getByText('2 events here')).toBeInTheDocument()
  })

  it('keep the topic filter, so the list matches the count on the marker', async () => {
    const { user, world } = setup()
    await user.click(within(screen.getByRole('group', { name: 'Busiest countries' })).getByRole('button', { name: /United Kingdom/ }))
    await user.click(within(screen.getByRole('group', { name: 'Topics' })).getByRole('button', { name: 'Arts & culture 4' }))
    await user.click(within(screen.getByRole('group', { name: 'Kinds of event' })).getByRole('button', { name: 'Music 2' }))
    // With the filter on, the map only has the music events, and the spot at Leeds has one of them.
    expect(globe.props.shown.map((s) => s.i)).toEqual([0, 3])
    await tapSpot(world)
    expect(screen.getByRole('heading', { level: 2, name: 'Leeds' })).toBeInTheDocument()
    expect(screen.getByText('1 event here')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Fishies/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Hamlet/ })).not.toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Kinds of event' })).getByRole('button', { name: 'Music 1' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('stop dimming the rest of the map when the panel is closed', async () => {
    const { user, world } = setup()
    await tapSpot(world)
    await user.click(screen.getByRole('button', { name: 'Close panel' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Find your next event' })).toBeInTheDocument()
    expect(globe.props.shown.every((s) => s.lit)).toBe(true)
  })

  it('are ignored when the spot is not known', async () => {
    setup()
    await act(async () => globe.props.onSpot('0.0000:0.0000'))
    expect(globe.flyTo).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 2, name: 'Find your next event' })).toBeInTheDocument()
  })
})

describe('an event', () => {
  it('opens from the list: flies to it, selects it on the globe, and shows its panel', async () => {
    const { user } = setup()
    await user.type(search(user), 'leeds{Enter}')
    await user.click(screen.getByRole('button', { name: /Hamlet/ }))
    expect(globe.props.selected).toBe(1)
    // The globe leaves a lone selected event to its own layer, but keeps it in the count where it shares a spot.
    expect(globe.props.shown.some((s) => s.i === 1)).toBe(true)
    expect(globe.flyTo).toHaveBeenCalledWith(expect.any(Number), expect.any(Number), 90, 0.26)
    expect(screen.getByRole('heading', { level: 2, name: 'Hamlet' })).toBeInTheDocument()
    expect(screen.getByText('Sat 5 December 2026 · 19:30')).toBeInTheDocument()
    expect(screen.getByText('At Playhouse, Leeds.')).toBeInTheDocument()
    expect(screen.getByText(/Source: Data Thistle/)).toBeInTheDocument()
    // The sheet shows the place the event is in, to go back to.
    expect(screen.getByRole('button', { name: /Leeds/ })).toBeInTheDocument()
  })

  it('opens from a tap on its marker', async () => {
    setup()
    await act(async () => globe.props.onEvent(3))
    expect(screen.getByRole('heading', { level: 2, name: 'Carols' })).toBeInTheDocument()
    expect(globe.props.selected).toBe(3)
  })

  it('goes back to the list, and closes', async () => {
    const { user } = setup()
    await user.type(search(user), 'leeds{Enter}')
    await user.click(screen.getByRole('button', { name: /Hamlet/ }))
    await user.click(screen.getByRole('button', { name: 'Leeds' }))
    expect(globe.props.selected).toBeNull()
    expect(screen.getByRole('heading', { level: 2, name: 'Leeds' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Hamlet/ }))
    await user.click(screen.getByRole('button', { name: 'Close panel' }))
    expect(screen.getByRole('heading', { level: 2, name: 'Find your next event' })).toBeInTheDocument()
  })

  it('adds to the calendar with the event as a file, and says so', async () => {
    const { user } = setup()
    await act(async () => globe.props.onEvent(0))
    await user.click(screen.getByRole('button', { name: 'Add to calendar' }))
    expect(browser.downloadFile).toHaveBeenCalledWith('event.ics', expect.stringContaining('SUMMARY:Fishies'))
    expect(screen.getByRole('status')).toHaveTextContent('Calendar file downloaded')
  })

  it('says when the file could not be made', async () => {
    const { user } = setup()
    browser.downloadFile.mockReturnValueOnce(false)
    await act(async () => globe.props.onEvent(0))
    await user.click(screen.getByRole('button', { name: 'Add to calendar' }))
    expect(screen.getByRole('status')).toHaveTextContent('Couldn’t create the calendar file')
  })

  it('shares, and says when it was copied instead', async () => {
    const { user, world } = setup()
    await act(async () => globe.props.onEvent(4))
    await user.click(screen.getByRole('button', { name: 'Share' }))
    expect(browser.shareOrCopy).toHaveBeenCalledWith({
      title: 'Cheese fair',
      text: 'Cheese fair · Paris, France · Wed 3 February',
      url: 'http://localhost:3000/?event=' + world.events[4].id,
    })
    expect(await screen.findByText('Copied to clipboard')).toBeInTheDocument()
  })

  it('links to the venue on Google Maps from the event, and not from each date row', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      setup(async () => DATES)
      await act(async () => globe.props.onEvent(0))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(800)
      })
      const link = screen.getByRole('link', { name: 'Open in maps' })
      expect(link).toHaveAttribute('href', 'https://www.google.com/maps/search/?api=1&query=O2%20Academy%20Leeds%2C%20Leeds%2C%20United%20Kingdom')
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
      expect(screen.getAllByRole('link', { name: /maps/i })).toHaveLength(1)
    } finally {
      vi.useRealTimers()
    }
  })

  describe('with a list of dates', () => {
    afterEach(() => vi.useRealTimers())

    it('loads them after the globe is up, and lists them with calendar and share for each', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      const load = vi.fn(async () => DATES)
      const { user, world } = setup(load)
      expect(load).not.toHaveBeenCalled()
      await act(async () => globe.props.onEvent(0))
      expect(screen.getByText('Loading dates…')).toBeInTheDocument()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(800)
      })
      expect(load).toHaveBeenCalledTimes(1)
      expect(screen.getByRole('heading', { level: 3, name: '2 dates' })).toBeInTheDocument()
      expect(screen.getByText('Wed 2 Dec 2026 · 23:30')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: 'Open' })).toHaveAttribute('href', 'https://example.com/d1')
      await user.click(screen.getByRole('button', { name: /^Add to calendar: Fishies, Wed 9 Dec 2026/ }))
      expect(browser.downloadFile).toHaveBeenCalledWith('event-2026-12-09.ics', expect.stringContaining('DTSTART:20261209T213000'))
      await user.click(screen.getByRole('button', { name: /^Share: Fishies, Wed 2 Dec 2026/ }))
      // The link goes back to the event here, not to the booking page the row's Open button leads to.
      expect(browser.shareOrCopy).toHaveBeenCalledWith({
        title: 'Fishies',
        text: 'Fishies · O2 Academy Leeds · Wed 2 Dec 2026 · 23:30',
        url: 'http://localhost:3000/?event=' + world.events[0].id,
      })
    })

    it('says when they could not load', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      setup(async () => {
        throw new Error('offline')
      })
      await act(async () => globe.props.onEvent(0))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(800)
      })
      expect(screen.getByText('Dates unavailable right now')).toBeInTheDocument()
    })

    it('lists a cinema by film', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true })
      setup(async () => DATES)
      await act(async () => globe.props.onEvent(2))
      await act(async () => {
        await vi.advanceTimersByTimeAsync(800)
      })
      expect(screen.getByRole('heading', { level: 3, name: 'Screenings · 2 listings' })).toBeInTheDocument()
      expect(screen.getAllByText('Moonlight')).toHaveLength(2)
    })
  })
})

describe('topics', () => {
  async function inUk() {
    const ctx = setup()
    await ctx.user.click(within(screen.getByRole('group', { name: 'Busiest countries' })).getByRole('button', { name: /United Kingdom/ }))
    return ctx
  }

  it('filters to a family, then a kind of event, and shows only those on the map', async () => {
    const { user } = await inUk()
    const topics = screen.getByRole('group', { name: 'Topics' })
    expect(within(topics).getByRole('button', { name: 'All 4' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(topics).getByRole('button', { name: 'Arts & culture 4' }))
    expect(within(topics).getByRole('button', { name: 'Arts & culture 4' })).toHaveAttribute('aria-pressed', 'true')
    const kinds = screen.getByRole('group', { name: 'Kinds of event' })
    await user.click(within(kinds).getByRole('button', { name: 'Music 2' }))
    expect(screen.queryByText('Hamlet')).not.toBeInTheDocument()
    expect(screen.getByText('Carols')).toBeInTheDocument()
    expect(globe.props.shown.map((s) => s.i)).toEqual([0, 3])
    // Pressing it again clears the kind; All clears the family.
    await user.click(within(kinds).getByRole('button', { name: 'Music 2' }))
    expect(screen.getByText('Hamlet')).toBeInTheDocument()
    await user.click(within(topics).getByRole('button', { name: 'All 4' }))
    expect(screen.queryByRole('group', { name: 'Kinds of event' })).not.toBeInTheDocument()
  })
})

describe('dates', () => {
  it('starts on the whole year, and a month narrows the list and the map', async () => {
    const { user } = setup()
    const pill = screen.getByRole('button', { name: /^Dates: Next 12 months/ })
    expect(pill).toHaveTextContent('Dec ’26 – Nov ’27')
    await user.click(pill)
    expect(pill).toHaveAttribute('aria-expanded', 'true')
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(screen.getByRole('button', { name: /^Dates: December 2026/ })).toHaveTextContent('Dec')
    expect(screen.queryByText('Short films')).not.toBeInTheDocument()
    expect(globe.props.shown.map((s) => s.i)).toEqual([0, 1, 3])
    expect(within(screen.getByRole('group', { name: 'Busiest countries' })).getByRole('button', { name: /United Kingdom/ })).toHaveTextContent('3')
  })

  it('moves by month with the keys, and back to the year', async () => {
    const { user } = setup()
    await expand(user)
    await user.click(screen.getByRole('button', { name: /^Dates:/ }))
    await user.click(screen.getByRole('button', { name: 'Month' }))
    const slider = screen.getByRole('slider', { name: 'Month' })
    slider.focus()
    await user.keyboard('{ArrowDown}')
    expect(slider).toHaveAttribute('aria-valuenow', '1')
    expect(slider).toHaveAttribute('aria-valuetext', 'January 2027')
    expect(screen.getByText('Short films')).toBeInTheDocument()
    expect(globe.props.shown.map((s) => s.i)).toEqual([2])
    await user.keyboard('{End}')
    expect(slider).toHaveAttribute('aria-valuetext', 'November 2027')
    await user.click(screen.getByRole('button', { name: 'Year' }))
    expect(globe.props.shown).toHaveLength(6)
    // Back to Month remembers where it was.
    await user.click(screen.getByRole('button', { name: 'Month' }))
    expect(slider).toHaveAttribute('aria-valuetext', 'November 2027')
  })

  it('closes when idle, and when anything else is pressed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
      render(<GlobeApp world={makeWorld()} config={config} loadDates={noDates} />)
      const pill = screen.getByRole('button', { name: /^Dates:/ })
      await user.click(pill)
      expect(pill).toHaveAttribute('aria-expanded', 'true')
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4100)
      })
      expect(pill).toHaveAttribute('aria-expanded', 'false')
      await user.click(pill)
      await user.click(screen.getByRole('textbox', { name: /search a place/i }))
      expect(pill).toHaveAttribute('aria-expanded', 'false')
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('my location', () => {
  it('flies to the person and marks them on the map', async () => {
    const { user } = setup()
    browser.locate.mockResolvedValue({ lat: 53.4, lon: -2.2 })
    await user.click(screen.getByRole('button', { name: 'Zoom to my location' }))
    expect(globe.flyTo).toHaveBeenCalledWith(-2.2, 53.4, 90, 0.4)
    expect(globe.props.me).toEqual({ lat: 53.4, lon: -2.2 })
    // A second press goes straight back.
    globe.flyTo.mockClear()
    await user.click(screen.getByRole('button', { name: 'Zoom to my location' }))
    expect(browser.locate).toHaveBeenCalledTimes(1)
    expect(globe.flyTo).toHaveBeenCalledWith(-2.2, 53.4, 90, 0.4)
  })

  it('says why when it cannot', async () => {
    const { user } = setup()
    browser.locate.mockResolvedValueOnce('denied')
    await user.click(screen.getByRole('button', { name: 'Zoom to my location' }))
    expect(await screen.findByText(/Allow location access/)).toBeInTheDocument()
    browser.locate.mockResolvedValueOnce('unavailable')
    await user.click(screen.getByRole('button', { name: 'Zoom to my location' }))
    expect(await screen.findByText('Location isn’t available on this device.')).toBeInTheDocument()
    expect(globe.props.me).toBeNull()
  })
})

describe('about', () => {
  it('opens and closes, and credits the imagery, the listings and the version', async () => {
    const { user } = setup()
    await user.click(screen.getByRole('button', { name: 'About tellus' }))
    const dialog = screen.getByRole('dialog', { name: 'About tellus' })
    expect(within(dialog).getByRole('link', { name: 'Mapbox' })).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'Data Thistle' })).toBeInTheDocument()
    expect(within(dialog).getByText(/Version abc1234/)).toBeInTheDocument()
    expect(within(dialog).getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/owner/repo')
    expect(globe.props.spin).toBe(false)
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('the sheet', () => {
  it('expands and collapses from its grip, by key or tap', async () => {
    const { user } = setup()
    const grip = screen.getByRole('button', { name: 'Drag to resize, tap to expand' })
    grip.focus()
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: 'Drag to resize, tap to collapse' })).toBeInTheDocument()
    expect(globe.props.ty).toBe(0.32)
    await user.keyboard('{Enter}')
    expect(screen.getByRole('button', { name: 'Drag to resize, tap to expand' })).toBeInTheDocument()
  })
})

describe('the sheet with an event open', () => {
  // jsdom has no layout, so say how tall the top of the event (down to its buttons) and the search bar are, and the screen.
  const watchers = new Set<() => void>()
  let screenH: number
  let leadH: number
  beforeEach(() => {
    screenH = 844
    leadH = 339
    vi.stubGlobal(
      'ResizeObserver',
      class {
        notify: () => void
        constructor(notify: () => void) {
          this.notify = notify
        }
        observe() {
          watchers.add(this.notify)
          this.notify()
        }
        disconnect() {
          watchers.delete(this.notify)
        }
      },
    )
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 390)
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => screenH)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('tl-lead') ? leadH : this.classList.contains('tl-search') ? 72 : 0
    })
    // The sheet is as tall as it was told to be.
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return {
        height: this.classList.contains('tl-sheet') ? parseFloat((this as HTMLElement).style.height) || 0 : 0,
        bottom: this.classList.contains('tl-root') ? screenH : 0,
      } as DOMRect
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    watchers.clear()
  })

  const sheetHeight = () => document.querySelector<HTMLElement>('.tl-sheet')!.style.height
  const openHamlet = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.type(search(user), 'leeds{Enter}')
    expect(sheetHeight()).toBe('clamp(240px, 33.3vh, 400px)')
    await user.click(screen.getByRole('button', { name: /Hamlet/ }))
  }

  it('grows to show the event down to its buttons, above the search bar', async () => {
    const { user } = setup()
    await openHamlet(user)
    // The grip (28), the event down to its buttons (339), a little room (8) and the search bar (72).
    expect(sheetHeight()).toBe('447px')
  })

  it('moves the globe up with it, and back when the list returns', async () => {
    const { user } = setup()
    await openHamlet(user)
    expect(globe.props.ty).toBe(0.26)
    await user.click(screen.getByRole('button', { name: /^Back$|Leeds/ }))
    expect(globe.props.ty).toBe(0.32)
    expect(sheetHeight()).toBe('clamp(240px, 33.3vh, 400px)')
  })

  it('follows the text as it wraps, for instance on a narrower screen', async () => {
    const { user } = setup()
    await openHamlet(user)
    leadH = 292
    act(() => watchers.forEach((notify) => notify()))
    expect(sheetHeight()).toBe('400px')
  })

  it('stops short of the whole screen, so the event stays in view above it', async () => {
    screenH = 600
    const { user } = setup()
    await openHamlet(user)
    expect(sheetHeight()).toBe('390px')
  })

  it('stays within what the on-screen keyboard leaves', async () => {
    const viewport = Object.assign(new EventTarget(), { height: screenH, offsetTop: 0 })
    vi.stubGlobal('visualViewport', viewport)
    const { user } = setup()
    await openHamlet(user)
    viewport.height = screenH - 260
    act(() => viewport.dispatchEvent(new Event('resize')))
    // 65% of the 844 - 260 px that are left.
    expect(sheetHeight()).toBe('380px')
  })

  it('is never shorter than the list was', async () => {
    leadH = 100
    const { user } = setup()
    await openHamlet(user)
    expect(sheetHeight()).toBe('281px')
  })

  it('leaves a height the person dragged it to alone', async () => {
    const { user } = setup()
    await openHamlet(user)
    act(() => {
      const grip = screen.getByRole('button', { name: /Drag to resize/ })
      grip.focus()
    })
    await user.keyboard('{ArrowUp}')
    expect(sheetHeight()).toBe('495px')
  })
})

describe('a shared link', () => {
  const open = (query: string) => window.history.pushState(null, '', '/' + query)

  it('opens the event it names and flies to it, then tidies the address', async () => {
    const cheese = makeWorld().events[4]
    open('?event=' + cheese.id + '&utm=x#top')
    setup()
    expect(globe.props.selected).toBe(4)
    expect(screen.getByRole('heading', { level: 2, name: 'Cheese fair' })).toBeInTheDocument()
    expect(globe.flyTo).toHaveBeenCalledWith(cheese.lon, cheese.lat, 90, 0.26)
    expect(window.location.search + window.location.hash).toBe('?utm=x#top')
  })

  it('opens one of several events that share a spot', async () => {
    const hamlet = makeWorld().events[1]
    open('?event=' + hamlet.id)
    setup()
    expect(globe.props.selected).toBe(1)
    expect(screen.getByRole('heading', { level: 2, name: 'Hamlet' })).toBeInTheDocument()
  })

  it('says so, and shows the world, when the event is no longer in the data', async () => {
    open('?event=gone')
    setup()
    expect(screen.getByRole('status')).toHaveTextContent('That event isn’t on Tellus any more')
    expect(globe.props.selected).toBeNull()
    expect(globe.flyTo).not.toHaveBeenCalled()
    expect(window.location.search).toBe('')
  })

  it('leaves a plain address alone', () => {
    setup()
    expect(globe.props.selected).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    expect(globe.flyTo).not.toHaveBeenCalled()
  })
})

describe('when the map cannot load', () => {
  it('says so, and the events can still be browsed', async () => {
    const { user } = setup()
    await act(async () => globe.props.onError('Invalid token'))
    expect(screen.getByRole('heading', { level: 1, name: 'The map couldn’t load' })).toBeInTheDocument()
    expect(screen.getByText('Invalid token')).toBeInTheDocument()
    await expand(user)
    expect(screen.getByText('Fishies')).toBeInTheDocument()
  })
})

describe('the side controls and date pill', () => {
  // jsdom has no layout, so give the screen and the sheet sizes, and let a test change the sheet's height.
  const watchers = new Set<() => void>()
  let screenSize: { W: number; H: number }
  let sheetH: number
  beforeEach(() => {
    screenSize = { W: 390, H: 844 }
    sheetH = 194
    vi.stubGlobal(
      'ResizeObserver',
      class {
        notify: () => void
        constructor(notify: () => void) {
          this.notify = notify
        }
        observe() {
          watchers.add(this.notify)
          this.notify()
        }
        disconnect() {
          watchers.delete(this.notify)
        }
      },
    )
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => screenSize.W)
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(() => screenSize.H)
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      return { height: this.classList.contains('tl-dock') ? sheetH : 0, bottom: this.classList.contains('tl-root') ? screenSize.H : 0 } as DOMRect
    })
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    watchers.clear()
  })

  const bottoms = () => ({
    side: screen.getByRole('button', { name: 'Zoom out to the whole world' }).parentElement!.style.bottom,
    pill: screen.getByRole('button', { name: /^Dates:/ }).style.bottom,
  })
  const resizeSheet = (h: number) => {
    sheetH = h
    act(() => watchers.forEach((notify) => notify()))
  }

  it('ride just above the sheet on a phone, and move up with it', () => {
    screenSize = { W: 390, H: 844 }
    sheetH = 194
    setup()
    expect(bottoms()).toEqual({ side: '204px', pill: '204px' })
    resizeSheet(300)
    expect(bottoms()).toEqual({ side: '310px', pill: '310px' })
  })

  it('stay where they are on a wide screen while the sheet grows', () => {
    screenSize = { W: 1440, H: 900 }
    sheetH = 194
    setup()
    expect(bottoms()).toEqual({ side: '204px', pill: '204px' })
    resizeSheet(600)
    expect(bottoms()).toEqual({ side: '204px', pill: '204px' })
    expect(screen.getByRole('button', { name: 'Zoom out to the whole world' }).parentElement).toHaveStyle({ opacity: '1' })
  })

  it.each([
    [879, '310px'],
    [880, '204px'],
  ])('switch at 880 px, the width where the sheet leaves room beside it (%i px)', (W, side) => {
    screenSize = { W, H: 900 }
    sheetH = 300
    setup()
    expect(bottoms().side).toBe(side)
  })

  it('stay above the on-screen keyboard on a wide screen', () => {
    screenSize = { W: 1024, H: 700 }
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { height: 400, offsetTop: 0 }))
    setup()
    act(() => window.visualViewport!.dispatchEvent(new Event('resize')))
    expect(bottoms().side).toBe('504px')
  })

  it('measure the on-screen keyboard from the page, not from a taller window', () => {
    // A phone's window can be taller than the page (dvh, system bars). The keyboard covers 300 px of the page.
    screenSize = { W: 1024, H: 700 }
    vi.stubGlobal('visualViewport', Object.assign(new EventTarget(), { height: 400, offsetTop: 0 }))
    vi.stubGlobal('innerHeight', 760)
    setup()
    act(() => window.visualViewport!.dispatchEvent(new Event('resize')))
    expect(bottoms().side).toBe('504px')
  })

  it('leave the toast riding the sheet on a wide screen', async () => {
    screenSize = { W: 1440, H: 900 }
    sheetH = 300
    const { user } = setup()
    browser.locate.mockResolvedValueOnce('unavailable')
    await user.click(screen.getByRole('button', { name: 'Zoom to my location' }))
    expect(await screen.findByRole('status')).toBeInTheDocument()
    expect(screen.getByRole('status').parentElement!.style.bottom).toBe('398px')
    expect(bottoms().side).toBe('204px')
  })
})
