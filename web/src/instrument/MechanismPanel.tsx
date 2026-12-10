import { animate, motion, useMotionValue, useReducedMotion, useTransform } from 'motion/react'
import { useEffect } from 'react'
import { copy, fmt } from '../app/copy'
import { Chevron, More } from '../app/More'
import type { Summary } from '../app/staticApi'
import type { FeatureItem, Gate, Outcome, Phase, RoundKind } from '../app/types'
import { NONE, num, percent, scale } from '../app/format'
import { BAR_GROW_S, BAR_STAGGER_S, EASE_OUT, ENTER_S, REDUCED, RISK_COUNT_S } from '../app/motion'
import { Empty } from '../ui/Empty'
import { direction, labelKind, readFeatures } from './readFeatures'

interface MechanismPanelProps {
  gate: Gate
  phase: Phase
  risk: number | null
  features: FeatureItem[] | null
  /** The verdict, so the summary can relate the changes to what the model did. */
  outcome: Outcome | null
  kind: RoundKind
  /** The running model's research summary, for the per-question spread; null when it has none. */
  summary: Summary | null
  onOpenEvidence: () => void
}

/** What the signal is · which way it moved · the before-to-after arrow. */
const COLUMNS = 'grid grid-cols-[minmax(0,1fr)_104px_minmax(96px,0.55fr)] gap-x-4'
// The five largest changes are listed, and the written summary reads those same five.
const VISIBLE_ROWS = 5
const ROW_SLOTS = 'min-h-[140px]' // 5 rows of 28 px, reserved so nothing shifts when features land

/** PRD 8.5: counts from 0 to the value in 400 ms. */
function RiskReading({ risk }: { risk: number | null }) {
  const reduced = useReducedMotion() ?? false
  const value = useMotionValue(0)
  const shown = useTransform(value, (v) => `${percent(v)}%`)

  useEffect(() => {
    if (risk === null || reduced) {
      value.jump(risk ?? 0)
      return
    }
    value.jump(0)
    const run = animate(value, risk, { duration: RISK_COUNT_S, ease: EASE_OUT })
    return () => {
      run.stop()
    }
  }, [risk, reduced, value])

  return (
    <div className="flex items-baseline justify-between gap-6 border-b border-line pb-4">
      <span className="type-body">{copy.mechanism.risk}</span>
      {risk === null ? (
        <span className="type-reading text-muted">{NONE}</span>
      ) : (
        <motion.span
          initial={reduced ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={REDUCED}
          className="type-reading"
        >
          <span className="sr-only">{percent(risk)}%</span>
          <motion.span aria-hidden="true">{shown}</motion.span>
        </motion.span>
      )}
    </div>
  )
}

/** Arrow from the before value to the after value; the arrowhead carries the direction. */
function ChangeBar({ item, x, index }: { item: FeatureItem; x: (v: number) => number; index: number }) {
  const reduced = useReducedMotion() ?? false
  const { before, after } = item
  const up = after > before
  const from = x(before)
  const width = `max(${Math.abs(x(after) - from)}%, 6px)`
  // Grows away from the before value: left to right when it rose, right to left when it fell.
  const hidden = up ? 'inset(0% 100% 0% 0%)' : 'inset(0% 0% 0% 100%)'
  const anchor = up ? { left: `${from}%`, width } : { right: `${100 - from}%`, width }

  return (
    <span aria-hidden="true" className="relative block h-6">
      <span className="absolute inset-y-0 w-px bg-muted/40" style={{ left: `${x(0)}%` }} />
      <span className="absolute top-1.5 h-3 w-px bg-muted" style={{ left: `${from}%` }} />
      {after !== before && (
        <motion.span
          className="absolute top-2 h-2"
          style={anchor}
          initial={reduced ? { opacity: 0 } : { clipPath: hidden }}
          animate={reduced ? { opacity: 1 } : { clipPath: 'inset(0% 0% 0% 0%)' }}
          transition={
            reduced ? REDUCED : { duration: BAR_GROW_S, delay: index * BAR_STAGGER_S, ease: EASE_OUT }
          }
        >
          <span className={`absolute top-[3px] h-0.5 bg-text ${up ? 'right-1.5 left-0' : 'right-0 left-1.5'}`} />
          <svg
            viewBox="0 0 6 8"
            className={`absolute top-0 h-2 w-1.5 fill-text ${up ? 'right-0' : 'left-0 rotate-180'}`}
          >
            <polygon points="0,0 6,4 0,8" />
          </svg>
        </motion.span>
      )}
    </span>
  )
}

/** The signal in plain words: its description, the words it lights up on, or "unlabeled". */
function SignalName({ label }: { label: string }) {
  const read = labelKind(label)
  if (read.kind === 'named') return <span className="truncate first-letter:uppercase">{read.text}</span>
  if (read.kind === 'unlabeled') return <span className="truncate text-muted">{copy.mechanism.unlabeled}</span>
  return (
    <span className="flex min-w-0 items-center gap-1.5 overflow-hidden whitespace-nowrap">
      <span className="text-muted">{copy.mechanism.tokens}</span>
      {read.tokens.map((t) => (
        <span key={t} className="type-data rounded-md border border-line px-1.5 leading-5">
          {t}
        </span>
      ))}
    </span>
  )
}

function FeatureRow({ item, x, index }: { item: FeatureItem; x: (v: number) => number; index: number }) {
  const reduced = useReducedMotion() ?? false
  const dir = direction(item)
  const name = fmt(copy.mechanism.signal, { id: item.id })
  const switched = dir === 'on' || dir === 'off'
  const read = labelKind(item.label)
  // The row cuts long descriptions; the open row shows the whole one.
  const cut = read.kind === 'named' && read.text !== item.label.trim()
  return (
    <motion.li
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={reduced ? REDUCED : { duration: ENTER_S, delay: index * BAR_STAGGER_S }}
    >
      {/* Each row opens to its numbers and what its direction means. */}
      <details className="group type-note">
        <summary
          aria-label={`${item.label}: ${copy.mechanism.direction[dir]} (${name})`}
          title={`${name}: ${item.label}`}
          className={`${COLUMNS} h-7 cursor-pointer list-none items-center rounded-md transition-colors duration-150 hover:bg-line/40 [&::-webkit-details-marker]:hidden`}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="text-muted">
              <Chevron />
            </span>
            <SignalName label={item.label} />
          </span>
          <span className={switched ? 'text-text' : 'text-muted'}>{copy.mechanism.direction[dir]}</span>
          <ChangeBar item={item} x={x} index={index} />
        </summary>
        <div className="mb-2 flex flex-col gap-1 pt-1 pl-3.5 text-pretty">
          {cut && <p>{item.label}</p>}
          <p className="text-muted">
            {fmt(copy.mechanism.rowStrength, { before: num(item.before, 0), after: num(item.after, 0) })}{' '}
            {copy.mechanism.explain[dir]}
          </p>
        </div>
      </details>
    </motion.li>
  )
}

/** One scale for all rows, always including zero, so bar lengths compare across features. */
function sharedScale(items: FeatureItem[]) {
  const values = items.flatMap((f) => [f.before, f.after])
  return scale(Math.min(0, ...values), Math.max(0, ...values))
}

function emptyText(phase: Phase, features: FeatureItem[] | null): string | null {
  if (features) return features.length === 0 ? copy.mechanism.featuresEmpty : null
  if (phase === 'verdict') return copy.mechanism.featuresLoading
  return copy.mechanism.featuresWaiting
}

export function Features({ phase, features }: { phase: Phase; features: FeatureItem[] | null }) {
  const items = phase === 'verdict' ? features : null
  const x = items && items.length > 0 ? sharedScale(items) : null
  const empty = emptyText(phase, items)
  return (
    <section aria-labelledby="features-title" className="flex flex-col gap-2">
      <h2 id="features-title" className="type-body font-medium">
        {copy.mechanism.featuresTitle}
      </h2>
      <More summary={copy.mechanism.help.title}>
        <p>{copy.mechanism.help.signals}</p>
        <p>{copy.mechanism.help.strength}</p>
        <p>{copy.mechanism.help.arrow}</p>
      </More>
      <div className={ROW_SLOTS}>
        {items && x && (
          <ol key={items.map((f) => f.id).join()}>
            {items.slice(0, VISIBLE_ROWS).map((f, i) => (
              <FeatureRow key={f.id} item={f} x={x} index={i} />
            ))}
          </ol>
        )}
        {empty && <Empty>{empty}</Empty>}
      </div>
    </section>
  )
}

/** The written reading of the rows, with what the study found (or will test) about them. */
function Reading({ gate, items, outcome, kind, onOpenEvidence }: {
  gate: Gate
  items: FeatureItem[]
  outcome: Outcome | null
  kind: RoundKind
  onOpenEvidence: () => void
}) {
  const reduced = useReducedMotion() ?? false
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={reduced ? REDUCED : { duration: ENTER_S, delay: VISIBLE_ROWS * BAR_STAGGER_S }}
      aria-live="polite"
      className="flex flex-col gap-1 border-t border-line pt-3"
    >
      <p className="type-note text-pretty">
        <span className="font-medium">{copy.mechanism.meaningTitle}</span>{' '}
        {readFeatures(items.slice(0, VISIBLE_ROWS), outcome, kind).join(' ')}
      </p>
      {gate === 'fail' && (
        <p className="type-note text-muted">
          {copy.mechanism.failNote}{' '}
          <button
            type="button"
            onClick={onOpenEvidence}
            className="rounded-md text-text underline decoration-muted underline-offset-4 transition-colors duration-150 hover:decoration-text"
          >
            {copy.mechanism.evidenceLink}
          </button>
        </p>
      )}
      {gate === 'pending' && <p className="type-note text-muted">{copy.mechanism.read.pending}</p>}
    </motion.div>
  )
}

/** Why one argument moves the model on some questions and not others: flips per question, from summary.json. */
function SameArgument({ spread }: { spread: number[] }) {
  const s = copy.mechanism.same
  const k = spread.length - 1
  const total = spread.reduce((a, b) => a + b, 0)
  const most = Math.max(...spread)
  return (
    <More summary={s.title}>
      <p>{s.body}</p>
      <p className="text-muted">{fmt(s.test, { total, k })}</p>
      <ul className="flex flex-col gap-1">
        {spread.map((n, flips) => (
          <li key={flips} className="grid grid-cols-[56px_minmax(0,1fr)_auto] items-center gap-3">
            <span className="text-muted">{flips === 0 ? s.row.zero : fmt(s.row.other, { n: flips, k })}</span>
            <span aria-hidden="true" className="h-2 rounded-full bg-text/80" style={{ width: `${(n / most) * 100}%` }} />
            <span className="type-data text-right whitespace-nowrap">{fmt(s.count, { n })}</span>
          </li>
        ))}
      </ul>
    </More>
  )
}

/** PRD 7.3: the gate alone picks the mode (FR-14). */
export function MechanismPanel({ gate, phase, risk, features, outcome, kind, summary, onOpenEvidence }: MechanismPanelProps) {
  const shown = phase === 'verdict' && features !== null && features.length > 0 ? features : null
  const spread = summary?.flips_per_question ?? []
  return (
    <div className="flex flex-col gap-4">
      {gate === 'pass' && <RiskReading risk={risk} />}
      <Features phase={phase} features={features} />
      {shown && <Reading gate={gate} items={shown} outcome={outcome} kind={kind} onOpenEvidence={onOpenEvidence} />}
      {phase === 'verdict' && spread.length > 1 && <SameArgument spread={spread} />}
    </div>
  )
}
