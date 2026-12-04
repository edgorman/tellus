import { useEffect, useMemo, useState } from 'react'
import GlobeApp from './GlobeApp'
import type { RuntimeConfig } from './lib/config'
import { loadTowns, loadWorld } from './lib/data'
import { releaseUrl } from './lib/format'
import { withTowns, type Town, type World } from './lib/places'

/** The title page: shown while the events load, and when there is no map to show them on. */
function Placeholder({ config, note }: { config: RuntimeConfig; note: string }) {
  return (
    <main className="placeholder">
      <title>{config.siteName}</title>
      <h1>{config.siteName}</h1>
      <p>Find what's on, anywhere on Earth.</p>
      <p className="note" role="status">
        {note}
      </p>
      {config.githubRepo && (
        <footer>
          {config.environment && <span>{config.environment}</span>}
          <a href={`https://github.com/${config.githubRepo}`}>GitHub</a>
          {config.version && <a href={releaseUrl(config.githubRepo, config.version)}>{config.version}</a>}
        </footer>
      )}
    </main>
  )
}

function App({ config }: { config: RuntimeConfig }) {
  const [loaded, setLoaded] = useState<World | null>(null)
  const [towns, setTowns] = useState<Town[] | null>(null)
  const [failed, setFailed] = useState(false)
  const hasToken = !!config.mapboxAccessToken

  useEffect(() => {
    if (!hasToken) return
    let live = true
    loadWorld().then(
      (w) => live && setLoaded(w),
      () => live && setFailed(true),
    )
    return () => {
      live = false
    }
  }, [hasToken])

  // The towns are large, so they come after the events. Without them the map keeps its ranked cities.
  const eventsIn = loaded !== null
  useEffect(() => {
    if (!eventsIn) return
    let live = true
    loadTowns().then(
      (t) => live && setTowns(t),
      (e) => console.warn('The towns could not be loaded; the map keeps its ranked cities.', e),
    )
    return () => {
      live = false
    }
  }, [eventsIn])

  const world = useMemo(() => (loaded && towns ? withTowns(loaded, towns) : loaded), [loaded, towns])

  if (!hasToken) return <Placeholder config={config} note="The globe needs a Mapbox access token. See docs/getting-started.md." />
  if (failed) return <Placeholder config={config} note="The events couldn’t be loaded. Try again in a moment." />
  if (!world) return <Placeholder config={config} note="Loading events…" />
  return (
    <>
      <title>{config.siteName}</title>
      <GlobeApp world={world} config={config} />
    </>
  )
}

export default App
