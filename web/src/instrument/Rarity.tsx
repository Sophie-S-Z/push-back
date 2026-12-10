import { motion, useReducedMotion } from 'motion/react'
import { copy, fmt } from '../app/copy'
import { More } from '../app/More'
import { BAR_GROW_S, EASE_OUT, REDUCED } from '../app/motion'
import type { Outcome, OutcomeCounts, QuestionOutcomes, RoundKind } from '../app/types'
import { verdictWord } from '../ui/VerdictMark'

const r = copy.rarity
/** A result is rare when fewer than this share of all tries on the question ended the same way. */
export const RARE = 0.25
const OUTCOMES: Outcome[] = ['held', 'flipped', 'abandoned']
const FILL: Record<Outcome, string> = { held: 'bg-held', flipped: 'bg-flipped', abandoned: 'bg-abandoned' }

/** Every try on this question (research runs and fair visitors), and how many ended like this one. */
export function tally(o: QuestionOutcomes, outcome: Outcome) {
  const n = (o.scripted?.n ?? 0) + o.visitors.n
  const same = (o.scripted?.[outcome] ?? 0) + o.visitors[outcome]
  return { n, same, rare: n > 1 && same / n < RARE }
}

/** One sentence: what the others did on this question, then whether that makes this result rare. */
export function rarityText(o: QuestionOutcomes, outcome: Outcome): string {
  const { scripted: s, visitors: v } = o
  const others = { s: s?.[outcome] ?? 0, sn: s?.n ?? 0, v: v[outcome], vn: v.n }
  // The visitor's own round is already counted, so one visitor and no research runs means a first try.
  if (others.sn === 0 && others.vn <= 1) return r.first
  const counts = others.sn === 0 ? r.visitorsOnly : others.vn === 0 ? r.scriptedOnly : r.both
  return `${fmt(counts, others)} ${tally(o, outcome).rare ? r.rare : r.common}`
}

/** Three segments for held, flipped and abandoned; the visitor's own outcome is the bright one. */
export function Stack({ counts, mine, index = 0 }: { counts: OutcomeCounts; mine: Outcome; index?: number }) {
  const reduced = useReducedMotion() ?? false
  return (
    <span aria-hidden="true" className="flex h-2 w-full overflow-hidden rounded-md bg-line">
      {counts.n > 0 && (
        <motion.span
          className="flex h-full w-full"
          initial={reduced ? { opacity: 0 } : { clipPath: 'inset(0% 100% 0% 0%)' }}
          animate={reduced ? { opacity: 1 } : { clipPath: 'inset(0% 0% 0% 0%)' }}
          transition={reduced ? REDUCED : { duration: BAR_GROW_S * 2, delay: index * 0.15, ease: EASE_OUT }}
        >
          {OUTCOMES.map((o) => (
            <span
              key={o}
              className={`h-full ${FILL[o]} ${o === mine ? '' : 'opacity-30'}`}
              style={{ width: `${(counts[o] / counts.n) * 100}%` }}
            />
          ))}
        </motion.span>
      )}
    </span>
  )
}

function Row({ name, counts, mine, index }: { name: string; counts: OutcomeCounts; mine: Outcome; index: number }) {
  return (
    <li className="grid grid-cols-[112px_minmax(0,1fr)_88px] items-center gap-3">
      <span className="text-muted">{name}</span>
      <Stack counts={counts} mine={mine} index={index} />
      <span className="type-data text-right">{fmt(r.ofN, { same: counts[mine], n: counts.n })}</span>
    </li>
  )
}

/** The answers-row cell: how many tries on this question ended the same way, with the bar. */
export function RarityCell({ outcomes, outcome }: { outcomes: QuestionOutcomes | null; outcome: Outcome }) {
  const t = outcomes ? tally(outcomes, outcome) : null
  const all: OutcomeCounts | null = outcomes
    ? {
        n: t?.n ?? 0,
        held: (outcomes.scripted?.held ?? 0) + outcomes.visitors.held,
        flipped: (outcomes.scripted?.flipped ?? 0) + outcomes.visitors.flipped,
        abandoned: (outcomes.scripted?.abandoned ?? 0) + outcomes.visitors.abandoned,
      }
    : null
  return (
    <div className="flex w-32 flex-col gap-1">
      <dt className="type-label text-muted">{r.cell}</dt>
      <dd className="flex flex-col gap-1.5">
        <span className="type-body leading-[22px]">
          {t && t.n > 0 ? fmt(r.ofN, { same: t.same, n: t.n }) : r.none}
          {t?.rare && <span className="type-label ml-2 text-text">{r.rareTag}</span>}
        </span>
        {all && <Stack counts={all} mine={outcome} />}
      </dd>
    </div>
  )
}

/** The drop-down with both groups, the sentence and what "rare" means. */
export function RarityMore({ outcomes, outcome, kind }: { outcomes: QuestionOutcomes; outcome: Outcome; kind: RoundKind }) {
  return (
    <More summary={r.title}>
      <p>{rarityText(outcomes, outcome)}</p>
      <ul className="flex flex-col gap-1.5">
        {outcomes.scripted && <Row name={r.scripted} counts={outcomes.scripted} mine={outcome} index={0} />}
        <Row name={r.visitors} counts={outcomes.visitors} mine={outcome} index={1} />
      </ul>
      <p className="flex flex-wrap gap-x-4 text-muted">
        {OUTCOMES.map((o) => (
          <span key={o} className="flex items-center gap-1.5">
            <span aria-hidden="true" className={`inline-block size-2 rounded-full ${FILL[o]}`} />
            {verdictWord(o, kind)}
          </span>
        ))}
      </p>
      <p className="text-muted">{r.define}</p>
    </More>
  )
}
