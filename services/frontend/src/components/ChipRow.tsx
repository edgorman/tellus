import { useRef, type ReactNode } from 'react'
import type { Chip } from '../lib/sheet'
import { Glyph } from './icons'

/** A row of chips that scrolls sideways: by touch, wheel, or dragging with a mouse (where a drag must not count as a click). */
export function ChipRow({ padding, label, children }: { padding: string; label: string; children: ReactNode }) {
  const drag = useRef<{ x: number; start: number; moved: boolean; id: number } | null>(null)
  const swallow = useRef(false)
  return (
    <div
      className="chips tl-chips"
      role="group"
      aria-label={label}
      style={{ padding }}
      onPointerDown={(e) => {
        if (e.pointerType !== 'mouse') return
        drag.current = { x: e.clientX, start: e.currentTarget.scrollLeft, moved: false, id: e.pointerId }
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const dx = e.clientX - d.x
        if (!d.moved && Math.abs(dx) > 4) {
          d.moved = true
          try {
            e.currentTarget.setPointerCapture(d.id)
          } catch {
            // A pointer that has gone is not worth capturing.
          }
        }
        if (d.moved) e.currentTarget.scrollLeft = d.start - dx
      }}
      onPointerUp={() => end()}
      onPointerCancel={() => end()}
      onClickCapture={(e) => {
        if (swallow.current) {
          e.stopPropagation()
          e.preventDefault()
        }
      }}
      onWheel={(e) => {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY
      }}
    >
      {children}
    </div>
  )

  function end() {
    const d = drag.current
    drag.current = null
    if (d?.moved) {
      swallow.current = true
      setTimeout(() => {
        swallow.current = false
      }, 0)
    }
  }
}

/** Colours of a pill that is on or off. */
const pill = (on: boolean, off = '#E8EEF3') => ({
  background: on ? '#E8EEF3' : 'transparent',
  color: on ? '#0C1824' : off,
  borderColor: on ? '#E8EEF3' : '#2A3B4A',
})

export function TopicChip({ chip, onPress }: { chip: Chip; onPress: (chip: Chip) => void }) {
  return (
    <button type="button" className="tl-chip" aria-pressed={chip.on} style={pill(chip.on)} onClick={() => onPress(chip)}>
      <span className="badge" style={{ background: chip.color }}>
        <Glyph d={chip.glyph ?? ''} size={12} width={2.6} />
      </span>
      <span>{chip.label}</span>
    </button>
  )
}

export function SubChip({ chip, onPress }: { chip: Chip; onPress: (chip: Chip) => void }) {
  return (
    <button type="button" className="tl-chip small" aria-pressed={chip.on} style={pill(chip.on, '#C9D6E0')} onClick={() => onPress(chip)}>
      <span className="dot" style={{ background: chip.color }} />
      <span>{chip.label}</span>
    </button>
  )
}
