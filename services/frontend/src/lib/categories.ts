// Topic families (the first row of chips) and the groups inside them (the second row).
// Each has a colour and a 24x24 stroke glyph used on markers, chips and rows.

export type FamKey = 'arts' | 'fest' | 'sport' | 'learn' | 'civic' | 'alerts'

export type GroupKey =
  | 'music' | 'theatre' | 'film' | 'art' | 'books' | 'festivals' | 'markets' | 'food' | 'family'
  | 'sport' | 'nature' | 'history' | 'science' | 'civic' | 'transport' | 'nightlife' | 'wellness'
  | 'tours' | 'alerts'

export interface Family {
  key: FamKey
  label: string
  color: string
  glyph: string
}

export interface Group {
  key: GroupKey
  label: string
  fam: FamKey
  color: string
  glyph: string
  /** A regular expression source: a search for any of these words means this group. */
  kw: string
}

export const FAMILIES: Record<FamKey, Family> = {
  arts: { key: 'arts', label: 'Arts & culture', color: '#C792FF', glyph: 'M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0a3 3 0 0 1 6 0z' },
  fest: { key: 'fest', label: 'Festivals & food', color: '#FFB454', glyph: 'M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5L9 9M15 15l2.5 2.5M17.5 6.5L15 9M9 15l-2.5 2.5' },
  sport: { key: 'sport', label: 'Sport & outdoors', color: '#3DDC97', glyph: 'M12 3a9 9 0 1 0 .01 0zM5.6 5.6c3.5 3 3.5 9.8 0 12.8M18.4 5.6c-3.5 3-3.5 9.8 0 12.8' },
  learn: { key: 'learn', label: 'History & science', color: '#5BB4FF', glyph: 'M7 3h10M7 21h10M8 3v4l4 5-4 5v4M16 3v4l-4 5 4 5v4' },
  civic: { key: 'civic', label: 'Civic & travel', color: '#A9B8C9', glyph: 'M3 10l9-6 9 6M5 20h14M7 20v-8M12 20v-8M17 20v-8' },
  alerts: { key: 'alerts', label: 'Alerts', color: '#FF5A4D', glyph: 'M12 4 3 19.5h18zM12 10v4.5M12 17v.01' }
}

export const GROUPS: Record<GroupKey, Group> = {
  music: { key: 'music', label: 'Music', fam: 'arts', color: '#A78BFA', glyph: 'M9 18V6l10-2v12M9 18a3 3 0 1 1-6 0a3 3 0 0 1 6 0zM19 16a3 3 0 1 1-6 0a3 3 0 0 1 6 0z', kw: 'music|concert|jazz|gig|band|opera|orchestra' },
  theatre: { key: 'theatre', label: 'Theatre', fam: 'arts', color: '#F472B6', glyph: 'M5 5h14v7a7 7 0 0 1-14 0zM9 10v.01M15 10v.01M9 14c1.5 1.5 4.5 1.5 6 0', kw: 'theat|dance|ballet|comedy|stage|musical' },
  film: { key: 'film', label: 'Film', fam: 'arts', color: '#E879F9', glyph: 'M4 6h16v12H4zM8 6v12M16 6v12M4 10h4M4 14h4M16 10h4M16 14h4', kw: 'film|movie|cinema|documentar' },
  art: { key: 'art', label: 'Art', fam: 'arts', color: '#FDA4AF', glyph: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2s0-2 1.5-2h2a4 4 0 0 0 4-4c0-5-4.5-10-9-10zM8 11v.01M12 8v.01M16 11v.01', kw: '\\bart|gallery|exhibit|design|photograph|mural|fashion' },
  books: { key: 'books', label: 'Books & talks', fam: 'arts', color: '#38BDF8', glyph: 'M5 4h13v16H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h11', kw: 'book|talk|lecture|author|poetry|literar|debate' },
  festivals: { key: 'festivals', label: 'Festivals', fam: 'fest', color: '#FACC15', glyph: 'M12 4v4M12 16v4M4 12h4M16 12h4M6.5 6.5L9 9M15 15l2.5 2.5M17.5 6.5L15 9M9 15l-2.5 2.5', kw: 'festival|carnival|parade|lantern|firework|celebrat' },
  markets: { key: 'markets', label: 'Markets', fam: 'fest', color: '#FB923C', glyph: 'M4 9l1-5h14l1 5M4 9a2.5 2.5 0 0 0 5 0a2.5 2.5 0 0 0 6 0a2.5 2.5 0 0 0 5 0M5 12v8h14v-8', kw: 'market|bazaar|fair|flea|antique' },
  food: { key: 'food', label: 'Food & drink', fam: 'fest', color: '#F87171', glyph: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 2-2 6 0 8v10', kw: 'food|drink|wine|beer|coffee|restaurant|\\beat|cheese|chocolate' },
  family: { key: 'family', label: 'Family', fam: 'fest', color: '#2DD4BF', glyph: 'M12 3a9 9 0 1 0 .01 0zM8.5 14c1 2 6 2 7 0M9 9.5v.01M15 9.5v.01', kw: 'family|kid|child|\\bzoos?\\b|toy' },
  sport: { key: 'sport', label: 'Sport', fam: 'sport', color: '#3DDC97', glyph: 'M12 3a9 9 0 1 0 .01 0zM5.6 5.6c3.5 3 3.5 9.8 0 12.8M18.4 5.6c-3.5 3-3.5 9.8 0 12.8', kw: 'sport|run|marathon|race|football|soccer|tennis|rugby|cricket|cycling|swim' },
  nature: { key: 'nature', label: 'Nature', fam: 'sport', color: '#A3E635', glyph: 'M12 21V10M12 10c-4 0-6-3-6-6 4 0 6 2 6 6zM12 13c4 0 6-3 6-6-4 0-6 2-6 6z', kw: 'nature|outdoor|park|garden|hike|walk|bird|trail|wildlife' },
  history: { key: 'history', label: 'History', fam: 'learn', color: '#60A5FA', glyph: 'M7 3h10M7 21h10M8 3v4l4 5-4 5v4M16 3v4l-4 5 4 5v4', kw: 'histor|heritage|museum|ancient|castle|medieval|reenact' },
  science: { key: 'science', label: 'Science & sky', fam: 'learn', color: '#22D3EE', glyph: 'M12 7.5a4.5 4.5 0 1 0 .01 0zM3 16c2 2 10-1 15-6M21 8c-2-2-10 1-15 6', kw: 'scienc|sky|\\bstar|meteor|astronom|eclipse|planetari|tech' },
  civic: { key: 'civic', label: 'Civic', fam: 'civic', color: '#A9B8C9', glyph: 'M3 10l9-6 9 6M5 20h14M7 20v-8M12 20v-8M17 20v-8', kw: 'civic|politic|vote|election|council|strike|labou?r|hearing|consultation' },
  transport: { key: 'transport', label: 'Transport', fam: 'civic', color: '#94A3B8', glyph: 'M6 4h12v12H6zM6 11h12M9 20l-2 2M15 20l2 2M9 14v.01M15 14v.01', kw: 'transport|travel|road|closure|metro|rail|train|tram|flight|ferry|airport' },
  nightlife: { key: 'nightlife', label: 'Nightlife', fam: 'fest', color: '#6366F1', glyph: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z', kw: 'nightlife|club night|\\bdj\\b|disco|pub crawl|karaoke' },
  wellness: { key: 'wellness', label: 'Wellbeing', fam: 'sport', color: '#86EFAC', glyph: 'M12 21c-4-3-8-6-8-10a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 11c0 4-4 7-8 10z', kw: 'yoga|wellbeing|healing|meditat|pilates|fitness' },
  tours: { key: 'tours', label: 'Tours & walks', fam: 'learn', color: '#D6A15C', glyph: 'M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10zM12 8.5v.01M12 11.5v.01', kw: 'walking tour|guided walk|\\btour\\b' },
  alerts: { key: 'alerts', label: 'Alerts', fam: 'alerts', color: '#FF5A4D', glyph: 'M12 4 3 19.5h18zM12 10v4.5M12 17v.01', kw: 'alert|advisor|warning|hazard|wildfire|flood|storm' }
}
