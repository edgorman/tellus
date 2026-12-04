import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from 'react'
import { eventSheetHeight, type Chip, type CountryChip, type ListModel } from '../lib/sheet'
import type { Suggestion } from '../lib/search'
import { ChipRow, SubChip, TopicChip } from './ChipRow'
import { BackSmall, Close, Glyph, Search } from './icons'

interface Props {
  ref?: Ref<HTMLDivElement>
  /** The search text, and what happens with it. */
  query: string
  placeholder: string
  onQuery: (text: string) => void
  onSubmit: () => void
  suggestions: Suggestion[]
  onSuggestion: (s: Suggestion) => void

  /** The title shown above the list; null shows the world view's line instead. */
  heading: string
  headingOpacity: number
  list: ListModel
  worldChips: CountryChip[] | null
  onCountry: (k: number) => void
  onChip: (chip: Chip) => void
  onRow: (i: number) => void
  selected: number | null
  crumb: { title: string; go: () => void } | null

  /** The event panel, when an event is selected: shown in place of the list. */
  detail: ReactNode

  half: boolean
  barPx: number | null
  keyboard: number
  /** Height of the whole viewport, for the sheet's largest size. */
  viewportH: number
  canClose: boolean
  onClose: () => void
  onResize: (px: number) => void
  onCollapse: () => void
  onToggle: () => void
}

const MIN_OPEN = 170
/** Height of the grip row, and the room kept under an event's buttons. */
const GRIP_H = 28
const BELOW_BUTTONS = 8

/** The bottom sheet: search, then suggestions, the world's busiest countries, a place's events, or one event. */
export function Dock({ ref, ...p }: Props) {
  const hasSug = p.suggestions.length > 0
  const detailOn = p.detail !== null && !hasSug
  const barPx = p.barPx !== null && !hasSug ? p.barPx : null
  const halfOn = (p.half || p.barPx !== null) && !hasSug
  const listOn = halfOn && !detailOn
  const worldOn = !hasSug && p.worldChips !== null

  const sheet = useRef<HTMLDivElement>(null)
  const searchRow = useRef<HTMLDivElement>(null)
  const grip = useSheetDrag(p, sheet, searchRow)
  const eventNeed = useEventNeed(sheet, searchRow, detailOn)
  // Dragging sets the height; otherwise an open event gets enough to show its buttons, and the list a third of the screen.
  const height =
    barPx !== null
      ? barPx + 'px'
      : halfOn
        ? eventNeed !== null && detailOn ? eventSheetHeight(eventNeed, p.viewportH - p.keyboard) + 'px' : 'clamp(240px,33.3vh,400px)'
        : 'auto'

  return (
    <div className="tl-dock" ref={ref} style={{ bottom: p.keyboard }}>
      <div className="tl-dockin">
        <section className="tl-sheet" ref={sheet} style={{ height }}>
          {hasSug && (
            <div className="tl-sug tl-rise" role="listbox" aria-label="Suggestions">
              {p.suggestions.map((s) => (
                <button type="button" role="option" aria-selected={false} key={s.label + s.hint} onClick={() => p.onSuggestion(s)}>
                  <span>{s.label}</span>
                  <small>{s.hint}</small>
                </button>
              ))}
            </div>
          )}
          {!hasSug && (
            <div className="tl-scroll">
              <div
                className="tl-gripzone"
                onPointerDown={grip.down}
                onPointerMove={grip.move}
                onPointerUp={grip.up}
                onPointerCancel={grip.up}
              >
                <div
                  className="tl-grip"
                  data-grip="1"
                  role="button"
                  tabIndex={0}
                  aria-label={halfOn ? 'Drag to resize, tap to collapse' : 'Drag to resize, tap to expand'}
                  onKeyDown={grip.key}
                >
                  <span />
                </div>
                {!detailOn && (
                  <div className="tl-head">
                    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
                      {p.crumb && (
                        <button type="button" className="tl-crumb" aria-label={'Zoom out to ' + p.crumb.title} onClick={p.crumb.go}>
                          <BackSmall />
                          <span>{p.crumb.title}</span>
                        </button>
                      )}
                      <h2 style={{ opacity: p.headingOpacity }}>{p.heading}</h2>
                      {p.list.sub && <span className="tl-sub">{p.list.sub}</span>}
                    </div>
                    {p.canClose && (
                      <button type="button" className="tl-x" aria-label="Close panel" onClick={p.onClose}>
                        <Close />
                      </button>
                    )}
                  </div>
                )}
              </div>
              {worldOn && (
                <ChipRow padding="0 16px 12px" label="Busiest countries">
                  {p.worldChips!.map((c) => (
                    <button type="button" className="tl-chip tl-country" key={c.k} onClick={() => p.onCountry(c.k)}>
                      <span>{c.name}</span>
                      <b>{c.n}</b>
                    </button>
                  ))}
                </ChipRow>
              )}
              {detailOn && p.detail}
              {listOn && (
                <div className="tl-list">
                  {p.list.catChips.length > 0 && (
                    <ChipRow padding="12px 16px 4px" label="Topics">
                      {p.list.catChips.map((c) => (
                        <TopicChip chip={c} key={c.key} onPress={p.onChip} />
                      ))}
                    </ChipRow>
                  )}
                  {p.list.subChips.length > 0 && (
                    <ChipRow padding="4px 16px 4px" label="Kinds of event">
                      {p.list.subChips.map((c) => (
                        <SubChip chip={c} key={c.key} onPress={p.onChip} />
                      ))}
                    </ChipRow>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', padding: '4px 0 8px' }}>
                    {p.list.rows.map((r, k) =>
                      r.type === 'head' ? (
                        <h3 key={'h' + k}>{r.text}</h3>
                      ) : (
                        <button
                          type="button"
                          className="tl-row row"
                          key={r.i}
                          onClick={() => p.onRow(r.i)}
                          style={{ background: p.selected === r.i ? 'rgba(94,234,212,0.10)' : 'transparent' }}
                        >
                          <span className="glyph" style={{ background: r.color }}>
                            <Glyph d={r.glyph} />
                          </span>
                          <span className="text">
                            <b>{r.title}</b>
                            <span>{r.sub}</span>
                          </span>
                          {r.fresh && <span className="tl-new">New</span>}
                        </button>
                      ),
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
          <div className="tl-search" ref={searchRow} style={{ background: listOn ? '#080D13' : 'transparent' }}>
            <form
              className="tl-glow"
              onSubmit={(e: FormEvent) => {
                e.preventDefault()
                p.onSubmit()
              }}
            >
              <Search />
              <label htmlFor="tl-search-input" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>
                Search a place or ask about events
              </label>
              <input
                id="tl-search-input"
                type="text"
                autoComplete="off"
                value={p.query}
                placeholder={p.placeholder}
                onChange={(e) => p.onQuery(e.target.value)}
              />
            </form>
          </div>
        </section>
      </div>
    </div>
  )
}

/** What the sheet needs to show the open event down to its buttons above the search bar; null with no event or no layout. */
function useEventNeed(sheet: { current: HTMLDivElement | null }, searchRow: { current: HTMLDivElement | null }, on: boolean) {
  const [need, setNeed] = useState<number | null>(null)
  useLayoutEffect(() => {
    const lead = on ? sheet.current?.querySelector<HTMLElement>('.tl-lead') : null
    if (!lead) return
    // The text wraps differently with the screen's width and once the fonts load, so follow the lead's own size.
    const measure = () => setNeed(lead.offsetHeight > 0 ? GRIP_H + lead.offsetHeight + BELOW_BUTTONS + (searchRow.current?.offsetHeight || 76) : null)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(lead)
    return () => ro.disconnect()
  }, [on, sheet, searchRow])
  return on ? need : null
}

/**
 * Resizing the sheet: drag the header (a quick flick keeps going), tap the grip to expand or collapse, or use the
 * arrow keys on it.
 */
function useSheetDrag(p: Omit<Props, 'ref'>, sheet: { current: HTMLDivElement | null }, searchRow: { current: HTMLDivElement | null }) {
  const latest = useRef(p)
  useEffect(() => {
    latest.current = p
  })
  const gesture = useRef<{ y: number; h: number; moved: boolean; onGrip: boolean; ly: number; lt: number; v: number } | null>(null)
  const fling = useRef(0)
  useEffect(() => () => cancelAnimationFrame(fling.current), [])

  const bounds = () => {
    const minH = GRIP_H + (searchRow.current?.offsetHeight || 76)
    const maxH = Math.max(220, latest.current.viewportH - 90)
    return { minH, maxH }
  }

  return {
    down(e: PointerEvent<HTMLDivElement>) {
      const target = e.target as HTMLElement
      if (target.closest('button,input,a')) return
      cancelAnimationFrame(fling.current)
      gesture.current = {
        y: e.clientY, h: sheet.current?.getBoundingClientRect().height ?? 0, moved: false, onGrip: !!target.closest('[data-grip]'),
        ly: e.clientY, lt: performance.now(), v: 0,
      }
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // Nothing to capture.
      }
    },
    move(e: PointerEvent<HTMLDivElement>) {
      const g = gesture.current
      if (!g) return
      const dy = g.y - e.clientY
      if (!g.moved && Math.abs(dy) < 5) return
      g.moved = true
      const now = performance.now()
      const dt = now - g.lt
      if (dt > 0) {
        g.v = 0.5 * g.v + 0.5 * ((g.ly - e.clientY) / dt)
        g.ly = e.clientY
        g.lt = now
      }
      const b = bounds()
      latest.current.onResize(Math.round(Math.max(b.minH, Math.min(b.maxH, g.h + dy))))
    },
    up() {
      const g = gesture.current
      gesture.current = null
      if (!g) return
      const cur = latest.current
      if (!g.moved) {
        if (g.onGrip) cur.onToggle()
        return
      }
      if (cur.barPx !== null && performance.now() - g.lt < 90 && Math.abs(g.v) > 0.35) {
        let h = cur.barPx
        let v = Math.max(-3, Math.min(3, g.v))
        let last = performance.now()
        const b = bounds()
        const step = (now: number) => {
          const d = Math.min(32, now - last)
          last = now
          h += v * d
          v *= Math.exp(-d / 150)
          let end = false
          if (h <= b.minH) {
            h = b.minH
            end = true
          } else if (h >= b.maxH) {
            h = b.maxH
            end = true
          }
          if (end || Math.abs(v) < 0.03) {
            if (h < MIN_OPEN) latest.current.onCollapse()
            else latest.current.onResize(Math.round(h))
            return
          }
          latest.current.onResize(Math.round(h))
          fling.current = requestAnimationFrame(step)
        }
        fling.current = requestAnimationFrame(step)
        return
      }
      if (cur.barPx !== null && cur.barPx < MIN_OPEN) cur.onCollapse()
    },
    key(e: KeyboardEvent<HTMLDivElement>) {
      const cur = latest.current
      const height = cur.barPx !== null ? cur.barPx : Math.round(sheet.current?.getBoundingClientRect().height ?? 0)
      if (e.key === 'ArrowUp') cur.onResize(Math.min(bounds().maxH, height + 48))
      else if (e.key === 'ArrowDown') {
        if (height - 48 < MIN_OPEN) cur.onCollapse()
        else cur.onResize(height - 48)
      } else if (e.key === 'Enter' || e.key === ' ') cur.onToggle()
      else return
      e.preventDefault()
    },
  }
}
