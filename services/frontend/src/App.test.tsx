import { render, screen } from '@testing-library/react'
import App from './App'
import { ROWS } from './lib/fixtures'

// The globe itself is tested in GlobeApp.test.tsx; here it only has to be shown.
vi.mock('./GlobeApp', () => ({ default: () => <div data-testid="globe-app" /> }))

const config = { siteUrl: 'https://tellus.example.com', siteName: 'tellus' }
const withToken = { ...config, mapboxAccessToken: 'pk.test' }

afterEach(() => vi.unstubAllGlobals())

describe('App without a Mapbox token', () => {
  it('shows the site name, and says what is missing', () => {
    render(<App config={config} />)
    expect(screen.getByRole('heading', { level: 1, name: 'tellus' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('The globe needs a Mapbox access token')
    expect(screen.queryByTestId('globe-app')).not.toBeInTheDocument()
  })

  it('does not fetch the events it cannot show', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    render(<App config={config} />)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('links the GitHub repository and the deployed version when the config names them', () => {
    render(<App config={{ ...config, githubRepo: 'owner/repo', version: 'abc1234', environment: 'staging' }} />)
    expect(screen.getByRole('link', { name: 'GitHub' })).toHaveAttribute('href', 'https://github.com/owner/repo')
    expect(screen.getByRole('link', { name: 'abc1234' })).toHaveAttribute('href', 'https://github.com/owner/repo/commit/abc1234')
    expect(screen.getByText('staging')).toBeInTheDocument()
  })

  it('omits the footer without a repository', () => {
    render(<App config={config} />)
    expect(screen.queryByRole('contentinfo')).not.toBeInTheDocument()
  })
})

describe('App with a Mapbox token', () => {
  it('loads the events, then shows the globe', async () => {
    const fetchMock = vi.fn(async () => Response.json({ asOf: '2026-12-02', rows: ROWS }))
    vi.stubGlobal('fetch', fetchMock)
    render(<App config={withToken} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading events…')
    expect(await screen.findByTestId('globe-app')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/data/events.json')
  })

  it('says so when the events cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 500 })))
    render(<App config={withToken} />)
    expect(await screen.findByText('The events couldn’t be loaded. Try again in a moment.')).toBeInTheDocument()
    expect(screen.queryByTestId('globe-app')).not.toBeInTheDocument()
  })
})
