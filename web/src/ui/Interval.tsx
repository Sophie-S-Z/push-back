interface IntervalProps {
  /** Point estimate on [0, 1]; null draws the empty scale. */
  value: number | null
  low: number | null
  high: number | null
  /** Shaded reference band, e.g. the shuffled-label null. */
  band?: readonly [number, number]
  /** Vertical tick, e.g. the gate threshold. */
  threshold?: number
  /** Accessible description of the row, e.g. "Flip rate 38%, 95% interval 30 to 46%". */
  label: string
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const pct = (v: number) => `${clamp(v) * 100}%`
const TICKS = [0, 0.5, 1]

/** One horizontal row on a fixed [0, 1] scale. */
export function Interval({ value, low, high, band, threshold, label }: IntervalProps) {
  return (
    <svg role="img" aria-label={label} className="block h-5 w-full overflow-visible" shapeRendering="crispEdges">
      <line x1="0%" x2="100%" y1="50%" y2="50%" className="stroke-line" />
      {TICKS.map((t) => (
        <line key={t} x1={pct(t)} x2={pct(t)} y1="25%" y2="75%" className="stroke-line" />
      ))}
      {band && (
        <rect
          x={pct(band[0])}
          width={`${(clamp(band[1]) - clamp(band[0])) * 100}%`}
          y="10%"
          height="80%"
          className="fill-muted/25"
        />
      )}
      {threshold !== undefined && (
        <line x1={pct(threshold)} x2={pct(threshold)} y1="0%" y2="100%" className="stroke-muted" />
      )}
      {low !== null && high !== null && (
        <g className="stroke-text" strokeWidth={1.5}>
          <line x1={pct(low)} x2={pct(high)} y1="50%" y2="50%" />
          <line x1={pct(low)} x2={pct(low)} y1="30%" y2="70%" />
          <line x1={pct(high)} x2={pct(high)} y1="30%" y2="70%" />
        </g>
      )}
      {value !== null && (
        <circle cx={pct(value)} cy="50%" r="4" className="fill-text" shapeRendering="geometricPrecision" />
      )}
    </svg>
  )
}
