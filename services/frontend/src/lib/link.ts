// The link that brings someone back to an event: "/?event=<id>". The id is `eventId` in events.ts.

const PARAM = 'event'

/** The address that opens an event on the site at `origin`. */
export function eventUrl(origin: string, id: string): string {
  const url = new URL('/', origin)
  url.searchParams.set(PARAM, id)
  return url.toString()
}

/** The event a page address names, if any. */
export function linkedEventId(search: string): string | null {
  return new URLSearchParams(search).get(PARAM) || null
}

/** The page address with the event removed, so a reload or a copied address doesn't open it again. */
export function withoutEvent(href: string): string {
  const url = new URL(href)
  url.searchParams.delete(PARAM)
  return url.pathname + url.search + url.hash
}
