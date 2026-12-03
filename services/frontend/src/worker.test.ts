/**
 * @vitest-environment node
 */
// @ts-expect-error -- plain JS with no declarations
import worker from '../worker/index.js'

const SHELL = '<!doctype html><html><head><title>tellus</title></head><body><div id="root"></div></body></html>'

function env(config: object | null = { siteUrl: 'https://example.com', siteName: 'tellus' }) {
  return {
    ASSETS: {
      fetch: vi.fn(async (input: Request | URL) => {
        const path = new URL(input instanceof Request ? input.url : input).pathname
        if (path === '/config.json' && config) return Response.json(config)
        return new Response(SHELL, { headers: { 'Content-Type': 'text/html' } })
      }),
    },
  }
}

const get = (url: string, e = env()) => worker.fetch(new Request(url), e)

describe('worker', () => {
  it('serves the app shell from the assets', async () => {
    const response = await get('https://staging.example.com/')
    expect(response.status).toBe(200)
    expect(await response.text()).toBe(SHELL)
  })

  it('marks every host but production noindex', async () => {
    expect((await get('https://staging.example.com/')).headers.get('X-Robots-Tag')).toBe('noindex')
    expect((await get('https://example.com/')).headers.get('X-Robots-Tag')).toBeNull()
  })

  it('treats every host as non-production without a configured site URL', async () => {
    const response = await get('https://anything.workers.dev/', env(null))
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex')
  })

  it('disallows crawling outside production and points production at the sitemap', async () => {
    expect(await (await get('https://staging.example.com/robots.txt')).text()).toBe('User-agent: *\nDisallow: /\n')
    expect(await (await get('https://example.com/robots.txt')).text()).toBe(
      'User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml\n',
    )
  })

  it('lists the home page in the sitemap', async () => {
    const response = await get('https://example.com/sitemap.xml')
    expect(response.headers.get('Content-Type')).toContain('application/xml')
    const xml = await response.text()
    expect(xml).toContain('<urlset')
    expect(xml).toContain('<loc>https://example.com/</loc>')
  })

  it('lists the request origin when no site URL is configured', async () => {
    const xml = await (await get('https://anything.workers.dev/sitemap.xml', env(null))).text()
    expect(xml).toContain('<loc>https://anything.workers.dev/</loc>')
  })
})
