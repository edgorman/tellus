import type { FogSpecification } from 'mapbox-gl'

// The globe's atmosphere is Mapbox's fog: the glow round the globe's edge and the haze over its limb. It is strongest
// fully zoomed out and thins as you zoom in (decision 9).

/** How far from fully zoomed out to the closest zoom, as a fraction in zoom levels (so logarithmic), the atmosphere is gone. */
export const ATMOSPHERE_GONE_AT = 0.6
/** 1 thins at a steady rate; higher thins faster at first, so the glow is visibly going while the globe's edge is on screen. */
export const ATMOSPHERE_FALLOFF = 2

// The look at full strength.
const FOG_COLOR: [number, number, number] = [11, 22, 33]
const GLOW_COLOR: [number, number, number] = [24, 58, 92]
const HORIZON_BLEND = 0.035
const SPACE_COLOR = 'rgb(5, 8, 12)'
const STAR_INTENSITY = 0.75

/** Stops of the fade, sampled from the curve because Mapbox interpolates between stops in a straight line. */
const STEPS = 12

/** Atmosphere strength from 1 (fully zoomed out) to 0 (gone), at `progress` of the way to where it is gone. */
export function atmosphereStrength(progress: number): number {
  return Math.pow(1 - Math.min(1, Math.max(0, progress)), ATMOSPHERE_FALLOFF)
}

const round = (n: number): number => Math.round(n * 1e5) / 1e5

/**
 * The fog for a map that zooms between two Mapbox zoom levels. Its glow, haze and horizon fade with the zoom through
 * expressions, so Mapbox follows the zoom on every frame, including during a flight. Space and stars are not
 * atmosphere and stay as they are.
 */
export function atmosphereFog(minZoom: number, maxZoom: number): FogSpecification {
  const goneAt = minZoom + ATMOSPHERE_GONE_AT * (maxZoom - minZoom)
  const fade = (at: (strength: number) => number | string) => {
    const expression: unknown[] = ['interpolate', ['linear'], ['zoom']]
    for (let i = 0; i <= STEPS; i++) {
      const progress = i / STEPS
      expression.push(round(minZoom + progress * (goneAt - minZoom)), at(atmosphereStrength(progress)))
    }
    return expression
  }
  const rgba = ([r, g, b]: [number, number, number]) => (s: number) => `rgba(${r}, ${g}, ${b}, ${round(s)})`
  return {
    color: fade(rgba(FOG_COLOR)),
    'high-color': fade(rgba(GLOW_COLOR)),
    'horizon-blend': fade((s) => round(HORIZON_BLEND * s)),
    'space-color': SPACE_COLOR,
    'star-intensity': STAR_INTENSITY,
  } as FogSpecification
}
