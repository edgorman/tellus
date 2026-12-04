import type { ReactNode } from 'react'

interface IconProps {
  size?: number
  stroke?: string
  width?: number
  children: ReactNode
  viewBox?: string
}

function Icon({ size = 18, stroke = 'currentColor', width = 2, viewBox = '0 0 24 24', children }: IconProps) {
  return (
    <svg width={size} height={size} viewBox={viewBox} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  )
}

/** One of the 24x24 topic glyphs, drawn dark on a coloured badge. */
export function Glyph({ d, size = 16, width = 2.4, stroke = '#0C1824' }: { d: string; size?: number; width?: number; stroke?: string }) {
  return (
    <Icon size={size} width={width} stroke={stroke}>
      <path d={d} />
    </Icon>
  )
}

export const Back = () => <Icon size={18} width={2.2}><path d="M15 5l-7 7 7 7" /></Icon>
export const BackSmall = () => <Icon size={12} width={2.4}><path d="M15 5l-7 7 7 7" /></Icon>
export const Close = () => <Icon size={20}><path d="M6 6l12 12M18 6 6 18" /></Icon>
export const Search = () => <Icon size={20} stroke="#9FB0BF"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></Icon>
export const Calendar = () => <Icon><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" /></Icon>
export const Share = () => <Icon><path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6" /></Icon>
export const Pin = () => <Icon><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></Icon>
export const Locate = () => (
  <Icon><circle cx="12" cy="12" r="3.2" /><circle cx="12" cy="12" r="7.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></Icon>
)

/** The tellus mark: a globe in outline. */
export function Mark({ size = 18, width = 1.6 }: { size?: number; width?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" stroke="#5EEAD4" strokeWidth={width} aria-hidden="true">
      <circle cx="14" cy="14" r="11" />
      <ellipse cx="14" cy="14" rx="5" ry="11" />
      <path d="M3 14h22" />
    </svg>
  )
}

export const WorldIcon = () => (
  <svg width="18" height="18" viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <circle cx="14" cy="14" r="10" />
    <ellipse cx="14" cy="14" rx="4.5" ry="10" />
    <path d="M4 14h20" />
  </svg>
)
