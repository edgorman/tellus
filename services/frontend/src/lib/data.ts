import type { DatesFile } from './detail'
import type { RawRow } from './events'
import { buildWorld, type Town, type World } from './places'

/** The fixed data set: events, as rows, and the date they were collected. */
interface EventsFile {
  asOf: string
  rows: RawRow[]
}

export async function loadWorld(fetchImpl: typeof fetch = fetch): Promise<World> {
  const response = await fetchImpl('/data/events.json')
  if (!response.ok) throw new Error('events ' + response.status)
  const file = (await response.json()) as EventsFile
  const [y, m, d] = file.asOf.split('-').map(Number)
  return buildWorld(file.rows, new Date(y, m - 1, d))
}

/** Every performance of the events that have a list of dates: large, so it is fetched after the globe is up. */
export async function loadDates(fetchImpl: typeof fetch = fetch): Promise<DatesFile> {
  const response = await fetchImpl('/data/dates.json')
  if (!response.ok) throw new Error('dates ' + response.status)
  return (await response.json()) as DatesFile
}

/** Places of about 5,000 people or more, for labels and for naming a view. Large, so they are fetched once the events are in. */
export async function loadTowns(fetchImpl: typeof fetch = fetch): Promise<Town[]> {
  const response = await fetchImpl('/data/towns.json')
  if (!response.ok) throw new Error('towns ' + response.status)
  return (await response.json()) as Town[]
}
