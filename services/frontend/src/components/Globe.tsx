import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import type { AnyLayer, GeoJSONSource, Map as MapboxMap, MapMouseEvent, MapTouchEvent } from 'mapbox-gl'
import { atmosphereFog } from '../lib/atmosphere'
import { GROUPS, type GroupKey } from '../lib/categories'
import { spotKey, type TellusEvent } from '../lib/events'
import {
  CITY_TIERS, TOWN_TIERS, cityFeatures, eventFeatures, markerImage, selectedFeatures, selectedImage, townFeatures, type ShownEvent,
} from '../lib/features'
import { clampZoom, mapboxToZoom, MAX_ZOOM, MIN_ZOOM, wrap, zoomToMapbox, type LatLon, type View } from '../lib/geo'
import { badgeImage, dotImage } from '../lib/icons'
import type { City, Town } from '../lib/places'

export const MAP_STYLE = 'mapbox://styles/mapbox/satellite-v9'
const START: View = { lon: -8, lat: 30, zoom: 1 }

export interface GlobeHandle {
  /**
   * Fly to a place; zoom is the app's (1 = the whole globe), not Mapbox's. `ty` is where the globe's centre will sit
   * once the sheet has settled, so the flight and the sheet's move are one animation rather than two fighting.
   */
  flyTo(lon: number, lat: number, zoom: number, ty?: number): void
  /** The view as the app counts zoom, or null before the map is ready. */
  view(): View | null
}

export interface GlobeProps {
  ref?: Ref<GlobeHandle>
  token: string
  events: TellusEvent[]
  cities: City[]
  /** Smaller places that label the map too; empty until they have loaded. */
  towns: Town[]
  shown: ShownEvent[]
  selected: number | null
  me: LatLon | null
  /** Where the globe's centre sits, as a fraction of the screen height: it rides above the sheet. */
  ty: number
  /** Whether the idle spin may run. */
  spin: boolean
  /** The view has been still for 300 ms. */
  onSettle: (view: View) => void
  onEvent: (i: number) => void
  /** A tap on the count marker for the events at one spot: the spot, as `spotKey` writes it. */
  onSpot: (spot: string) => void
  /** A tap on bare globe, with the app zoom at the time. */
  onTap: (at: LatLon, zoom: number) => void
  onError: (message: string) => void
}

const LAYERS = ['event-pins', 'event-clusters', 'selected-pin']

/** What a tap finds: the layer it hit and that feature's data. */
interface Hit {
  layer?: { id: string }
  properties?: Record<string, unknown> | null
  geometry: { coordinates: [number, number] }
}

const reduced = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** The Mapbox globe: imagery, atmosphere, city and town labels, clustered event markers, and the selected event. */
export default function Globe(props: GlobeProps) {
  const { ref, token, events, cities, towns, shown, selected, me, ty } = props
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MapboxMap | null>(null)
  const [ready, setReady] = useState(false)
  // The sheet position the map was last told about.
  const appliedTy = useRef(ty)
  // The map outlives renders, so what it calls back into is kept current here.
  const latest = useRef(props)
  useEffect(() => {
    latest.current = props
  })

  // The last flight asked for before the style had loaded, which the map can't start yet: a shared link asks on arrival.
  const pendingFlight = useRef<Parameters<GlobeHandle['flyTo']> | null>(null)
  const styleLoaded = useRef(false)
  // The flight under way, until the map stops moving for any reason. A resize carries it on rather than cutting it short.
  const flight = useRef<Parameters<GlobeHandle['flyTo']> | null>(null)

  const side = () => Math.min(box.current?.clientWidth || 390, box.current?.clientHeight || 844)

  function flyTo(...[lon, lat, zoom, to = latest.current.ty]: Parameters<GlobeHandle['flyTo']>) {
    const map = mapRef.current
    if (!map || !styleLoaded.current) {
      pendingFlight.current = [lon, lat, zoom, to]
      return
    }
    const S = side()
    const c = map.getCenter()
    const cur = mapboxToZoom(map.getZoom(), S)
    const z = clampZoom(zoom)
    // Longer for bigger hops, in distance and in zoom.
    const duration = Math.min(3400, 650 + 240 * Math.abs(Math.log2(z / cur)) + Math.min(900, 8 * Math.abs(wrap(lon - c.lng)) + 8 * Math.abs(lat - c.lat)))
    appliedTy.current = to
    map.flyTo({ center: [lon, Math.max(-80, Math.min(80, lat))], zoom: zoomToMapbox(z, S), duration, padding: paddingFor(map, to), essential: false })
    // After the call: starting a flight stops the one before it, which ends that one.
    flight.current = [lon, lat, zoom, to]
  }

  useImperativeHandle(ref, () => ({
    flyTo,
    view() {
      const map = mapRef.current
      if (!map) return null
      const c = map.getCenter()
      return { lon: c.lng, lat: c.lat, zoom: mapboxToZoom(map.getZoom(), side()) }
    },
  }), [])

  // Create the map once per token. Mapbox is loaded on demand so the page itself stays small.
  useEffect(() => {
    const el = box.current
    if (!el) return
    let cancelled = false
    let dispose = () => {}
    ;(async () => {
      try {
        const [{ default: mapboxgl }] = await Promise.all([import('mapbox-gl'), import('mapbox-gl/dist/mapbox-gl.css')])
        if (cancelled) return
        mapboxgl.accessToken = token
        const S = side()
        const map = new mapboxgl.Map({
          container: el,
          style: MAP_STYLE,
          projection: 'globe',
          center: [START.lon, START.lat],
          zoom: zoomToMapbox(START.zoom, S),
          minZoom: zoomToMapbox(MIN_ZOOM, S),
          maxZoom: Math.min(17, zoomToMapbox(MAX_ZOOM, S)),
          // North stays up: no rotating or tilting.
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          attributionControl: false,
          logoPosition: 'bottom-left',
          hash: false,
        })
        map.touchZoomRotate.disableRotation()
        map.addControl(new mapboxgl.AttributionControl({ compact: true }), 'bottom-left')
        mapRef.current = map

        let raf = 0
        let settleTimer: ReturnType<typeof setTimeout> | undefined
        let ro: ResizeObserver | undefined
        dispose = () => {
          cancelAnimationFrame(raf)
          clearTimeout(settleTimer)
          ro?.disconnect()
          map.remove()
          mapRef.current = null
        }

        let loaded = false
        let lastTouch = performance.now()
        const touched = () => {
          lastTouch = performance.now()
        }
        const currentView = (): View => {
          const c = map.getCenter()
          return { lon: c.lng, lat: c.lat, zoom: mapboxToZoom(map.getZoom(), side()) }
        }
        const scheduleSettle = () => {
          clearTimeout(settleTimer)
          settleTimer = setTimeout(() => latest.current.onSettle(currentView()), 300)
        }

        map.on('error', (e) => {
          if (!loaded) latest.current.onError(e.error?.message ?? 'The map could not load.')
        })

        map.on('style.load', () => {
          if (loaded) return
          loaded = true
          setupLayers(map, latest.current, side())
          // The zoom limits are set once, when the map is made, so the fade is too.
          map.setFog(atmosphereFog(map.getMinZoom(), map.getMaxZoom()))
          appliedTy.current = latest.current.ty
          applyPadding(map, latest.current.ty, 0)
          styleLoaded.current = true
          setReady(true)
          scheduleSettle()
          const pending = pendingFlight.current
          pendingFlight.current = null
          if (pending) flyTo(...pending)
        })

        map.on('move', scheduleSettle)
        map.on('moveend', () => {
          flight.current = null
        })
        map.on('mousedown', touched)
        map.on('touchstart', touched)
        map.on('wheel', touched)
        map.on('dragstart', touched)
        map.on('zoomstart', touched)

        const hit = (point: { x: number; y: number }) =>
          map.queryRenderedFeatures([[point.x - 14, point.y - 14], [point.x + 14, point.y + 14]], { layers: LAYERS.filter((l) => map.getLayer(l)) })

        const onClick = (e: MapMouseEvent | MapTouchEvent) => {
          touched()
          const hits = hit(e.point) as unknown as Hit[]
          // The round count markers are clusters, which zoom in, and the events at one spot, which open that spot.
          const badge = hits.find((f) => f.layer?.id === 'event-clusters')
          const pin = hits.find((f) => f.layer?.id === 'event-pins')
          const spot = badge?.properties?.spot
          if (pin) {
            latest.current.onEvent(Number(pin.properties?.i))
          } else if (badge && typeof spot === 'string') {
            // The selected event's pin covers its spot's marker, and tapping the selected event leaves it open.
            const { selected: sel, events: all } = latest.current
            if (sel === null || spotKey(all[sel]) !== spot) latest.current.onSpot(spot)
          } else if (badge) {
            const source = map.getSource('events') as GeoJSONSource
            const [lng, lat] = badge.geometry.coordinates
            source.getClusterExpansionZoom(Number(badge.properties?.cluster_id), (err, zoom) => {
              if (err || zoom == null) return
              map.easeTo({ center: [lng, lat], zoom: Math.min(zoom + 0.25, map.getMaxZoom()), duration: reduced() ? 0 : 600 })
            })
          } else if (hits.length === 0) {
            latest.current.onTap({ lat: e.lngLat.lat, lon: e.lngLat.lng }, mapboxToZoom(map.getZoom(), side()))
          }
        }
        map.on('click', onClick)
        map.on('mousemove', (e) => {
          map.getCanvas().style.cursor = hit(e.point).length ? 'pointer' : ''
        })

        // Idle spin while the globe is mostly zoomed out; pauses on any touch, animation, open panel or selection.
        let last = performance.now()
        let eased = 0
        const frame = (now: number) => {
          const dt = Math.min(64, now - last)
          last = now
          if (map.isMoving()) touched()
          const f = Math.max(0, Math.min(1, (2.0 - mapboxToZoom(map.getZoom(), side())) / 0.7))
          const idle = now - lastTouch > 2500 && !reduced() && latest.current.spin && !document.hidden
          if (loaded && f > 0 && idle) {
            eased = Math.min(1, eased + dt / 1200)
            const c = map.getCenter()
            map.setCenter([wrap(c.lng + (2.2 * f * eased * dt) / 1000), c.lat])
          } else eased = 0
          raf = requestAnimationFrame(frame)
        }
        raf = requestAnimationFrame(frame)

        if (typeof ResizeObserver !== 'undefined') {
          ro = new ResizeObserver(() => {
            if (!loaded) return
            // Setting the padding stops a flight under way, and the keyboard closing as a search result is picked resizes
            // the page mid-flight: carry the flight on, with the padding for the new height.
            const f = flight.current
            if (f) flyTo(...f)
            else applyPadding(map, latest.current.ty, 0)
          })
          ro.observe(el)
        }
      } catch (err) {
        if (!cancelled) latest.current.onError(err instanceof Error ? err.message : 'The map could not load.')
      }
    })()
    return () => {
      cancelled = true
      styleLoaded.current = false
      setReady(false)
      dispose()
    }
  }, [token])

  // Keep the map's data in step with the app.
  useEffect(() => {
    if (!ready) return
    ;(mapRef.current?.getSource('events') as GeoJSONSource | undefined)?.setData(eventFeatures(events, shown, selected))
  }, [ready, events, shown, selected])
  useEffect(() => {
    if (!ready) return
    ;(mapRef.current?.getSource('selected') as GeoJSONSource | undefined)?.setData(selectedFeatures(events, selected))
  }, [ready, events, selected])
  useEffect(() => {
    if (!ready) return
    ;(mapRef.current?.getSource('me') as GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: me ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [me.lon, me.lat] } }] : [],
    })
  }, [ready, me])
  useEffect(() => {
    // A flight that was given this position has already moved the globe there.
    if (ready && mapRef.current && appliedTy.current !== ty) {
      appliedTy.current = ty
      applyPadding(mapRef.current, ty, 550)
    }
  }, [ready, ty])
  useEffect(() => {
    if (ready) (mapRef.current?.getSource('cities') as GeoJSONSource | undefined)?.setData(cityFeatures(cities))
  }, [ready, cities])
  useEffect(() => {
    if (ready) (mapRef.current?.getSource('towns') as GeoJSONSource | undefined)?.setData(townFeatures(towns))
  }, [ready, towns])

  return <div ref={box} className="globe" role="application" aria-label="Interactive globe. Drag to rotate, pinch or scroll to zoom, tap a marker for the event, a number for the events in one place, or a city to see what is on there." />
}

/** Padding that lifts the globe's centre to `ty` of the height, above the sheet. */
function paddingFor(map: MapboxMap, ty: number) {
  const H = map.getContainer().clientHeight || 844
  return { top: 0, left: 0, right: 0, bottom: Math.max(0, H * (1 - 2 * ty)) }
}

function applyPadding(map: MapboxMap, ty: number, duration: number) {
  map.easeTo({ padding: paddingFor(map, ty), duration: reduced() ? 0 : duration })
}

/** Layer specs are written as plain objects; Mapbox's own types are stricter than they need to be for expressions. */
function addLayer(map: MapboxMap, spec: object) {
  map.addLayer(spec as unknown as AnyLayer)
}

/** Sources, marker images and layers, added once the style has loaded. */
function setupLayers(map: MapboxMap, p: GlobeProps, S: number) {
  for (const key of Object.keys(GROUPS) as GroupKey[]) {
    const g = GROUPS[key]
    const pin = badgeImage({ color: g.color, glyph: g.glyph })
    if (pin) map.addImage(markerImage(key), pin, { pixelRatio: 2 })
    const sel = badgeImage({ color: g.color, glyph: g.glyph, selected: true })
    if (sel) map.addImage(selectedImage(key), sel, { pixelRatio: 2 })
  }
  const dot = dotImage()
  if (dot) map.addImage('city-dot', dot, { pixelRatio: 2 })

  map.addSource('cities', { type: 'geojson', data: cityFeatures(p.cities) })
  map.addSource('towns', { type: 'geojson', data: townFeatures(p.towns) })
  map.addSource('events', {
    type: 'geojson',
    data: eventFeatures(p.events, p.shown, p.selected),
    cluster: true,
    clusterRadius: 44,
    clusterMaxZoom: 16,
    // `n` is how many events a feature stands for, so a cluster counts events, not the markers inside it.
    clusterProperties: { lit: ['max', ['get', 'lit']], n: ['+', ['get', 'n']] },
  })
  map.addSource('selected', { type: 'geojson', data: selectedFeatures(p.events, p.selected) })
  map.addSource('me', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } })

  // Mapbox places labels from the top layer down, so the biggest towns go on top of the smaller, and the cities on top of both.
  for (let k = TOWN_TIERS.length - 1; k >= 0; k--) {
    const [minApp, from] = TOWN_TIERS[k]
    const pop = ['get', 'pop']
    addLayer(map, {
      id: 'towns-' + k,
      type: 'symbol',
      source: 'towns',
      minzoom: zoomToMapbox(minApp, S),
      filter: k === 0 ? ['>=', pop, from] : ['all', ['>=', pop, from], ['<', pop, TOWN_TIERS[k - 1][1]]],
      layout: {
        'icon-image': 'city-dot',
        'text-field': ['get', 'name'],
        'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'],
        'text-size': 11,
        'text-anchor': 'left',
        'text-offset': [0.5, 0],
        'symbol-sort-key': ['*', -1, pop],
      },
      paint: { 'text-color': '#EAF1F6', 'text-halo-color': 'rgba(0,0,0,0.9)', 'text-halo-width': 1.2 },
    })
  }

  // More of the ranked cities as you zoom in.
  CITY_TIERS.forEach(([minApp, upTo], k) => {
    const lo = k === 0 ? 0 : CITY_TIERS[k - 1][1]
    const rank = ['get', 'rank']
    addLayer(map, {
      id: 'cities-' + k,
      type: 'symbol',
      source: 'cities',
      minzoom: zoomToMapbox(minApp, S),
      filter: upTo === Infinity ? ['>=', rank, lo] : ['all', ['>=', rank, lo], ['<', rank, upTo]],
      layout: {
        'icon-image': 'city-dot',
        'text-field': ['get', 'name'],
        'text-font': ['DIN Pro Medium', 'Arial Unicode MS Regular'],
        'text-size': 12,
        'text-anchor': 'left',
        'text-offset': [0.5, 0],
        'symbol-sort-key': rank,
      },
      paint: { 'text-color': '#EAF1F6', 'text-halo-color': 'rgba(0,0,0,0.9)', 'text-halo-width': 1.2 },
    })
  })

  // A round count marker is a cluster, or the events at one spot (which never split, and open that spot when tapped).
  const counted = ['any', ['has', 'point_count'], ['has', 'spot']]
  const n = ['get', 'n']
  addLayer(map, {
    id: 'event-pins',
    type: 'symbol',
    source: 'events',
    filter: ['has', 'i'],
    layout: { 'icon-image': ['get', 'img'], 'icon-allow-overlap': true, 'icon-ignore-placement': true, 'symbol-sort-key': ['get', 'k'] },
    paint: { 'icon-opacity': ['get', 'lit'] },
  })
  addLayer(map, {
    id: 'event-halo',
    type: 'circle',
    source: 'events',
    filter: counted,
    paint: { 'circle-radius': 22, 'circle-color': '#E8EEF3', 'circle-opacity': ['*', 0.2, ['get', 'lit']] },
  })
  addLayer(map, {
    id: 'event-clusters',
    type: 'circle',
    source: 'events',
    filter: counted,
    paint: {
      'circle-radius': 17, 'circle-color': '#E8EEF3', 'circle-opacity': ['get', 'lit'],
      'circle-stroke-width': 2, 'circle-stroke-color': '#0C1824', 'circle-stroke-opacity': ['get', 'lit'],
    },
  })
  addLayer(map, {
    id: 'event-counts',
    type: 'symbol',
    source: 'events',
    filter: counted,
    layout: {
      'text-field': ['case', ['>=', n, 1000], ['concat', ['to-string', ['/', ['round', ['/', n, 100]], 10]], 'k'], ['to-string', n]],
      'text-font': ['DIN Pro Bold', 'Arial Unicode MS Bold'],
      'text-size': 14,
      'text-allow-overlap': true,
      'text-ignore-placement': true,
    },
    paint: { 'text-color': '#0C1824', 'text-opacity': ['get', 'lit'] },
  })
  addLayer(map, {
    id: 'selected-pin',
    type: 'symbol',
    source: 'selected',
    layout: { 'icon-image': ['get', 'img'], 'icon-allow-overlap': true, 'icon-ignore-placement': true },
  })
  addLayer(map, {
    id: 'me-halo', type: 'circle', source: 'me',
    paint: { 'circle-radius': 17, 'circle-color': '#4DA3FF', 'circle-opacity': 0.28 },
  })
  addLayer(map, {
    id: 'me-dot', type: 'circle', source: 'me',
    paint: { 'circle-radius': 10, 'circle-color': '#4DA3FF', 'circle-stroke-width': 3, 'circle-stroke-color': '#ffffff' },
  })
}
