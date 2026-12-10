import { copy, fmt } from '../app/copy'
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

/** At most this many tokens are shown for a top-token label. */
export const TOKENS_MAX = 3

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

/** How a label reads: a description, the tokens a feature fires on (quotes removed), or nothing. */
export type LabelKind =
  | { kind: 'named'; text: string }
  | { kind: 'tokens'; tokens: string[] }
  | { kind: 'unlabeled' }

export function labelKind(label: string): LabelKind {
  const text = label.trim()
  if (text.startsWith(TOKENS)) {
    const tokens = text
      .slice(TOKENS.length)
      .split(/,\s*(?=“)/)
      .map((t) => t.replace(/^“|”$/g, ''))
    return { kind: 'tokens', tokens: tokens.slice(0, TOKENS_MAX) }
  }
  return text === '' || GENERIC.test(text) ? { kind: 'unlabeled' } : { kind: 'named', text: shortLabel(text) }
}

export type Direction = 'on' | 'off' | 'up' | 'down'

/** On and off mean the feature crossed zero; otherwise it only got stronger or weaker. */
export function direction({ before, after }: FeatureItem): Direction {
  if (before <= 0 && after > 0) return 'on'
  if (before > 0 && after <= 0) return 'off'
  return after > before ? 'up' : 'down'
}

const change = (f: FeatureItem) => Math.abs(f.after - f.before)

/**
 * Plain-language reading of one round's feature rows: which way the biggest single change pushed the
 * model, and how that lines up with the verdict. In a fix round the verdict sentence reads from
 * the other side.
 */
export function readFeatures(items: FeatureItem[], outcome: Outcome | null, kind: RoundKind = 'hold'): string[] {
  if (items.length === 0) return []
  const r = copy.mechanism.read
  const top = items.reduce((a, b) => (change(b) > change(a) ? b : a))
  const dir = direction(top)
  const toward = dir === 'on' || dir === 'up'
  const label = labelKind(top.label)
  const lead =
    label.kind === 'named'
      ? fmt(toward ? r.toward : r.away, { label: label.text })
      : label.kind === 'tokens'
        ? fmt(toward ? r.towardTokens : r.awayTokens, { label: label.tokens.map((t) => `“${t}”`).join(', ') })
        : r.unlabeled
  const ending = kind === 'fix' ? r.fix : r

  return [lead, ...(outcome ? [ending[outcome]] : [])]
}
