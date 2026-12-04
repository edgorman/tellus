import { Close, Mark } from './icons'

interface Props {
  version?: string
  githubRepo?: string
  onClose: () => void
}

const STEPS = [
  'Spin and zoom the globe, or search for a place. Events group together and split apart as you get closer.',
  'Narrow things down by date and by topic, then tap an event for the details.',
  'Add an event to your calendar or share it with someone.',
]

export function About({ version, githubRepo, onClose }: Props) {
  return (
    <div className="tl-modal">
      <button type="button" className="scrim" aria-label="Close about" onClick={onClose} />
      <div className="card tl-rise" role="dialog" aria-label="About tellus">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 44 }}>
          <h2>
            <Mark size={22} />
            <span style={{ display: 'inline-block', transform: 'skewX(-9deg)' }}>tellus</span>
          </h2>
          <button type="button" className="tl-x" aria-label="Close" onClick={onClose} style={{ marginRight: -10, borderRadius: 12 }}>
            <Close />
          </button>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="tl-label">What it’s for</span>
          <span style={{ fontSize: 15, lineHeight: 1.5 }}>
            tellus shows what’s coming up around the world on a globe: festivals, matches, shows and more. Look where you are, or where you’re
            thinking of going, and see what’s on.
          </span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="tl-label">How it works</span>
          {STEPS.map((s, k) => (
            <div className="tl-step" key={s}>
              <i>{k + 1}</i>
              <span>{s}</span>
            </div>
          ))}
        </div>
        <span style={{ fontFamily: "'Space Grotesk', Inter, sans-serif", fontSize: 22, fontWeight: 500, color: '#5EEAD4', padding: '4px 0' }}>
          Find your next event.
        </span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, borderTop: '1px solid #22303C', paddingTop: 14 }}>
          <span className="tl-fine">© 2026 tellus. All rights reserved.</span>
          <span className="tl-fine">
            Map and satellite imagery © <a href="https://www.mapbox.com/about/maps/" target="_blank" rel="noopener noreferrer">Mapbox</a>,{' '}
            <a href="https://www.maxar.com/" target="_blank" rel="noopener noreferrer">Maxar</a>, and other data providers.
          </span>
          <span className="tl-fine">
            Town names and populations from <a href="https://www.geonames.org/" target="_blank" rel="noopener noreferrer">GeoNames</a>,{' '}
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">CC BY 4.0</a>.
          </span>
          <span className="tl-fine">
            Event listings are a fixed sample from <a href="https://www.datathistle.com/" target="_blank" rel="noopener noreferrer">Data Thistle</a>;
            each event links to its source.
          </span>
          {(version || githubRepo) && (
            <span className="tl-fine">
              {version && <>Version {version}</>}
              {version && githubRepo && ' · '}
              {githubRepo && (
                <a href={'https://github.com/' + githubRepo} target="_blank" rel="noopener noreferrer">
                  GitHub
                </a>
              )}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
