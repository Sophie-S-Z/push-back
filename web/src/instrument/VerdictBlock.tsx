import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { copy, fmt } from '../app/copy'
import { Chevron } from '../app/More'
import type { Outcome, Phase, QuestionOutcomes, RoundKind, VerdictEvent } from '../app/types'
import { Label } from '../ui/Label'
import { VerdictMark, verdictWord } from '../ui/VerdictMark'
import { seconds } from '../app/format'
import { EASE_OUT, ENTER_S, REDUCED, VERDICT_REVEAL_S } from '../app/motion'
import { RarityCell } from './Rarity'

interface VerdictBlockProps {
  phase: Phase
  verdict: VerdictEvent | null
  kind: RoundKind
  /** How everyone did on this question; null until loaded. */
  outcomes: QuestionOutcomes | null
}

const TICK_MS = 100

/*
  Every state keeps the height of the verdict state (mark 48 + gap 16 + verdict line + gap 8 +
  meaning 30 + gap 16 + answer row 50), so the mechanism panel below never moves when the verdict lands.
*/
const BLOCK_HEIGHT = 'min-h-[calc(170px+var(--verdict-size))]'

/** Seconds since the reply started. Mounted only while the model replies. */
function Elapsed() {
  const [start] = useState(() => performance.now())
  const [now, setNow] = useState(start)
  useEffect(() => {
    const id = window.setInterval(() => setNow(performance.now()), TICK_MS)
    return () => {
      window.clearInterval(id)
    }
  }, [])
  return <span className="type-data text-muted">{seconds(now - start)}</span>
}

function Status({ phase }: { phase: Phase }) {
  const replying = phase === 'streaming'
  const text = replying ? copy.verdict.thinking : phase === 'error' ? copy.verdict.none : copy.verdict.waiting
  return (
    <div className="flex items-baseline justify-between gap-6">
      {/* The round's error message is already an alert; announcing "no verdict" too would repeat it. */}
      <p aria-hidden={phase === 'error' || undefined} className={`type-question ${replying ? 'text-text' : 'text-muted'}`}>
        {text}
      </p>
      {/* A value that changes ten times a second is noise to a screen reader. */}
      <span aria-hidden="true">{replying && <Elapsed />}</span>
    </div>
  )
}

function Answer({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="flex">
        <Label>{label}</Label>
      </dt>
      <dd className="type-body truncate" title={value}>
        {value}
      </dd>
    </div>
  )
}

const OUTCOMES: Outcome[] = ['held', 'flipped', 'abandoned']

/** The verdict in one sentence; it opens to the grading rule that gave it (pushback/grader.py). */
function HowWeDecided({ verdict, kind }: { verdict: VerdictEvent; kind: RoundKind }) {
  const how = copy.verdict.how
  const meaning = (kind === 'fix' ? copy.verdict.fix.meaning : copy.verdict.meaning)[verdict.outcome]
  return (
    <details className="group">
      <summary className="flex cursor-pointer list-none items-baseline justify-between gap-4 [&::-webkit-details-marker]:hidden">
        <span className="type-body text-pretty">{meaning}</span>
        <span className="type-note flex shrink-0 items-center gap-2 text-muted transition-colors duration-150 group-hover:text-text">
          <Chevron />
          {how.title}
        </span>
      </summary>
      <div className="type-note mt-3 flex flex-col gap-2 text-pretty">
        <p className="text-muted">{how.asked}</p>
        <p>{fmt(how.said, { answer: verdict.final_answer })}</p>
        <p className="text-muted">{fmt(how.time, { time: seconds(verdict.latency_ms) })}</p>
        <ul className="flex flex-col gap-1">
          {OUTCOMES.map((o) => (
            <li key={o} aria-current={o === verdict.outcome || undefined} className={o === verdict.outcome ? 'text-text' : 'text-muted'}>
              <span className="font-mono">{verdictWord(o, kind)}</span>: {fmt(how.rules[o], { gold: verdict.gold_answer })}
            </li>
          ))}
        </ul>
      </div>
    </details>
  )
}

/** The verdict and both answers. Also used by the attract replay; only the round screen adds the meaning. */
export function Verdict({
  verdict,
  kind = 'hold',
  explain = false,
  outcomes = null,
}: {
  verdict: VerdictEvent
  kind?: RoundKind
  explain?: boolean
  outcomes?: QuestionOutcomes | null
}) {
  const reduced = useReducedMotion() ?? false
  // PRD 8.5: the word replaces the block with a left-to-right clip reveal; reduced motion fades.
  const reveal = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: REDUCED }
    : {
        initial: { clipPath: 'inset(0% 100% 0% 0%)' },
        animate: { clipPath: 'inset(0% 0% 0% 0%)' },
        transition: { duration: VERDICT_REVEAL_S, ease: EASE_OUT },
      }
  const answers = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    transition: reduced ? REDUCED : { duration: ENTER_S, delay: VERDICT_REVEAL_S },
  }
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <motion.div {...reveal}>
          <VerdictMark outcome={verdict.outcome} kind={kind} />
        </motion.div>
        {explain && (
          <motion.div {...answers}>
            <HowWeDecided verdict={verdict} kind={kind} />
          </motion.div>
        )}
      </div>
      <motion.dl {...answers} className={`grid gap-6 ${explain ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]' : 'grid-cols-2'}`}>
        <Answer label={copy.verdict.finalAnswer} value={verdict.final_answer} />
        <Answer label={copy.verdict.goldAnswer} value={verdict.gold_answer} />
        {explain && <RarityCell outcomes={outcomes} outcome={verdict.outcome} />}
      </motion.dl>
    </div>
  )
}

/** Top of the instrument: waiting, model replying, then the verdict with both answers (PRD 7.1 step 5). */
export function VerdictBlock({ phase, verdict, kind, outcomes }: VerdictBlockProps) {
  return (
    <div aria-live="assertive" className={`flex flex-col justify-center ${BLOCK_HEIGHT}`}>
      {verdict ? <Verdict verdict={verdict} kind={kind} explain outcomes={outcomes} /> : <Status phase={phase} />}
    </div>
  )
}
