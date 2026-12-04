import type { City, Town } from './places'
import type { TellusEvent } from './events'

// GeoJSON for the map layers. Kept separate from the map so it can be tested without one.

export interface Point {
  type: 'Point'
  coordinates: [number, number]
}

export interface Feature<P> {
  type: 'Feature'
  geometry: Point
  properties: P
}

export interface FeatureCollection<P> {
  type: 'FeatureCollection'
  features: Feature<P>[]
}

/** An event to draw. `lit` is false for events outside the place in focus: they stay on the map, dimmed. */
export interface ShownEvent {
  i: number
  lit: boolean
}

export interface EventProps {
  i: number
  /** Name of the marker image: one per topic group. */
  img: string
  /** 1 or 0.3: marker opacity, and (as the max of its members) a cluster's. */
  lit: number
  /** Spreads the draw order of markers so overlaps look the same wherever you are. */
  k: number
}

export const markerImage = (grp: string): string => 'pin-' + grp
export const selectedImage = (grp: string): string => 'sel-' + grp

export function eventFeatures(events: TellusEvent[], shown: ShownEvent[]): FeatureCollection<EventProps> {
  return {
    type: 'FeatureCollection',
    features: shown.map(({ i, lit }) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [events[i].lon, events[i].lat] },
      properties: { i, img: markerImage(events[i].grp), lit: lit ? 1 : 0.3, k: i % 250 },
    })),
  }
}

export interface SelectedProps {
  img: string
}

export function selectedFeatures(events: TellusEvent[], sel: number | null): FeatureCollection<SelectedProps> {
  return {
    type: 'FeatureCollection',
    features: sel === null ? [] : [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [events[sel].lon, events[sel].lat] },
        properties: { img: selectedImage(events[sel].grp) },
      },
    ],
  }
}

export interface CityProps {
  name: string
  /** Position in the ranked list: lower ranks are shown first as you zoom in. */
  rank: number
}

export function cityFeatures(cities: City[]): FeatureCollection<CityProps> {
  return {
    type: 'FeatureCollection',
    features: cities.map((c, rank) => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [c[3], c[2]] },
      properties: { name: c[0], rank },
    })),
  }
}

/** How many of the ranked cities are labelled at each app zoom: more as you zoom in. [min app zoom, ranks shown up to]. */
export const CITY_TIERS: [number, number][] = [
  [2.5, 25],
  [6, 70],
  [20, 160],
  [80, Infinity],
]

export interface TownProps {
  name: string
  /** Population in thousands: bigger towns label first, and are shown from further out. */
  pop: number
}

/** The towns the ranked cities do not already label. */
export function townFeatures(towns: Town[]): FeatureCollection<TownProps> {
  return {
    type: 'FeatureCollection',
    features: towns
      .filter((t) => !t[4])
      .map((t) => ({
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [t[2], t[1]] },
        properties: { name: t[0], pop: t[3] },
      })),
  }
}

/** Which towns are labelled at each app zoom: smaller ones as you zoom in. [min app zoom, smallest town shown, in thousands]. */
export const TOWN_TIERS: [number, number][] = [
  [30, 150],
  [100, 40],
  [300, 12],
  [900, 0],
]
