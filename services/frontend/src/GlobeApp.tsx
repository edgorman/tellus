import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { About } from './components/About'
import { Scrubber, SideControls, Toast } from './components/Controls'
import { Dock } from './components/Dock'
import { EventDetail, type DatesView } from './components/EventDetail'
import Globe, { type GlobeHandle } from './components/Globe'
import { Mark } from './components/icons'
import type { FamKey, GroupKey } from './lib/categories'
import { loadDates as fetchDates } from './lib/data'
import {
  describeEvent, describePerformance, eventIcs, eventShare, performanceIcs, performanceShare, type DatesFile, type Performance,
} from './lib/detail'
import { downloadFile, locate, shareOrCopy } from './lib/browser'
import type { ShownEvent } from './lib/features'
import { fitZoom, kmPerPixel, type LatLon, type View } from './lib/geo'
import { keyboardHeight } from './lib/keyboard'
import { eventUrl, linkedEventId, withoutEvent } from './lib/link'
import { contextFor, focusFor, nearestCity, parentFor, spotFocus, townZoom, type Focus, type World } from './lib/places'
import type { RuntimeConfig } from './lib/config'
import type { EventResult } from './lib/eventSearch'
import { interpretQuery, suggest, type Suggestion } from './lib/search'
import { countryChips, listModel, type Chip } from './lib/sheet'
import './globe.css'

const HOME: View = { lon: -8, lat: 30, zoom: 1 }

/** From this width the 560 px sheet leaves the side controls and the date pill (up to 143 px) clear on both sides. */
const WIDE = 880
/** Where the side controls and date pill stay on a wide screen: the height they have over the collapsed sheet. */
const WIDE_BOTTOM = 204

/** Where the globe's centre sits, as a fraction of the screen height: higher while the sheet is open, higher still for an event's taller sheet. */
const tyFor = (half: boolean, event = false) => (half ? (event ? 0.26 : 0.32) : 0.4)

const TIPS = [
  'Plenty going on, somewhere', 'Earth: still hosting events', 'Everywhere is somewhere to be', 'Pick a spot, any spot',
  'Big planet, busy calendar', 'Your next excuse to travel', 'Somewhere, a party is starting', 'Passport not included',
  'Round world, square calendar', 'Tickets sold separately', 'tellus your secrets',
]

interface Ui {
  focus: Focus | null
  half: boolean
  sel: number | null
  filter: FamKey | null
  sub: GroupKey | null
  q: string
  about: boolean
  /** The view once it has been still for 300 ms. */
  settled: View
  /** Chosen month, or -1 for the whole year. */
  mi: number
  scrub: boolean
  datesFor: number
  datesN: number
  barPx: number | null
  toast: string
  me: LatLon | null
  tip: number
  tipOpacity: number
}

const INITIAL: Ui = {
  focus: null, half: false, sel: null, filter: null, sub: null, q: '', about: false, settled: HOME, mi: -1, scrub: false,
  datesFor: -1, datesN: 15, barPx: null, toast: '', me: null, tip: -1, tipOpacity: 0,
}

const merge = (s: Ui, p: Partial<Ui>): Ui => ({ ...s, ...p })

interface Props {
  world: World
  config: RuntimeConfig
  /** Fetches the list of performances; replaced in tests. */
  loadDates?: () => Promise<DatesFile>
}

/** The globe screen: the map, the sheet over it, and the date and place controls. */
export default function GlobeApp({ world, config, loadDates = fetchDates }: Props) {
  const [st, patch] = useReducer(merge, INITIAL)
  const [size, setSize] = useState({ W: 390, H: 844 })
  const [dockH, setDockH] = useState(130)
  const [keyboard, setKeyboard] = useState(0)
  const [typing, setTyping] = useState(false)
  const [mapError, setMapError] = useState('')
  const [dates, setDates] = useState<DatesFile | null>(null)
  const [datesFailed, setDatesFailed] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const dock = useRef<HTMLDivElement>(null)
  const globe = useRef<GlobeHandle>(null)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const { W, H } = size
  const side = Math.min(W, H)

  // Size of the screen, of the sheet, and of the on-screen keyboard. Chrome on Android shrinks the page for the keyboard
  // (`interactive-widget` in index.html), so there the keyboard hides nothing; what is measured is for iOS Safari, which
  // only shrinks the visible area.
  useEffect(() => {
    const el = root.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const measure = () => setSize({ W: el.clientWidth || 390, H: el.clientHeight || 844 })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const el = dock.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setDockH(Math.round(el.getBoundingClientRect().height)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  useEffect(() => {
    const vv = window.visualViewport
    const el = root.current
    if (!vv || !el) return
    const onResize = () => setKeyboard(keyboardHeight(el.getBoundingClientRect().bottom, vv.offsetTop, vv.height))
    vv.addEventListener('resize', onResize)
    vv.addEventListener('scroll', onResize)
    return () => {
      vv.removeEventListener('resize', onResize)
      vv.removeEventListener('scroll', onResize)
    }
  }, [])
  useEffect(() => {
    const on = (e: FocusEvent) => setTyping((e.target as HTMLElement | null)?.tagName === 'INPUT' && e.type === 'focusin')
    document.addEventListener('focusin', on)
    document.addEventListener('focusout', on)
    return () => {
      document.removeEventListener('focusin', on)
      document.removeEventListener('focusout', on)
    }
  }, [])

  // The dates are large, so they come after the globe is up.
  useEffect(() => {
    let live = true
    const t = setTimeout(() => {
      loadDates().then(
        (d) => live && setDates(d),
        () => live && setDatesFailed(true),
      )
    }, 800)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [loadDates])

  // Rotating taglines on the world view: fade out, swap to the next from a shuffled bag, fade in.
  useEffect(() => {
    const bag: number[] = []
    let last = -1
    let swap: ReturnType<typeof setTimeout> | undefined
    const first = setTimeout(() => patch({ tipOpacity: 1 }), 80)
    const every = setInterval(() => {
      patch({ tipOpacity: 0 })
      swap = setTimeout(() => {
        if (!bag.length) {
          const b = TIPS.map((_, i) => i)
          for (let i = b.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1))
            ;[b[i], b[j]] = [b[j], b[i]]
          }
          if (b[b.length - 1] === last) [b[0], b[b.length - 1]] = [b[b.length - 1], b[0]]
          bag.push(...b)
        }
        last = bag.pop()!
        patch({ tip: last, tipOpacity: 1 })
      }, 450)
    }, 15000)
    return () => {
      clearTimeout(first)
      clearInterval(every)
      clearTimeout(swap)
    }
  }, [])

  const say = useCallback((text: string, ms = 3200) => {
    patch({ toast: text })
    clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => patch({ toast: '' }), ms)
  }, [])
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  // The globe's centre rides above the sheet, higher while the sheet is open.
  const ty = tyFor(st.half, st.sel !== null)
  const events = world.events

  // pf is the place the sheet is about: the explicit focus, or the context of the settled view once zoomed in.
  const sv = st.settled
  const pf = useMemo(
    () => st.focus ?? (sv.zoom >= 2.5 ? contextFor(world, sv.lat, sv.lon, sv.zoom, { W, H, ty }) : null),
    [world, st.focus, sv.lat, sv.lon, sv.zoom, W, H, ty],
  )
  const fids = useMemo(() => (pf ? pf.ids.filter((i) => st.mi < 0 || events[i].mi === st.mi) : []), [pf, st.mi, events])

  const shown = useMemo<ShownEvent[]>(() => {
    const focusSet = st.focus ? new Set(pf?.ids) : null
    const inFocus = (i: number) =>
      (!focusSet || focusSet.has(i)) && (!st.filter || events[i].fam === st.filter) && (!st.sub || events[i].grp === st.sub)
    const out: ShownEvent[] = []
    events.forEach((e, i) => {
      if (st.mi >= 0 && e.mi !== st.mi) return
      const lit = inFocus(i)
      if ((st.filter || st.sub) && !lit) return
      out.push({ i, lit })
    })
    return out
  }, [events, pf, st.focus, st.filter, st.sub, st.mi])

  const list = useMemo(() => listModel(world, { pf, fids, mi: st.mi, filter: st.filter, sub: st.sub }), [world, pf, fids, st.mi, st.filter, st.sub])
  const suggestions = useMemo(() => suggest(world, st.q), [world, st.q])
  const wChips = useMemo(() => (pf ? null : countryChips(world, st.mi)), [world, pf, st.mi])

  // `half` is whether the sheet will be open when the flight ends, and `event` whether it will show an event: the state does
  // not show either yet.
  const fly = (lon: number, lat: number, zoom: number, half = st.half, event = st.sel !== null) =>
    globe.current?.flyTo(lon, lat, zoom, tyFor(half, event))
  const here = (): View => globe.current?.view() ?? st.settled

  function setFocus(f: Focus) {
    const half = f.ids.length > 0
    patch({ focus: f, half, sel: null, filter: null, sub: null, q: '' })
    if (f.lon !== undefined && f.lat !== undefined && f.zoom !== undefined) fly(f.lon, f.lat, f.zoom, half, false)
  }
  function goHome() {
    patch({ focus: null, half: false, sel: null, filter: null, sub: null, q: '', settled: HOME })
    fly(HOME.lon, HOME.lat, HOME.zoom, false)
  }
  function selectEvent(i: number) {
    const ev = events[i]
    const f = st.focus
    const pick = { sel: i, half: true, mi: st.mi < 0 ? -1 : ev.mi }
    if (f && (f.kind === 'view' || f.ids.includes(i))) patch(pick)
    else {
      const ci = nearestCity(world, ev.lat, ev.lon, 250)
      const nf: Focus = ci >= 0 ? focusFor(world, 'city', ci) : { id: 'ev:' + i, kind: 'note', title: ev.place, sub: ev.title, ids: [i] }
      patch({ ...pick, focus: nf, filter: null, sub: null })
    }
    fly(ev.lon, ev.lat, Math.max(here().zoom, 90), true, true)
  }
  // A tap on the count marker for the events at one spot: the sheet lists them, and the globe flies in if it is further
  // out. A topic filter stays, so the list matches the count on the marker.
  function selectSpot(key: string) {
    const f = spotFocus(world, key)
    if (!f) return
    patch({ focus: f, half: true, sel: null, q: '' })
    fly(f.lon!, f.lat!, Math.max(here().zoom, 90), true, false)
  }
  // A shared link, "/?event=<id>", opens that event once and flies to it. The address then goes back to plain, so a reload
  // doesn't repeat it and a copied address doesn't point at an event that is no longer open.
  const arrived = useRef(false)
  useEffect(() => {
    if (arrived.current) return
    arrived.current = true
    const id = linkedEventId(window.location.search)
    if (!id) return
    window.history.replaceState(window.history.state, '', withoutEvent(window.location.href))
    const i = events.findIndex((e) => e.id === id)
    if (i >= 0) selectEvent(i)
    else say('That event isn’t on Tellus any more. It may have ended or been taken down.', 6000)
  })
  // A tap on the globe: open the nearest city if one is close to the tap, otherwise collapse the sheet.
  function tapAt(at: LatLon, zoom: number) {
    const ci = nearestCity(world, at.lat, at.lon, Math.max(40, kmPerPixel(zoom, side) * 34))
    if (ci >= 0) {
      const f = focusFor(world, 'city', ci)
      f.zoom = Math.min(250, Math.max(12, zoom * 2.5))
      setFocus(f)
    } else patch({ half: false, sel: null })
  }
  // A town from the search: fly to it with the sheet open, and the sheet then names the place the globe settles on.
  function goToTown(i: number) {
    const t = world.towns[i]
    if (!t) return
    patch({ focus: null, half: true, sel: null, filter: null, sub: null, q: '' })
    fly(t[2], t[1], townZoom(t[3]), true, false)
  }
  // Events found by title, venue or place: one opens like a tap on its pin, those at one spot like a tap on their marker, and
  // the rest are listed, framed if they fit in one view and otherwise seen from further out. A topic filter doesn't carry over.
  function showFound(r: EventResult) {
    patch({ q: '', filter: null, sub: null })
    if (r.type === 'event') selectEvent(r.i)
    else if (r.type === 'spot') selectSpot(r.key)
    else if (r.extent) setFocus({ ...r.focus, lon: r.extent.lon, lat: r.extent.lat, zoom: fitZoom(r.extent, { W, H }) })
    else {
      setFocus(r.focus)
      const v = here()
      fly(v.lon, v.lat, Math.min(v.zoom, 1.4), true, false)
    }
  }
  function runQuery(text: string) {
    const r = interpretQuery(world, text)
    if (!r) return
    patch({ q: '' })
    const v = here()
    switch (r.type) {
      case 'home':
        goHome()
        break
      case 'focus':
        setFocus(r.zoom ? { ...r.focus, zoom: r.zoom } : r.focus)
        break
      case 'town':
        goToTown(r.i)
        break
      case 'showAll':
        setFocus(r.focus)
        fly(v.lon, v.lat, Math.min(v.zoom, 1.4), r.focus.ids.length > 0, false)
        break
      case 'note':
        setFocus(r.focus)
        break
      case 'event':
      case 'spot':
      case 'events':
        showFound(r)
        break
      case 'zoom':
        fly(v.lon, v.lat, r.to === 'street' ? 12000 : r.to === 'out' ? 1 : Math.min(20000, v.zoom * 6))
        break
    }
  }
  function pickSuggestion(s: Suggestion) {
    if (s.run.type === 'query') runQuery(s.run.text)
    else if (s.run.type === 'town') goToTown(s.run.i)
    else if (s.run.type === 'result') showFound(s.run.result)
    else setFocus(focusFor(world, s.run.type, s.run.i))
  }
  async function zoomToMe() {
    if (st.me) {
      fly(st.me.lon, st.me.lat, 90)
      return
    }
    say('Finding your location…')
    const where = await locate()
    if (where === 'unavailable') say('Location isn’t available on this device.')
    else if (where === 'denied') say('Couldn’t get your location. Allow location access and try again.')
    else {
      clearTimeout(toastTimer.current)
      patch({ me: where, toast: '' })
      fly(where.lon, where.lat, 90)
    }
  }
  function applyChip(chip: Chip) {
    patch({ filter: chip.patch.filter === undefined ? st.filter : chip.patch.filter, sub: chip.patch.sub === undefined ? st.sub : chip.patch.sub })
  }
  const collapse = () => patch({ barPx: null, half: false })
  function closeSheet() {
    patch({ barPx: null, focus: null, sel: null, half: false, filter: null, sub: null })
  }

  // The breadcrumb: the next place up from this one.
  let crumb: { title: string; go: () => void } | null = null
  if (pf?.parent) {
    const par = pf.parent
    crumb = {
      title: par.title,
      go: () => {
        patch({ focus: null, sel: null, filter: null, sub: null, q: '' })
        fly(par.lon, par.lat, par.zoom, st.half, false)
      },
    }
  } else if (pf && (pf.kind === 'city' || pf.kind === 'country' || pf.kind === 'region')) {
    const parent = parentFor(world, pf)
    crumb = { title: parent ? parent.title : 'World', go: () => (parent ? setFocus(parent) : goHome()) }
  }

  // The selected event's panel.
  const hasSug = suggestions.length > 0
  let detail: ReactNode = null
  if (st.sel !== null && !hasSug) {
    const i = st.sel
    const ev = events[i]
    const info = describeEvent(ev, world.months)
    const perf = (ev.hasD && ev.datesId !== undefined && dates?.[ev.datesId]) || []
    const loading = !!ev.hasD && !dates
    const nShow = st.datesFor === i ? st.datesN : 15
    const kind = ev.kind === 1 ? 'Screenings' : 'Shows'
    const view: DatesView = {
      head: loading
        ? datesFailed ? 'Dates unavailable right now' : 'Loading dates…'
        : perf.length ? (ev.cin ? kind + ' · ' + perf.length + ' listings' : perf.length + ' dates') : '',
      rows: perf.slice(0, nShow).map((r) => describePerformance(ev, r)),
      more: Math.max(0, perf.length - nShow),
    }
    // Both Share buttons bring people back here, to this event, on whichever site they were shared from.
    const link = eventUrl(window.location.origin, ev.id)
    const outcome = (o: Awaited<ReturnType<typeof shareOrCopy>>) => {
      if (o === 'copied') say('Copied to clipboard')
      else if (o === 'failed') say('Couldn’t copy')
      else if (o === 'unavailable') say('Sharing isn’t available here')
    }
    detail = (
      <EventDetail
        detail={info}
        dates={view}
        backLabel={pf ? pf.title || 'In this view' : 'Back'}
        onBack={() => patch({ sel: null })}
        onClose={closeSheet}
        onAddToCalendar={() => say(downloadFile('event.ics', eventIcs(ev, i, world.months)) ? 'Calendar file downloaded' : 'Couldn’t create the calendar file')}
        onShare={() => void shareOrCopy({ title: ev.title, text: eventShare(ev, world.months), url: link }).then(outcome)}
        onPerformanceCalendar={(p: Performance) =>
          say(downloadFile('event-' + p.row[0] + '.ics', performanceIcs(ev, i, p)) ? 'Calendar file downloaded' : 'Couldn’t create the calendar file')
        }
        onPerformanceShare={(p: Performance) => void shareOrCopy({ title: p.what, text: performanceShare(p), url: link }).then(outcome)}
        onShowMore={() => patch({ datesFor: i, datesN: nShow + 25 })}
      />
    )
  }

  // Side controls ride just above the sheet, and hide when the sheet leaves no room for them; on a wide screen they stay put.
  const room = H - 56 - 78
  const wide = W >= WIDE
  const fits = wide || dockH + 10 <= room
  const toastBottom = Math.max(10, Math.min(dockH + 10 + keyboard, room))
  const controlsBottom = wide ? Math.min(WIDE_BOTTOM + keyboard, room) : toastBottom
  // Mapbox's logo and attribution sit beside the side controls. Its terms keep them visible, so they ride the sheet even when the controls hide.
  const creditBottom = fits ? controlsBottom : Math.min(dockH + 10 + keyboard, H - 80)

  const spin = !st.focus && st.sel === null && !st.half && !st.about && !st.scrub && !keyboard && !typing && !st.q
  const heading = list.title ?? (st.tip < 0 ? 'Find your next event' : TIPS[st.tip])
  const canClose = !hasSug && !!(st.focus || st.sel !== null || st.half || st.barPx !== null)

  return (
    <div className="tl-root" ref={root} style={{ '--tl-credit-bottom': creditBottom + 'px' } as CSSProperties}>
      {mapError ? (
        <div className="tl-unavailable">
          <h1>The map couldn’t load</h1>
          <p>{mapError}</p>
        </div>
      ) : (
        <Globe
          ref={globe}
          token={config.mapboxAccessToken ?? ''}
          events={events}
          cities={world.cities}
          towns={world.towns}
          shown={shown}
          selected={st.sel}
          me={st.me}
          ty={ty}
          spin={spin}
          onSettle={(v) => patch({ settled: v })}
          onEvent={selectEvent}
          onSpot={selectSpot}
          onTap={tapAt}
          onError={setMapError}
        />
      )}

      <button type="button" className="tl-brand" aria-label={'About ' + config.siteName} onClick={() => patch({ about: true })}>
        <Mark />
        <span className="tl-wordmark">{config.siteName}</span>
      </button>

      <SideControls bottom={controlsBottom} visible={fits} located={!!st.me} onWorld={goHome} onLocate={() => void zoomToMe()} />
      <Scrubber
        months={world.months}
        mi={st.mi}
        open={st.scrub}
        bottom={controlsBottom}
        visible={fits}
        onSelect={(mi) => patch({ mi, sel: null })}
        onOpenChange={(scrub) => patch({ scrub })}
      />
      <Toast text={st.toast} bottom={toastBottom} />

      <Dock
        ref={dock}
        query={st.q}
        placeholder={pf ? 'Search another place or event…' : 'Search a place or event…'}
        onQuery={(q) => patch({ q })}
        onSubmit={() => runQuery(st.q)}
        suggestions={suggestions}
        onSuggestion={pickSuggestion}
        heading={heading}
        headingOpacity={list.title === null ? st.tipOpacity : 1}
        list={list}
        worldChips={wChips}
        onCountry={(k) => setFocus(focusFor(world, 'country', k))}
        onChip={applyChip}
        onRow={selectEvent}
        selected={st.sel}
        crumb={crumb}
        detail={detail}
        half={st.half}
        barPx={st.barPx}
        keyboard={keyboard}
        viewportH={H}
        canClose={canClose}
        onClose={closeSheet}
        onResize={(px) => patch({ barPx: px, half: true })}
        onCollapse={collapse}
        onToggle={() => (st.barPx !== null || st.half ? collapse() : patch({ half: true }))}
      />

      {st.about && <About version={config.version} githubRepo={config.githubRepo} onClose={() => patch({ about: false })} />}
    </div>
  )
}
