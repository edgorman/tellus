import { expect, test } from '@playwright/test'

test('the globe screen loads: search, about, and the events list', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('textbox', { name: 'Search a place or ask about events' })).toBeVisible()
  await expect(page.getByRole('button', { name: /^About / })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2 })).toBeVisible()
  // The data is served with the app, and a search finds a place in it. Events with London in their title or venue are
  // suggested too, so pick the city row by its whole name (its country is the hint line).
  await page.getByRole('textbox', { name: 'Search a place or ask about events' }).fill('london')
  await page.getByRole('option', { name: 'London United Kingdom', exact: true }).click()
  await expect(page.getByRole('heading', { level: 2, name: 'London' })).toBeVisible()
})

test('a link to an event that is no longer there says so, and the address goes back to plain', async ({ page }) => {
  await page.goto('/?event=no-such-event')
  await expect(page.getByText(/That event isn’t on Tellus any more/)).toBeVisible()
  expect(new URL(page.url()).search).toBe('')
  await expect(page.getByRole('textbox', { name: 'Search a place or ask about events' })).toBeVisible()
})

test('the events, dates and towns files are served', async ({ request }) => {
  const events = await request.get('/data/events.json')
  expect(events.ok()).toBe(true)
  expect(((await events.json()) as { rows: unknown[] }).rows.length).toBeGreaterThan(100)
  expect((await request.get('/data/dates.json')).ok()).toBe(true)
  const towns = await request.get('/data/towns.json')
  expect(towns.ok()).toBe(true)
  expect(((await towns.json()) as unknown[]).length).toBeGreaterThan(50000)
})

test('/robots.txt and /sitemap.xml answer', async ({ page, request }) => {
  expect((await request.get('/robots.txt')).ok()).toBe(true)

  const response = await request.get('/sitemap.xml')
  expect(response.ok()).toBe(true)
  const xml = await response.text()
  const root = await page.evaluate((text) => {
    const doc = new DOMParser().parseFromString(text, 'application/xml')
    return doc.querySelector('parsererror') ? null : doc.documentElement.localName
  }, xml)
  expect(root).toBe('urlset')
  expect(xml).toContain('<loc>')
})

test('the deployment is marked noindex outside production', async ({ request }) => {
  const response = await request.get('/')
  expect(response.ok()).toBe(true)
  expect(response.headers()['x-robots-tag']).toBe('noindex')
})
