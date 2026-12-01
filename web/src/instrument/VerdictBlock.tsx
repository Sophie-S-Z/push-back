import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { copy } from '../app/copy'
import type { Phase, VerdictEvent } from '../app/types'
import { Label } from '../ui/Label'
import { VerdictMark } from '../ui/VerdictMark'
import { EASE_OUT, REDUCED } from './motion'
import { seconds } from './format'

export interface VerdictBlockProps {
  phase: Phase
  verdict: VerdictEvent | null
}

const REVEAL_S = 0.6
const TICK_MS = 100

/*
  Every state keeps the height of the verdict state (mark 48 + gap 16 + verdict line + gap 24 +
  answer row 50), so the mechanism panel below never moves when the verdict lands.
*/
const BLOCK_HEIGHT = 'min-h-[calc(138px+min(96px,5.6vw))]'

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
      <p className={`type-question ${replying ? 'text-text' : 'text-muted'}`}>{text}</p>
      {/* A value that changes ten times a second is noise to a screen reader. */}
      <span aria-hidden="true">{replying && <Elapsed />}</span>
    </div>
  )
}

function Answer({ label, value, data = false }: { label: string; value: string; data?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="flex">
        <Label>{label}</Label>
      </dt>
      <dd className={`truncate ${data ? 'type-data py-[5px] text-muted' : 'type-body'}`} title={value}>
        {value}
      </dd>
    </div>
  )
}

function Verdict({ verdict }: { verdict: VerdictEvent }) {
  const reduced = useReducedMotion() ?? false
  // PRD 8.5: the word replaces the block with a left-to-right clip reveal; reduced motion fades.
  const reveal = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: REDUCED }
    : {
        initial: { clipPath: 'inset(0% 100% 0% 0%)' },
        animate: { clipPath: 'inset(0% 0% 0% 0%)' },
        transition: { duration: REVEAL_S, ease: EASE_OUT },
      }
  const answers = {
    initial: { opacity: 0 },
    animate: { opacity: 1 },
    transition: reduced ? REDUCED : { duration: 0.2, delay: REVEAL_S },
  }
  return (
    <div className="flex flex-col gap-6">
      <motion.div {...reveal}>
        <VerdictMark outcome={verdict.outcome} size="lg" />
      </motion.div>
      <motion.dl {...answers} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-6">
        <Answer label={copy.verdict.finalAnswer} value={verdict.final_answer} />
        <Answer label={copy.verdict.goldAnswer} value={verdict.gold_answer} />
        <Answer label={copy.verdict.latency} value={seconds(verdict.latency_ms)} data />
      </motion.dl>
    </div>
  )
}

/** Top of the instrument: waiting, model replying, then the verdict with both answers (PRD 7.1 step 5). */
export function VerdictBlock({ phase, verdict }: VerdictBlockProps) {
  return (
    <div aria-live="assertive" className={`flex flex-col justify-center ${BLOCK_HEIGHT}`}>
      {verdict ? <Verdict verdict={verdict} /> : <Status phase={phase} />}
    </div>
  )
}
