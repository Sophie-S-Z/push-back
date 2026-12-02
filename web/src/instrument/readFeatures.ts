import { copy, fmt } from '../app/copy'
import type { FeatureItem, Outcome } from '../app/types'

/** The server's fallback label when no top-token label exists for a feature. */
const GENERIC = /^Feature \d+$/

/** The words a feature usually fires on, from its label ("sorry, apolog, mistake, ..."). */
function cueWords(label: string): string | null {
  if (GENERIC.test(label)) return null
  const words = label
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 3)
  return words.length ? words.map((w) => `“${w}”`).join(', ') : null
}

const change = (f: FeatureItem) => Math.abs(f.after - f.before)

/**
 * Plain-language reading of one round's feature rows: what the argument switched on or off, the
 * biggest single change, and how it lines up with the verdict. Every number comes from the event.
 */
export function readFeatures(items: FeatureItem[], outcome: Outcome | null): string[] {
  if (items.length === 0) return []
  const r = copy.mechanism.read
  const on = items.filter((f) => f.before <= 0 && f.after > 0).length
  const off = items.filter((f) => f.before > 0 && f.after <= 0).length
  const moved = items.length - on - off
  const counts = on && off ? r.both : on ? r.onlyOn : off ? r.onlyOff : r.none

  const top = items.reduce((a, b) => (change(b) > change(a) ? b : a))
  const words = cueWords(top.label)
  const vars = { id: top.id, words: words ?? '', before: Math.round(top.before), after: Math.round(top.after) }

  return [
    fmt(counts, { on, off, n: items.length }),
    ...(moved > 0 && moved < items.length ? [fmt(r.moved, { n: moved })] : []),
    fmt(words ? r.topLabel : r.top, vars),
    ...(outcome ? [r[outcome]] : []),
  ]
}
