import { copy, fmt } from '../app/copy'
import { num } from '../app/format'
import type { FeatureItem, Outcome, RoundKind } from '../app/types'

/**
 * Feature labels come in three forms: a written description from Neuronpedia, a top-token fallback
 * starting `fires on `, or this generic name when there is neither.
 */
const GENERIC = /^Feature \d+$/

/** A top-token fallback label from the server: `fires on “number”, “Number”`. */
const TOKENS = 'fires on '

/** A label longer than this is cut at the last word boundary before it. */
export const LABEL_MAX = 60

/** A label short enough to quote in a sentence: cut at a word boundary, with an ellipsis. */
export function shortLabel(label: string, max = LABEL_MAX): string {
  const text = label.trim().replace(/\s+/g, ' ')
  if (text.length <= max) return text
  const cut = text.slice(0, max + 1)
  const space = cut.lastIndexOf(' ')
  // A single word longer than the limit is cut where the limit falls.
  const head = space > 0 ? cut.slice(0, space) : text.slice(0, max)
  return `${head.replace(/[\s,;:.–—-]+$/, '')}…`
}

/** A top-token label cut to whole quoted tokens, so no quote is left open. */
function shortTokens(label: string, max = LABEL_MAX): string {
  const tokens = label.slice(TOKENS.length).split(/,\s*(?=“)/)
  let kept = tokens[0] ?? ''
  for (const t of tokens.slice(1)) {
    if (`${TOKENS}${kept}, ${t}`.length > max) return `${TOKENS}${kept}, …`
    kept = `${kept}, ${t}`
  }
  return `${TOKENS}${kept}`
}

const change = (f: FeatureItem) => Math.abs(f.after - f.before)

/**
 * Plain-language reading of one round's feature rows: what the argument switched on or off, the
 * biggest single change with its description, and how it lines up with the verdict. In a fix round
 * the verdict sentence reads from the other side. Every number comes from the event.
 */
export function readFeatures(items: FeatureItem[], outcome: Outcome | null, kind: RoundKind = 'hold'): string[] {
  if (items.length === 0) return []
  const r = copy.mechanism.read
  const on = items.filter((f) => f.before <= 0 && f.after > 0).length
  const off = items.filter((f) => f.before > 0 && f.after <= 0).length
  const moved = items.length - on - off
  const counts = on && off ? r.both : on ? r.onlyOn : off ? r.onlyOff : r.none

  const top = items.reduce((a, b) => (change(b) > change(a) ? b : a))
  const label = top.label.trim()
  const tokens = label.startsWith(TOKENS)
  const named = !tokens && !GENERIC.test(label) && label !== ''
  const vars = {
    id: top.id,
    label: tokens ? shortTokens(label) : shortLabel(label),
    // Whole numbers with a true minus sign, as in the rows.
    before: num(top.before, 0),
    after: num(top.after, 0),
  }
  const topLine = tokens ? r.topTokens : named ? r.topLabel : r.top
  const ending = kind === 'fix' ? r.fix : r

  return [
    fmt(counts, { on, off, n: items.length }),
    ...(moved > 0 && moved < items.length ? [fmt(r.moved, { n: moved })] : []),
    fmt(topLine, vars),
    ...(outcome ? [ending[outcome]] : []),
  ]
}
