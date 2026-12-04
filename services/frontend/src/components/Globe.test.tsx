import { act, render } from '@testing-library/react'
import { createRef } from 'react'
import Globe, { MAP_STYLE, type GlobeHandle, type GlobeProps } from './Globe'
import { world as makeWorld } from '../lib/fixtures'
import { mapboxToZoom, zoomToMapbox } from '../lib/geo'

// A stand-in for Mapbox GL, which needs WebGL: it records what the component asks of it, and lets a test fire map events.
const fake = vi.hoisted(() => {
  type Handler = (e?: unknown) => void
  class Source {
    setData = vi.fn()
    spec: Record<string, unknown>
    constructor(spec: Record<string, unknown>) {
      this.spec = spec
    }
    getClusterExpansionZoom = vi.fn((_id: number, cb: (err: Error | null, zoom?: number) => void) => cb(null, 7))
  }
  class FakeMap {
    static last: FakeMap
    handlers = new Map<string, Handler[]>()
    sources = new Map<string, Source>()
    layers: Array<Record<string, unknown>> = []
    center = { lng: -8, lat: 30 }
    zoom: number
    moving = false
    removed = false
    hits: unknown[] = []
    canvas = { style: { cursor: '' } }
    container: HTMLElement
    touchZoomRotate = { disableRotation: vi.fn() }
    addControl = vi.fn()
    addImage = vi.fn()
    setFog = vi.fn()
    /** The flight under way. Like Mapbox, easing to somewhere stops it. */
    flight: Record<string, unknown> | null = null
    easeTo = vi.fn((_options?: unknown) => {
      this.flight = null
    })
    flyTo = vi.fn((o: Record<string, unknown>) => {
      this.flight = o
    })
    setCenter = vi.fn((c: [number, number]) => {
      this.center = { lng: c[0], lat: c[1] }
    })
    opts: Record<string, unknown>
    constructor(opts: Record<string, unknown>) {
      this.opts = opts
      FakeMap.last = this
      this.zoom = opts.zoom as number
      this.container = opts.container as HTMLElement
    }
    on(ev: string, fn: Handler) {
      this.handlers.set(ev, [...(this.handlers.get(ev) ?? []), fn])
    }
    emit(ev: string, payload?: unknown) {
      this.handlers.get(ev)?.forEach((fn) => fn(payload))
    }
    addSource(id: string, spec: Record<string, unknown>) {
      this.sources.set(id, new Source(spec))
    }
    getSource(id: string) {
      return this.sources.get(id)
    }
    addLayer(spec: Record<string, unknown>) {
      this.layers.push(spec)
    }
    getLayer(id: string) {
      return this.layers.find((l) => l.id === id)
    }
    getCenter() {
      return this.center
    }
    getZoom() {
      return this.zoom
    }
    getMinZoom() {
      return this.opts.minZoom as number
    }
    getMaxZoom() {
      return this.opts.maxZoom as number
    }
    getContainer() {
      return this.container
    }
    getCanvas() {
      return this.canvas
    }
    isMoving() {
      return this.moving
    }
    queryRenderedFeatures() {
      return this.hits
    }
    remove() {
      this.removed = true
    }
  }
  return { FakeMap, accessToken: '' }
})

vi.mock('mapbox-gl', () => ({
  default: {
    Map: fake.FakeMap,
    AttributionControl: class {},
    get accessToken() {
      return fake.accessToken
    },
    set accessToken(v: string) {
      fake.accessToken = v
    },
  },
}))
vi.mock('mapbox-gl/dist/mapbox-gl.css', () => ({}))
// There is no canvas to paint on here: stand in a picture so the images get registered.
vi.mock('../lib/icons', () => ({
  badgeImage: () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }),
  dotImage: () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }),
}))

const w = makeWorld()

function props(over: Partial<GlobeProps> = {}): GlobeProps {
  return {
    token: 'pk.test', events: w.events, cities: w.cities, towns: w.towns, shown: w.events.map((_, i) => ({ i, lit: true })), selected: null, me: null,
    ty: 0.4, spin: false, onSettle: vi.fn(), onEvent: vi.fn(), onSpot: vi.fn(), onTap: vi.fn(), onError: vi.fn(), ...over,
  }
}

/** Mount, wait for the map to be made, and let it load its style. */
async function mount(over: Partial<GlobeProps> = {}) {
  const ref = createRef<GlobeHandle>()
  const p = props(over)
  const utils = render(<Globe ref={ref} {...p} />)
  await vi.waitFor(() => expect(fake.FakeMap.last).toBeDefined())
  const map = fake.FakeMap.last
  await act(async () => map.emit('style.load'))
  return { map, p, ref, ...utils }
}

const SIDE = 390 // jsdom has no layout, so the component assumes a phone

beforeEach(() => {
  fake.FakeMap.last = undefined as never
  fake.accessToken = ''
})

describe('creating the map', () => {
  it('uses the token and the satellite style, as a globe that keeps north up', async () => {
    const { map } = await mount()
    expect(fake.accessToken).toBe('pk.test')
    expect(map.opts).toMatchObject({ style: MAP_STYLE, projection: 'globe', center: [-8, 30], dragRotate: false, pitchWithRotate: false, touchPitch: false, attributionControl: false })
    expect(map.opts.zoom).toBeCloseTo(zoomToMapbox(1, SIDE), 9)
    expect(map.touchZoomRotate.disableRotation).toHaveBeenCalled()
    expect(map.addControl).toHaveBeenCalled()
  })

  it('puts Mapbox’s logo and attribution at the bottom, where the app lays them out beside the side controls', async () => {
    const { map } = await mount()
    expect(map.opts).toMatchObject({ logoPosition: 'bottom-left' })
    expect(map.addControl).toHaveBeenCalledWith(expect.anything(), 'bottom-left')
  })

  it('adds the event, city and location layers once the style is there, and an atmosphere', async () => {
    const { map } = await mount()
    expect([...map.sources.keys()].sort()).toEqual(['cities', 'events', 'me', 'selected', 'towns'])
    // A cluster counts events, not the markers in it.
    expect(map.sources.get('events')?.spec).toMatchObject({ type: 'geojson', cluster: true, clusterProperties: { lit: ['max', ['get', 'lit']], n: ['+', ['get', 'n']] } })
    const ids = map.layers.map((l) => l.id)
    expect(ids).toEqual(expect.arrayContaining(['event-pins', 'event-clusters', 'event-counts', 'selected-pin', 'cities-0', 'cities-3', 'me-dot']))
    expect(map.setFog).toHaveBeenCalledWith(expect.objectContaining({ 'star-intensity': expect.any(Number) }))
    // Cities appear in tiers as you zoom in.
    const tiers = map.layers.filter((l) => String(l.id).startsWith('cities-')).map((l) => l.minzoom as number)
    expect(tiers).toEqual([...tiers].sort((a, b) => a - b))
    expect(tiers[0]).toBeCloseTo(zoomToMapbox(2.5, SIDE), 9)
  })

  it('labels towns in tiers beneath the cities, the biggest placed first', async () => {
    const { map } = await mount()
    const ids = map.layers.map((l) => l.id as string)
    const towns = map.layers.filter((l) => String(l.id).startsWith('towns-'))
    expect(towns.map((l) => l.id)).toEqual(['towns-3', 'towns-2', 'towns-1', 'towns-0'])
    // Mapbox places labels from the top layer down: the smallest towns lowest, then the cities.
    expect(Math.max(...towns.map((l) => ids.indexOf(l.id as string)))).toBeLessThan(ids.indexOf('cities-0'))
    const zooms = towns.map((l) => l.minzoom as number)
    expect(zooms).toEqual([...zooms].sort((a, b) => b - a))
    expect(zooms.at(-1)).toBeCloseTo(zoomToMapbox(30, SIDE), 9)
    expect(towns.every((l) => l.source === 'towns')).toBe(true)
    // Each town belongs to exactly one tier.
    expect(towns.find((l) => l.id === 'towns-0')!.filter).toEqual(['>=', ['get', 'pop'], 150])
    expect(towns.find((l) => l.id === 'towns-1')!.filter).toEqual(['all', ['>=', ['get', 'pop'], 40], ['<', ['get', 'pop'], 150]])
    expect(towns.find((l) => l.id === 'towns-3')!.filter).toEqual(['all', ['>=', ['get', 'pop'], 0], ['<', ['get', 'pop'], 12]])
  })

  it('draws the events at one spot as a count marker like a cluster, and single events as pins', async () => {
    const { map } = await mount()
    const layer = (id: string) => map.layers.find((l) => l.id === id)!
    expect(layer('event-pins').filter).toEqual(['has', 'i'])
    for (const id of ['event-halo', 'event-clusters', 'event-counts']) {
      expect(layer(id).filter).toEqual(['any', ['has', 'point_count'], ['has', 'spot']])
    }
    // The count is the events a marker stands for, which a cluster adds up.
    expect(JSON.stringify((layer('event-counts').layout as { 'text-field': unknown })['text-field'])).toContain('["get","n"]')
  })

  it('fades the atmosphere out over the zoom range the map allows', async () => {
    const { map } = await mount()
    const fog = map.setFog.mock.calls[0][0] as Record<string, unknown[]>
    const zooms = (e: unknown[]) => e.slice(3).filter((_, i) => i % 2 === 0) as number[]
    const min = map.opts.minZoom as number
    const max = map.opts.maxZoom as number
    for (const property of ['color', 'high-color', 'horizon-blend']) {
      const z = zooms(fog[property])
      expect(fog[property].slice(0, 3)).toEqual(['interpolate', ['linear'], ['zoom']])
      expect(z[0]).toBeCloseTo(min, 3)
      expect(z[z.length - 1]).toBeCloseTo(min + 0.6 * (max - min), 3)
    }
  })

  it('registers a picture for each topic, in two sizes, and the city dot', async () => {
    const { map } = await mount()
    const names = map.addImage.mock.calls.map((c) => c[0] as string)
    expect(names).toContain('pin-music')
    expect(names).toContain('sel-music')
    expect(names).toContain('city-dot')
    expect(names).toHaveLength(2 * 19 + 1)
    expect(map.addImage.mock.calls[0][2]).toEqual({ pixelRatio: 2 })
  })

  it('lifts the globe above the sheet', async () => {
    const { map } = await mount()
    expect(map.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ padding: expect.objectContaining({ bottom: expect.any(Number) }) }))
  })

  it('reports an error from before the style loaded, once', async () => {
    const ref = createRef<GlobeHandle>()
    const p = props()
    render(<Globe ref={ref} {...p} />)
    await vi.waitFor(() => expect(fake.FakeMap.last).toBeDefined())
    act(() => fake.FakeMap.last.emit('error', { error: new Error('401 Unauthorized') }))
    expect(p.onError).toHaveBeenCalledWith('401 Unauthorized')
  })

  it('removes the map when it goes away', async () => {
    const { map, unmount } = await mount()
    unmount()
    expect(map.removed).toBe(true)
  })
})

describe('keeping the map in step', () => {
  it('sends events, the selected event and the location to their sources', async () => {
    const { map, p, rerender, ref } = await mount()
    const shown = [{ i: 2, lit: false }]
    rerender(<Globe ref={ref} {...p} shown={shown} selected={4} me={{ lat: 1, lon: 2 }} />)
    const events = map.sources.get('events')!.setData
    expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ features: [expect.objectContaining({ properties: { i: 2, img: 'pin-film', lit: 0.3, k: 2, n: 1 } })] }))
    expect(map.sources.get('selected')!.setData).toHaveBeenLastCalledWith(expect.objectContaining({ features: [expect.objectContaining({ properties: { img: 'sel-food' } })] }))
    expect(map.sources.get('me')!.setData).toHaveBeenLastCalledWith(expect.objectContaining({ features: [expect.objectContaining({ geometry: { type: 'Point', coordinates: [2, 1] } })] }))
  })

  it('sends the towns to their source once they arrive', async () => {
    const { map, p, rerender, ref } = await mount()
    const towns = map.sources.get('towns')!
    expect(towns.spec).toMatchObject({ type: 'geojson', data: { features: [] } })
    rerender(<Globe ref={ref} {...p} towns={[['Southampton', 50.904, -1.404, 270, 'GB'], ['Leeds', 53.796, -1.548, 536, 'GB', 1]]} />)
    // Leeds is already labelled as a city.
    expect(towns.setData).toHaveBeenLastCalledWith(expect.objectContaining({ features: [expect.objectContaining({ properties: { name: 'Southampton', pop: 270 } })] }))
  })

  it('sends the events at one spot as one point with their count, and keeps a selected one in it', async () => {
    const { map, p, rerender, ref } = await mount()
    const events = map.sources.get('events')!.setData
    const spot = { properties: { spot: '53.8023:-1.5468', lit: 1, n: 2 }, geometry: { type: 'Point', coordinates: [-1.54678, 53.8023] } }
    expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ features: expect.arrayContaining([expect.objectContaining(spot)]) }))
    expect((events.mock.lastCall![0] as { features: unknown[] }).features).toHaveLength(5)
    rerender(<Globe ref={ref} {...p} selected={1} />)
    expect(events).toHaveBeenLastCalledWith(expect.objectContaining({ features: expect.arrayContaining([expect.objectContaining(spot)]) }))
    // Alone at its spot, a selected event is left to the selected layer.
    rerender(<Globe ref={ref} {...p} selected={4} />)
    expect((events.mock.lastCall![0] as { features: { properties: { i?: number } }[] }).features.some((f) => f.properties.i === 4)).toBe(false)
  })

  it('moves the globe up and down with the sheet', async () => {
    const { map, p, rerender, ref } = await mount()
    rerender(<Globe ref={ref} {...p} ty={0.32} />)
    const last = map.easeTo.mock.calls.at(-1)![0] as { padding: { bottom: number }; duration: number }
    expect(last.padding.bottom).toBeCloseTo(844 * (1 - 2 * 0.32), 6)
    expect(last.duration).toBeGreaterThan(0)
  })
})

describe('what a tap does', () => {
  const click = (map: InstanceType<typeof fake.FakeMap>) => act(() => map.emit('click', { point: { x: 10, y: 10 }, lngLat: { lat: 51, lng: 2 } }))

  it('opens an event', async () => {
    const { map, p } = await mount()
    map.hits = [{ layer: { id: 'event-pins' }, properties: { i: 3 }, geometry: { coordinates: [0, 0] } }]
    await click(map)
    expect(p.onEvent).toHaveBeenCalledWith(3)
    expect(p.onTap).not.toHaveBeenCalled()
  })

  it('zooms into a cluster to where it splits', async () => {
    const { map, p } = await mount()
    map.hits = [{ layer: { id: 'event-clusters' }, properties: { cluster_id: 9 }, geometry: { coordinates: [-1.5, 53.8] } }]
    await click(map)
    expect(map.sources.get('events')!.getClusterExpansionZoom).toHaveBeenCalledWith(9, expect.any(Function))
    expect(map.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ center: [-1.5, 53.8], zoom: 7.25 }))
    expect(p.onEvent).not.toHaveBeenCalled()
  })

  it('opens the events at a spot when its count marker is tapped, instead of zooming', async () => {
    const { map, p } = await mount()
    map.hits = [{ layer: { id: 'event-clusters' }, properties: { spot: '53.8023:-1.5468', n: 2 }, geometry: { coordinates: [-1.54678, 53.8023] } }]
    await click(map)
    expect(p.onSpot).toHaveBeenCalledWith('53.8023:-1.5468')
    expect(map.sources.get('events')!.getClusterExpansionZoom).not.toHaveBeenCalled()
    expect(map.easeTo).not.toHaveBeenLastCalledWith(expect.objectContaining({ center: [-1.54678, 53.8023] }))
    expect(p.onEvent).not.toHaveBeenCalled()
    expect(p.onTap).not.toHaveBeenCalled()
  })

  it('leaves the event open when the tap is on the spot that its selected pin covers', async () => {
    const { map, p, rerender, ref } = await mount()
    rerender(<Globe ref={ref} {...p} selected={1} />)
    const at = (spot: string) => [{ layer: { id: 'event-clusters' }, properties: { spot, n: 2 }, geometry: { coordinates: [-1.54678, 53.8023] } }]
    map.hits = [{ layer: { id: 'selected-pin' }, properties: { img: 'sel-theatre' }, geometry: { coordinates: [-1.54678, 53.8023] } }, ...at('53.8023:-1.5468')]
    await click(map)
    expect(p.onSpot).not.toHaveBeenCalled()
    // Another spot still opens.
    map.hits = at('51.5072:-0.1276')
    await click(map)
    expect(p.onSpot).toHaveBeenCalledWith('51.5072:-0.1276')
  })

  it('tells the app about a tap on bare globe, with the app zoom', async () => {
    const { map, p } = await mount()
    map.zoom = zoomToMapbox(40, SIDE)
    await click(map)
    expect(p.onTap).toHaveBeenCalledWith({ lat: 51, lon: 2 }, expect.closeTo(40, 6))
  })

  it('shows a pointer over a marker', async () => {
    const { map } = await mount()
    map.hits = [{ layer: { id: 'event-pins' }, properties: { i: 3 }, geometry: { coordinates: [0, 0] } }]
    act(() => map.emit('mousemove', { point: { x: 1, y: 1 } }))
    expect(map.canvas.style.cursor).toBe('pointer')
    map.hits = []
    act(() => map.emit('mousemove', { point: { x: 1, y: 1 } }))
    expect(map.canvas.style.cursor).toBe('')
  })
})

describe('moving around', () => {
  it('flies with the app zoom turned into Mapbox zoom, clamped to what the globe allows', async () => {
    const { map, ref } = await mount()
    ref.current!.flyTo(-1.5, 53.8, 250)
    expect(map.flyTo).toHaveBeenLastCalledWith(expect.objectContaining({ center: [-1.5, 53.8], zoom: expect.closeTo(zoomToMapbox(250, SIDE), 6) }))
    ref.current!.flyTo(0, 95, 1e9)
    const last = map.flyTo.mock.calls.at(-1)![0] as { center: number[]; zoom: number }
    expect(last.center[1]).toBe(80)
    expect(last.zoom).toBeCloseTo(zoomToMapbox(20000, SIDE), 6)
    expect(map.flyTo.mock.calls.every(([o]) => (o as { duration: number }).duration <= 3400)).toBe(true)
  })

  it('holds a flight asked for before the map has loaded, and makes it once it has', async () => {
    const ref = createRef<GlobeHandle>()
    render(<Globe ref={ref} {...props()} />)
    // Not even created yet: Mapbox is imported on demand.
    ref.current!.flyTo(-1.5, 53.8, 250, 0.32)
    await vi.waitFor(() => expect(fake.FakeMap.last).toBeDefined())
    const map = fake.FakeMap.last
    ref.current!.flyTo(2.35, 48.86, 90, 0.32)
    // Created, but the style has not loaded: the globe has no padding or layers to fly with yet.
    expect(map.flyTo).not.toHaveBeenCalled()
    await act(async () => map.emit('style.load'))
    // Only the last one is made, after the padding is set, which would otherwise cut it short.
    expect(map.flyTo).toHaveBeenCalledTimes(1)
    expect(map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ center: [2.35, 48.86], zoom: expect.closeTo(zoomToMapbox(90, SIDE), 6) }))
    expect(map.easeTo.mock.invocationCallOrder[0]).toBeLessThan(map.flyTo.mock.invocationCallOrder[0])
  })

  it('moves the globe up for the sheet as part of the flight, so the sheet does not cut it short', async () => {
    const { map, p, rerender, ref } = await mount()
    map.easeTo.mockClear()
    ref.current!.flyTo(-1.5, 53.8, 250, 0.32)
    const fly = map.flyTo.mock.calls.at(-1)![0] as { padding: { bottom: number } }
    expect(fly.padding.bottom).toBeCloseTo(844 * (1 - 2 * 0.32), 6)
    // The sheet then reports the position the flight already heads for: nothing else moves the camera.
    rerender(<Globe ref={ref} {...p} ty={0.32} />)
    expect(map.easeTo).not.toHaveBeenCalled()
    // A different position afterwards is a move of its own.
    rerender(<Globe ref={ref} {...p} ty={0.4} />)
    expect(map.easeTo).toHaveBeenCalledTimes(1)
  })

  describe('when the page is resized', () => {
    const resizes: Array<() => void> = []
    const resize = (map: InstanceType<typeof fake.FakeMap>, height: number) => {
      Object.defineProperty(map.container, 'clientHeight', { value: height, configurable: true })
      act(() => resizes.forEach((fn) => fn()))
    }
    beforeEach(() => {
      resizes.length = 0
      vi.stubGlobal('ResizeObserver', class {
        constructor(fn: () => void) {
          resizes.push(fn)
        }
        observe() {}
        disconnect() {}
      })
    })
    afterEach(() => vi.unstubAllGlobals())

    // Picking a search result closes the on-screen keyboard, which resizes the page while the globe is flying to the result.
    it('carries a flight on to where it was going, with the padding for the new height', async () => {
      const { map, ref } = await mount()
      ref.current!.flyTo(-0.72, 51.523, 506, 0.32)
      map.easeTo.mockClear()
      resize(map, 923)
      expect(map.easeTo).not.toHaveBeenCalled()
      expect(map.flight).toMatchObject({ center: [-0.72, 51.523], zoom: expect.closeTo(zoomToMapbox(506, SIDE), 6) })
      expect((map.flight as { padding: { bottom: number } }).padding.bottom).toBeCloseTo(923 * (1 - 2 * 0.32), 6)
    })

    it('moves the globe for the new height when nothing is flying, or once the flight has ended', async () => {
      const { map, ref } = await mount()
      map.easeTo.mockClear()
      resize(map, 700)
      expect(map.flyTo).not.toHaveBeenCalled()
      expect(map.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ duration: 0, padding: expect.objectContaining({ bottom: expect.closeTo(700 * (1 - 2 * 0.4), 6) }) }))
      ref.current!.flyTo(-0.72, 51.523, 506, 0.32)
      act(() => map.emit('moveend'))
      map.flyTo.mockClear()
      resize(map, 923)
      expect(map.flyTo).not.toHaveBeenCalled()
      expect(map.easeTo).toHaveBeenLastCalledWith(expect.objectContaining({ padding: expect.objectContaining({ bottom: expect.closeTo(923 * (1 - 2 * 0.4), 6) }) }))
    })
  })

  it('reports the view in app zoom', async () => {
    const { map, ref } = await mount()
    map.center = { lng: 4, lat: 52 }
    map.zoom = zoomToMapbox(12, SIDE)
    const v = ref.current!.view()!
    expect(v).toMatchObject({ lon: 4, lat: 52 })
    expect(v.zoom).toBeCloseTo(12, 6)
    expect(mapboxToZoom(map.zoom, SIDE)).toBeCloseTo(12, 6)
  })

  it('tells the app when the view has been still for 300 ms', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const { map, p } = await mount()
      ;(p.onSettle as ReturnType<typeof vi.fn>).mockClear()
      act(() => map.emit('move'))
      act(() => map.emit('move'))
      expect(p.onSettle).not.toHaveBeenCalled()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(320)
      })
      expect(p.onSettle).toHaveBeenCalledTimes(1)
      expect(p.onSettle).toHaveBeenCalledWith({ lon: -8, lat: 30, zoom: expect.closeTo(mapboxToZoom(map.zoom, SIDE), 6) })
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('the idle spin', () => {
  it('turns the globe slowly east when nothing has happened for a while, and pauses on a touch', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] })
    try {
      const { map } = await mount({ spin: true })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000)
      })
      expect(map.setCenter).not.toHaveBeenCalled()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2000)
      })
      expect(map.setCenter).toHaveBeenCalled()
      const lon = map.center.lng
      expect(lon).toBeGreaterThan(-8)
      act(() => map.emit('touchstart'))
      map.setCenter.mockClear()
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000)
      })
      expect(map.setCenter).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not turn while something is open, or when zoomed in', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] })
    try {
      const { map } = await mount({ spin: false })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000)
      })
      expect(map.setCenter).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout'] })
    try {
      const { map } = await mount({ spin: true })
      map.zoom = zoomToMapbox(10, SIDE)
      await act(async () => {
        await vi.advanceTimersByTimeAsync(6000)
      })
      expect(map.setCenter).not.toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })
})
