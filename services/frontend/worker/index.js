// Serves the built app. Every environment but production is marked noindex
// (docs/decisions/0004-frontend.md).
const STATIC_PAGES = ['/']

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const config = await readConfig(env, url)
    const prod = !!config.siteUrl && url.hostname === new URL(config.siteUrl).hostname
    config.siteUrl ||= url.origin
    const response = await route(request, env, url, config, prod)
    if (prod) return response
    const marked = new Response(response.body, response)
    marked.headers.set('X-Robots-Tag', 'noindex')
    return marked
  },
}

async function route(request, env, url, config, prod) {
  if (url.pathname === '/robots.txt') {
    const body = prod
      ? `User-agent: *\nAllow: /\nSitemap: ${config.siteUrl}/sitemap.xml\n`
      : 'User-agent: *\nDisallow: /\n'
    return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  }
  if (url.pathname === '/sitemap.xml') return sitemap(config)
  return env.ASSETS.fetch(request)
}

function sitemap(config) {
  const entries = STATIC_PAGES.map((path) => `  <url><loc>${escapeXml(config.siteUrl + path)}</loc></url>`)
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n')
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  })
}

async function readConfig(env, url) {
  let config = {}
  try {
    const response = await env.ASSETS.fetch(new URL('/config.json', url))
    if (response.ok) config = await response.json()
  } catch {
  }
  const text = (value) => (typeof value === 'string' ? value.replace(/\/$/, '') : '')
  return { siteUrl: text(config.siteUrl), siteName: text(config.siteName) }
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}
