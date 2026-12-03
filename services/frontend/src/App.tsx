import type { RuntimeConfig } from './lib/config'
import { releaseUrl } from './lib/format'

// A placeholder until the globe lands (docs/decisions/0008-frontend-only.md).
function App({ config }: { config: RuntimeConfig }) {
  return (
    <main className="placeholder">
      <title>{config.siteName}</title>
      <h1>{config.siteName}</h1>
      <p>Find what's on, anywhere on Earth. The globe is on its way.</p>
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

export default App
