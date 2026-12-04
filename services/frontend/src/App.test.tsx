import { render, screen, waitFor } from '@testing-library/react'
import App from './App'
import { ROWS } from './lib/fixtures'
import type { Town, World } from './lib/places'

// The globe itself is tested in GlobeApp.test.tsx; here it only has to be shown.
vi.mock('./GlobeApp', () => ({ default: ({ world }: { world: World }) => <div data-testid="globe-app" data-towns={world.towns.length} /> }))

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

const TOWNS: Town[] = [['Southampton', 50.904, -1.404, 270, 'GB']]
const served = (towns: () => Response = () => Response.json(TOWNS)) =>
  vi.fn(async (url: string) => (url === '/data/towns.json' ? towns() : Response.json({ asOf: '2026-12-02', rows: ROWS })))

describe('App with a Mapbox token', () => {
  it('loads the events, then shows the globe', async () => {
    const fetchMock = served()
    vi.stubGlobal('fetch', fetchMock)
    render(<App config={withToken} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading events…')
    expect(await screen.findByTestId('globe-app')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledWith('/data/events.json')
  })

  it('brings the towns in after the events, without holding the globe back', async () => {
    let release: (r: Response) => void = () => {}
    const slow = new Promise<Response>((resolve) => (release = resolve))
    vi.stubGlobal('fetch', vi.fn(async (url: string) => (url === '/data/towns.json' ? slow : Response.json({ asOf: '2026-12-02', rows: ROWS }))))
    render(<App config={withToken} />)
    expect(await screen.findByTestId('globe-app')).toHaveAttribute('data-towns', '0')
    release(Response.json(TOWNS))
    await waitFor(() => expect(screen.getByTestId('globe-app')).toHaveAttribute('data-towns', '1'))
  })

  it('keeps the globe, with its ranked cities, when the towns cannot be loaded', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.stubGlobal('fetch', served(() => new Response('nope', { status: 500 })))
    render(<App config={withToken} />)
    expect(await screen.findByTestId('globe-app')).toHaveAttribute('data-towns', '0')
    await waitFor(() => expect(warn).toHaveBeenCalled())
    expect(screen.getByTestId('globe-app')).toHaveAttribute('data-towns', '0')
    warn.mockRestore()
  })

  it('says so when the events cannot be loaded', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nope', { status: 500 })))
    render(<App config={withToken} />)
    expect(await screen.findByText('The events couldn’t be loaded. Try again in a moment.')).toBeInTheDocument()
    expect(screen.queryByTestId('globe-app')).not.toBeInTheDocument()
  })
})
