import { GROUPS } from './categories'
import type { MonthInfo, TellusEvent } from './events'

/** One performance in the dates file: [ISO date, what or where, "HH:MM,HH:MM" (00:00 = all day), minutes, link]. */
export type DateRow = [string, string, string, number, string]
/** Keyed by an event's datesId. */
export type DatesFile = Record<string, DateRow[]>

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_ABBR = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const SOURCE_NAMES: Record<string, string> = {
  datathistle: 'Data Thistle',
  google: 'Google Events',
  placecal: 'PlaceCal',
  redkite: 'Red Kite',
  vse: 'VSE',
  face2face: 'Face2Face Maidenhead',
}

const pad = (n: number): string => String(n).padStart(2, '0')

const icsText = (v: string): string => String(v).replace(/[\\,;]/g, (c) => '\\' + c).replace(/\n/g, ' ')

const icsStamp = (d: Date): string =>
  d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + 'T' + pad(d.getHours()) + pad(d.getMinutes()) + '00'

const icsDate = (d: Date): string => icsStamp(d).slice(0, 8)

/** A Google Maps search for where an event is held: its venue and place, or just the place when the source gave no venue. */
export function mapsUrl(ev: TellusEvent): string {
  const query = [ev.venue, ev.place].filter(Boolean).join(', ')
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query)
}

export interface EventDetail {
  title: string
  category: string
  color: string
  glyph: string
  /** "Sat 5 Dec 2026 · 19:30", without the time when the source gave none. */
  when: string
  place: string
  mapsUrl: string
  description: string
  sourceName: string
  sourceUrl: string
  /** Text after the source link. */
  sourceNote: string
  fresh: boolean
}

/** The text of the event panel. Everything here comes from the data row. */
export function describeEvent(ev: TellusEvent, months: MonthInfo[]): EventDetail {
  const mo = months[ev.mi]
  const day = Number(ev.date.split(' ')[1])
  const monthNo = MONTH_ABBR.indexOf(mo.ab)
  const weekday = WEEKDAYS[new Date(mo.y, monthNo, day).getDay()]
  const city = ev.place.split(',')[0]
  let when = `${weekday} ${day} ${mo.full} ${mo.y}`
  if (ev.time) {
    const [h, m] = ev.time.split(':')
    when += ` · ${pad(+h)}:${pad(+m)}`
  }
  const lists = ev.cin ? (ev.kind === 1 ? ' Screenings are listed below.' : ' Shows are listed below.') : ''
  const series = !ev.cin && ev.series ? ` Repeats ${ev.cad}: ${ev.series} dates, next shown here, last ${ev.last}.` : ''
  return {
    title: ev.title,
    category: GROUPS[ev.grp].label,
    color: ev.color,
    glyph: ev.glyph,
    when,
    place: ev.place,
    mapsUrl: mapsUrl(ev),
    description:
      (ev.venue ? `At ${ev.venue}, ${city}.` : `In ${city}.`) + lists + series + (ev.approx ? ' Approximate location (town level).' : ''),
    sourceName: ev.src ? (ev.mapLink ? 'Venue on Google Maps' : (SOURCE_NAMES[ev.src] ?? ev.src)) : '',
    sourceUrl: ev.srcUrl ?? '',
    sourceNote: ev.src && ev.mapLink ? ' · no event page found' : '',
    fresh: !!ev.fresh,
  }
}

export interface Performance {
  when: string
  venue: string
  href: string
  what: string
  where: string
  calendarLabel: string
  shareLabel: string
  row: DateRow
}

/** How one row of the dates list reads: cinemas list films under a venue, everything else lists venues under the show. */
export function describePerformance(ev: TellusEvent, r: DateRow): Performance {
  const [y, m, d] = r[0].split('-').map(Number)
  const times = r[2].split(',').filter((x) => x !== '00:00')
  const when = `${WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${d} ${MONTH_ABBR[m - 1]} ${y}${times.length ? ' · ' + times.join(', ') : ''}`
  const what = ev.cin ? r[1] : ev.title
  const where = ev.cin ? (ev.venue ?? '') : (r[1] ?? '')
  const label = what + ', ' + when + (where ? ', ' + where : '')
  return {
    when: ev.cin ? r[1] : when,
    venue: ev.cin ? when : r[1] || ev.place,
    href: r[4] || '',
    what,
    where,
    calendarLabel: 'Add to calendar: ' + label,
    shareLabel: 'Share: ' + label,
    row: r,
  }
}

/** The text shared for one performance. */
export function performanceShare(p: Performance): { text: string; url: string } {
  return { text: p.what + ' · ' + (p.where ? p.where + ' · ' : '') + p.when, url: p.row[4] || '' }
}

/** The text shared for an event with no list of dates. */
export function eventShare(ev: TellusEvent, months: MonthInfo[]): string {
  const mo = months[ev.mi]
  const day = Number(ev.date.split(' ')[1])
  const weekday = WEEKDAYS[new Date(mo.y, MONTH_ABBR.indexOf(mo.ab), day).getDay()]
  return `${ev.title} · ${ev.place} · ${weekday} ${day} ${mo.full}`
}

/** A calendar file for all the showtimes of one venue-date. `now` is the stamp, passed in so tests can fix it. */
export function performanceIcs(ev: TellusEvent, index: number, p: Performance, now = new Date()): string {
  const r = p.row
  const [y, m, d] = r[0].split('-').map(Number)
  const location = icsText(p.where ? p.where + ', ' + ev.place : ev.place)
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tellus//EN']
  r[2].split(',').forEach((tm, k) => {
    if (tm === '00:00') {
      lines.push(
        'BEGIN:VEVENT', `UID:tellus-${index}-${r[0]}-${k}@tellus`, 'DTSTAMP:' + icsStamp(now),
        'DTSTART;VALUE=DATE:' + icsDate(new Date(y, m - 1, d)), 'DTEND;VALUE=DATE:' + icsDate(new Date(y, m - 1, d + 1)),
        'SUMMARY:' + icsText(p.what), 'LOCATION:' + location,
      )
    } else {
      const [h, mi] = tm.split(':').map(Number)
      lines.push(
        'BEGIN:VEVENT', `UID:tellus-${index}-${r[0]}-${tm}-${k}@tellus`, 'DTSTAMP:' + icsStamp(now),
        'DTSTART:' + icsStamp(new Date(y, m - 1, d, h, mi)), 'DTEND:' + icsStamp(new Date(y, m - 1, d, h, mi + (r[3] || 120))),
        'SUMMARY:' + icsText(p.what), 'LOCATION:' + location,
      )
    }
    if (r[4]) lines.push('URL:' + r[4])
    lines.push('END:VEVENT')
  })
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

/** A calendar file for an event with no list of dates: two hours from its start time, or the whole day with no time. */
export function eventIcs(ev: TellusEvent, index: number, months: MonthInfo[], now = new Date()): string {
  const mo = months[ev.mi]
  const day = Number(ev.date.split(' ')[1])
  const monthNo = MONTH_ABBR.indexOf(mo.ab)
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Tellus//EN', 'BEGIN:VEVENT', `UID:tellus-${index}@tellus`, 'DTSTAMP:' + icsStamp(now)]
  if (ev.time) {
    const [h, mi] = ev.time.split(':').map(Number)
    lines.push('DTSTART:' + icsStamp(new Date(mo.y, monthNo, day, h, mi)), 'DTEND:' + icsStamp(new Date(mo.y, monthNo, day, h + 2, mi)))
  } else {
    lines.push('DTSTART;VALUE=DATE:' + icsDate(new Date(mo.y, monthNo, day)), 'DTEND;VALUE=DATE:' + icsDate(new Date(mo.y, monthNo, day + 1)))
  }
  lines.push('SUMMARY:' + icsText(ev.title), 'LOCATION:' + icsText(ev.venue ? ev.venue + ', ' + ev.place : ev.place))
  if (ev.srcUrl) lines.push('URL:' + ev.srcUrl)
  lines.push('END:VEVENT', 'END:VCALENDAR')
  return lines.join('\r\n')
}
