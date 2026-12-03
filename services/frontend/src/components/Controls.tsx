import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type WheelEvent } from 'react'
import type { MonthInfo } from '../lib/events'
import { Locate, WorldIcon } from './icons'

interface SideProps {
  bottom: number
  visible: boolean
  located: boolean
  onWorld: () => void
  onLocate: () => void
}

/** The two round buttons on the left, just above the sheet: zoom out to the world, and zoom to my location. */
export function SideControls({ bottom, visible, located, onWorld, onLocate }: SideProps) {
  return (
    <div className="tl-side" style={{ bottom, opacity: visible ? 1 : 0, pointerEvents: visible ? 'auto' : 'none' }}>
      <button type="button" className="tl-round" aria-label="Zoom out to the whole world" onClick={onWorld}>
        <WorldIcon />
      </button>
      <button
        type="button"
        className="tl-round"
        aria-label="Zoom to my location"
        onClick={onLocate}
        style={{ borderColor: located ? '#4DA3FF' : '#2A3B4A', color: located ? '#4DA3FF' : '#E8EEF3' }}
      >
        <Locate />
      </button>
    </div>
  )
}

export function Toast({ text, bottom }: { text: string; bottom: number }) {
  if (!text) return null
  return (
    <div className="tl-toast-wrap" style={{ bottom: bottom + 88 }}>
      <div role="status" className="tl-toast tl-rise">
        {text}
      </div>
    </div>
  )
}

interface ScrubProps {
  months: MonthInfo[]
  /** Chosen month, or -1 for the whole year. */
  mi: number
  open: boolean
  bottom: number
  visible: boolean
  onSelect: (mi: number) => void
  onOpenChange: (open: boolean) => void
}

const IDLE_MS = 4000

/** The date control: a pill that opens a Year / Month switch and a vertical month scrubber, which closes itself after 4 s idle. */
export function Scrubber({ months, mi, open, bottom, visible, onSelect, onOpenChange }: ScrubProps) {
  const byMonth = mi >= 0
  const lastMi = useRef(0)
  const dragging = useRef(false)
  const lastWheel = useRef(0)
  const [touch, setTouch] = useState(0)
  const hold = () => setTouch((n) => n + 1)

  const label = (m: MonthInfo) => (m.y > months[0].y ? m.ab + ' ’' + String(m.y).slice(2) : m.ab)
  const yy = (m: MonthInfo) => String(m.y).slice(2)
  const monthFull = byMonth ? months[mi].full + ' ' + months[mi].y : 'Next 12 months'
  const pillText = byMonth ? label(months[mi]) : months[0].ab + ' ’' + yy(months[0]) + ' – ' + label(months[11])

  // Closes itself when idle, and when anything outside it is pressed.
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(() => {
      if (!dragging.current) onOpenChange(false)
    }, IDLE_MS)
    const outside = (e: Event) => {
      const el = e.target as Element | null
      if (el?.closest?.('#scrub, #scrub-pill, #scrub-mode')) return
      onOpenChange(false)
    }
    document.addEventListener('pointerdown', outside, true)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('pointerdown', outside, true)
    }
  }, [open, touch, onOpenChange])

  const setIdx = (k: number) => {
    k = Math.max(0, Math.min(11, k))
    if (k === mi) return
    lastMi.current = k
    onSelect(k)
    try {
      navigator.vibrate?.(6)
    } catch {
      // No haptics here.
    }
  }
  const idxAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return Math.round((((e.clientY - r.top) - 16) / Math.max(1, r.height - 32)) * 11)
  }
  const pos = (k: number) => `calc(16px + (100% - 32px) * ${(k / 11).toFixed(4)})`
  const segment = (on: boolean) => ({ background: on ? '#5EEAD4' : 'transparent', color: on ? '#06201C' : '#C9D6E0' })
  const keys: Record<string, number> = { ArrowUp: mi - 1, ArrowLeft: mi - 1, ArrowDown: mi + 1, ArrowRight: mi + 1, Home: 0, End: 11 }
  const onKey = (e: KeyboardEvent) => {
    if (e.key in keys) {
      setIdx(keys[e.key])
      e.preventDefault()
    }
    if (e.key === 'Escape') onOpenChange(false)
    else if (open) hold()
  }
  const ctl = { opacity: visible ? 1 : 0, pointerEvents: visible ? ('auto' as const) : ('none' as const) }

  return (
    <>
      <button
        type="button"
        id="scrub-pill"
        className="tl-pill"
        aria-label={'Dates: ' + monthFull + '. Tap to change'}
        aria-expanded={open}
        onClick={() => (open ? onOpenChange(false) : (onOpenChange(true), hold()))}
        onKeyDown={onKey}
        style={{
          bottom, ...ctl,
          borderColor: open ? '#5EEAD4' : '#2A3B4A',
          background: open ? '#5EEAD4' : 'rgba(14,21,28,0.78)',
          color: open ? '#06201C' : '#E8EEF3',
        }}
      >
        {pillText}
      </button>
      <div id="scrub-mode" className="tl-mode" role="group" aria-label="Date range" style={{ bottom: bottom + 44, opacity: open ? 1 : 0, pointerEvents: open ? 'auto' : 'none' }}>
        <button
          type="button"
          aria-pressed={!byMonth}
          style={segment(!byMonth)}
          onClick={() => {
            hold()
            if (byMonth) lastMi.current = mi
            onSelect(-1)
          }}
        >
          Year
        </button>
        <button
          type="button"
          aria-pressed={byMonth}
          style={segment(byMonth)}
          onClick={() => {
            hold()
            onSelect(lastMi.current)
          }}
        >
          Month
        </button>
      </div>
      <div
        id="scrub"
        className="tl-scrub"
        role="slider"
        tabIndex={open ? 0 : -1}
        aria-orientation="vertical"
        aria-label="Month"
        aria-valuemin={0}
        aria-valuemax={11}
        aria-valuenow={Math.max(0, mi)}
        aria-valuetext={monthFull}
        style={{ bottom: bottom + 86, pointerEvents: open ? 'auto' : 'none' }}
        onPointerDown={(e) => {
          dragging.current = true
          try {
            e.currentTarget.setPointerCapture(e.pointerId)
          } catch {
            // Nothing to capture.
          }
          setIdx(idxAt(e))
        }}
        onPointerMove={(e) => {
          if (dragging.current) setIdx(idxAt(e))
        }}
        onPointerUp={() => {
          dragging.current = false
          hold()
        }}
        onPointerCancel={() => {
          dragging.current = false
          hold()
        }}
        onWheel={(e: WheelEvent) => {
          const now = performance.now()
          if (now - lastWheel.current < 110) return
          lastWheel.current = now
          setIdx(mi + (e.deltaY > 0 ? 1 : -1))
          hold()
        }}
        onKeyDown={onKey}
      >
        <div className="tl-thumb" style={{ top: pos(Math.max(0, mi)), opacity: open && byMonth ? 1 : 0 }}>
          {pillText}
        </div>
        <div className="tl-rail" style={{ opacity: open ? 1 : 0 }} />
        {months.map((m, k) => (
          <div className="tl-tick" key={m.ab + m.y} style={{ top: pos(k), opacity: open ? 1 : 0 }}>
            <i style={{ background: k === mi ? '#5EEAD4' : '#6E8396' }} />
            <span style={{ fontWeight: k === mi ? 600 : 500, color: k === mi ? '#5EEAD4' : '#C9D6E0' }}>{label(m)}</span>
          </div>
        ))}
      </div>
    </>
  )
}
