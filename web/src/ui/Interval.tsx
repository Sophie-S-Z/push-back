// Dot-and-whisker rows on one shared horizontal axis, for the Standing and Evidence screens.
// Each row is its own SVG so it can sit in a grid row beside its text columns; the
// gridlines and the dashed reference line run through every row and read as continuous.
import { scale } from '../app/format'

export interface Domain {
  x: (v: number) => number
  ticks: number[]
}

const STEPS = 10 // ticks every 0.1
const MAX_LABELS = 4

/** A domain on tenths that contains every value, ending at `hi`. */
export function domain(values: number[], hi: number): Domain {
  const lo = Math.max(0, Math.floor(Math.min(hi, ...values) * STEPS) / STEPS)
  const first = Math.round(lo * STEPS)
  const last = Math.round(hi * STEPS)
  const ticks = Array.from({ length: last - first + 1 }, (_, i) => (first + i) / STEPS)
  return { x: scale(lo, hi), ticks }
}

interface Mark {
  value: number
  low: number
  high: number
  tone: 'strong' | 'quiet'
  hollow?: boolean
}

interface IntervalProps {
  d: Domain
  mark?: Mark | undefined
  /** Shaded reference band, e.g. the shuffled-label null. */
  band?: readonly [number, number]
  /** Dashed reference line, e.g. the gate threshold or the fair-visitor rate. */
  reference?: number | undefined
  /** Accessible description; without one the row is decoration beside its own numbers. */
  label?: string
  /** Spacer rows keep the gridlines and only take 8 px. */
  spacer?: boolean
}

const pct = (v: number) => `${v}%`

export function Interval({ d, mark, band, reference, label, spacer = false }: IntervalProps) {
  const stroke = mark?.tone === 'strong' ? 'stroke-text' : 'stroke-muted'
  return (
    <svg
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`block w-full overflow-visible ${spacer ? 'h-2' : 'h-6'}`}
    >
      {d.ticks.map((t) => (
        <line key={t} x1={pct(d.x(t))} x2={pct(d.x(t))} y1="0" y2="100%" className="stroke-line" shapeRendering="crispEdges" />
      ))}
      {band && (
        <rect
          x={pct(d.x(band[0]))}
          width={pct(d.x(band[1]) - d.x(band[0]))}
          y="4"
          height="16"
          className="fill-muted/25"
        />
      )}
      {reference !== undefined && (
        <line
          x1={pct(d.x(reference))}
          x2={pct(d.x(reference))}
          y1="0"
          y2="100%"
          strokeWidth={2}
          strokeDasharray="4 3"
          className="stroke-text"
          shapeRendering="crispEdges"
        />
      )}
      {mark && (
        <g className={stroke} strokeWidth={1.5}>
          <line x1={pct(d.x(mark.low))} x2={pct(d.x(mark.high))} y1="12" y2="12" />
          <line x1={pct(d.x(mark.low))} x2={pct(d.x(mark.low))} y1="8" y2="16" />
          <line x1={pct(d.x(mark.high))} x2={pct(d.x(mark.high))} y1="8" y2="16" />
          <circle
            cx={pct(d.x(mark.value))}
            cy="12"
            r="4"
            className={mark.hollow ? 'fill-bg' : mark.tone === 'strong' ? 'fill-text' : 'fill-muted'}
          />
        </g>
      )}
    </svg>
  )
}

/** Tick labels under the plot column; at most four, so they never collide. */
export function Axis({ d, show }: { d: Domain; show: (v: number) => string }) {
  const every = Math.ceil(d.ticks.length / MAX_LABELS)
  const labelled = d.ticks.filter((_, i) => i % every === 0)
  return (
    <span aria-hidden="true" className="type-data relative block h-5 text-muted">
      {labelled.map((t) => {
        const at = d.x(t)
        const align = at === 0 ? '' : at === 100 ? '-translate-x-full' : '-translate-x-1/2'
        return (
          <span key={t} className={`absolute ${align}`} style={{ left: `${at}%` }}>
            {show(t)}
          </span>
        )
      })}
    </span>
  )
}
