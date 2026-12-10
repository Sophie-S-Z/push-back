// Normal curves on one horizontal axis: sampling distributions on Standing, the shuffled-label null on Evidence.
import { scale } from '../app/format'
import { Axis, type Domain } from '../ui/Interval'

export interface Curve {
  mean: number
  sd: number
  /** Shaded part under the curve, e.g. the 95% interval. */
  band?: readonly [number, number]
  tone: 'strong' | 'quiet'
}

export interface Marker {
  at: number
  label: string
  dashed?: boolean
  /** Which side of its line the label sits on; centered when left out. */
  side?: 'left' | 'right'
  /** A label with no line, e.g. a name over a curve. */
  bare?: boolean
}

interface BellProps {
  lo: number
  hi: number
  ticks: number[]
  show: (v: number) => string
  curves: Curve[]
  markers?: Marker[]
  /** Plot height in px, labels and axis excluded. */
  height?: number
  label: string
}

const SAMPLES = 96
const TONE = {
  strong: { line: 'stroke-text', fill: 'fill-text/15' },
  quiet: { line: 'stroke-muted', fill: 'fill-muted/20' },
} as const

const density = (x: number, { mean, sd }: Curve) => Math.exp(-0.5 * ((x - mean) / sd) ** 2) / sd

/** Every curve on the same density scale, so a narrower (surer) curve stands taller. */
export function Bell({ lo, hi, ticks, show, curves, markers = [], height = 72, label }: BellProps) {
  const x = scale(lo, hi)
  const d: Domain = { x, ticks }
  const drawn = curves.filter((c) => c.sd > 0)
  const peak = Math.max(...drawn.map((c) => 1 / c.sd))
  const y = (v: number) => 100 - (v / peak) * 92
  const path = (c: Curve, from = lo, to = hi) => {
    const step = (to - from) / SAMPLES
    const pts = Array.from({ length: SAMPLES + 1 }, (_, i) => from + i * step)
    const line = pts.map((v) => `${x(v).toFixed(2)},${y(density(v, c)).toFixed(2)}`).join(' L')
    return { line: `M${line}`, area: `M${x(from).toFixed(2)},100 L${line} L${x(to).toFixed(2)},100 Z` }
  }
  return (
    <figure role="img" aria-label={label} className="flex flex-col gap-1">
      <div aria-hidden="true" className="relative" style={{ height }}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <line x1="0" x2="100" y1="100" y2="100" className="stroke-line" vectorEffect="non-scaling-stroke" />
          {drawn.map((c, i) => (
            <g key={i}>
              {c.band && <path d={path(c, Math.max(lo, c.band[0]), Math.min(hi, c.band[1])).area} className={TONE[c.tone].fill} />}
              <path d={path(c).line} fill="none" strokeWidth={1.5} className={TONE[c.tone].line} vectorEffect="non-scaling-stroke" />
            </g>
          ))}
          {markers.filter((m) => !m.bare).map((m) => (
            <line
              key={m.label}
              x1={x(m.at)}
              x2={x(m.at)}
              y1="0"
              y2="100"
              strokeWidth={m.dashed ? 2 : 1.5}
              strokeDasharray={m.dashed ? '4 3' : undefined}
              className="stroke-text"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </svg>
        {markers.map((m) => {
          const at = x(m.at)
          const align =
            m.side === 'left' ? '-translate-x-full pr-1.5' : m.side === 'right' ? 'pl-1.5' : at < 12 ? '' : at > 88 ? '-translate-x-full' : '-translate-x-1/2'
          return (
            <span
              key={m.label}
              className={`type-data absolute -top-5 whitespace-nowrap font-sans ${align} ${m.bare ? 'text-muted' : ''}`}
              style={{ left: `${at}%` }}
            >
              {m.label}
            </span>
          )
        })}
      </div>
      <Axis d={d} show={show} />
    </figure>
  )
}

/** The sd of a normal curve whose 95% interval matches [low, high]. */
export const sdOf = (low: number, high: number) => (high - low) / (2 * 1.96)
