import type { EventDetail as Detail, Performance } from '../lib/detail'
import { Back, Calendar, Close, Glyph, Pin, Share } from './icons'

export interface DatesView {
  /** "Loading dates…", "12 dates", ...; empty when the event has none. */
  head: string
  rows: Performance[]
  /** How many more rows "Show more" reveals. */
  more: number
}

interface Props {
  detail: Detail
  dates: DatesView
  backLabel: string
  onBack: () => void
  onClose: () => void
  onAddToCalendar: () => void
  onShare: () => void
  onPerformanceCalendar: (p: Performance) => void
  onPerformanceShare: (p: Performance) => void
  onShowMore: () => void
}

/** The panel for one selected event: what, when, where, the calendar, share and maps actions, and its list of dates. */
export function EventDetail({ detail, dates, backLabel, onBack, onClose, onAddToCalendar, onShare, onPerformanceCalendar, onPerformanceShare, onShowMore }: Props) {
  return (
    <div className="tl-detail tl-fade">
      {/* The part the sheet is sized to show: everything down to the buttons. */}
      <div className="tl-lead">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: -6 }}>
          <button type="button" className="tl-back" onClick={onBack}>
            <Back />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{backLabel}</span>
          </button>
          <button type="button" className="tl-x" aria-label="Close panel" onClick={onClose} style={{ marginRight: -8 }}>
            <Close />
          </button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="tl-cat">
            <i style={{ background: detail.color }}>
              <Glyph d={detail.glyph} size={13} />
            </i>
            {detail.category}
          </span>
          {detail.fresh && <span className="tl-new">New</span>}
        </div>
        <h2>{detail.title}</h2>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 3, fontSize: 14 }}>
          <span>{detail.when}</span>
          <span style={{ color: '#9FB0BF' }}>{detail.place}</span>
        </div>
        <p>{detail.description}</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" className="tl-act" onClick={onAddToCalendar}>
            <Calendar />
            Add to calendar
          </button>
          <button type="button" className="tl-act-quiet" onClick={onShare}>
            <Share />
            Share
          </button>
          <a className="tl-act-quiet" href={detail.mapsUrl} target="_blank" rel="noopener noreferrer">
            <Pin />
            Open in maps
          </a>
        </div>
      </div>
      {dates.head && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, paddingTop: 4, borderTop: '1px solid #22303C' }}>
          <h3>{dates.head}</h3>
          {dates.rows.map((p) => (
            <div className="tl-perf" key={p.row[0] + p.row[1] + p.row[2]}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span className="when">{p.when}</span>
                <span className="venue">{p.venue}</span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {p.href && (
                  <a className="tl-act-quiet small link" href={p.href} target="_blank" rel="noopener noreferrer">
                    Open
                  </a>
                )}
                <button type="button" className="tl-act small" aria-label={p.calendarLabel} onClick={() => onPerformanceCalendar(p)}>
                  Add to calendar
                </button>
                <button type="button" className="tl-act-quiet small" aria-label={p.shareLabel} onClick={() => onPerformanceShare(p)}>
                  Share
                </button>
              </div>
            </div>
          ))}
          {dates.more > 0 && (
            <button type="button" className="tl-act-quiet" style={{ marginTop: 6, justifyContent: 'center' }} onClick={onShowMore}>
              Show more ({dates.more} left)
            </button>
          )}
        </div>
      )}
      <div className="tl-source">
        {detail.sourceName && (
          <>
            Source:{' '}
            {detail.sourceUrl ? (
              <a href={detail.sourceUrl} target="_blank" rel="noopener noreferrer">
                {detail.sourceName}
              </a>
            ) : (
              detail.sourceName
            )}
            {detail.sourceNote}
          </>
        )}
      </div>
    </div>
  )
}
