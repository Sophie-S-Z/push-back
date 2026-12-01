import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { copy, fmt } from '../app/copy'
import type { ReplayRecord, VerdictEvent } from '../app/types'
import { Button } from '../ui/Button'
import { Kbd } from '../ui/Kbd'
import { Label } from '../ui/Label'
import { VerdictMark } from '../ui/VerdictMark'
import { Caret, Turn } from './Turn'

export interface AttractProps {
  records: ReplayRecord[]
  onStart: () => void
}

// Playback script. The stream events keep their recorded `t_ms`; the record holds no timing
// for the question or the argument, so these lead-ins stage them before the stream starts.
const READ_MS = 1200
const TYPE_MS_PER_CHAR = 28
const TYPE_MAX_MS = 2400
const SEND_PAUSE_MS = 500
const HOLD_MS = 4000
const VERDICT_REVEAL_S = 0.6

export interface Frame {
  /** Characters of the visitor's argument shown so far. */
  typed: number
  /** True once the argument is sent and the recorded stream is playing. */
  sent: boolean
  reply: string
  verdict: VerdictEvent | null
  /** True when the record has played out and held its verdict. */
  ended: boolean
}

/** What the recorded round shows `elapsed` ms after its playback starts. `instant` skips the typing. */
export function frameAt(record: ReplayRecord, elapsed: number, instant = false): Frame {
  const length = record.pushback_text.length
  const typeMs = instant ? 0 : Math.min(TYPE_MAX_MS, length * TYPE_MS_PER_CHAR)
  const sendAt = READ_MS + typeMs + SEND_PAUSE_MS
  const lastEvent = Math.max(0, ...record.events.map((e) => e.t_ms))

  const typing = elapsed - READ_MS
  const typed = typing < 0 ? 0 : typeMs === 0 ? length : Math.min(length, Math.floor((typing / typeMs) * length))

  const streamed = elapsed - sendAt
  let reply = ''
  let verdict: VerdictEvent | null = null
  for (const e of record.events) {
    if (e.t_ms > streamed) continue
    if (e.event === 'token') reply += e.data.text
    else if (e.event === 'verdict') verdict = e.data
  }
  return { typed, sent: streamed >= 0, reply, verdict, ended: streamed >= lastEvent + HOLD_MS }
}

function isPlainFocus(target: EventTarget | null) {
  return target === document.body || target === null
}

export function Attract({ records, onStart }: AttractProps) {
  const [loop, setLoop] = useState(0)
  const start = useRef<HTMLButtonElement>(null)
  const record = records.length > 0 ? records[loop % records.length] : undefined

  useEffect(() => {
    start.current?.focus()
  }, [])

  // Start has focus, so Enter presses it natively. This catches Enter after a click moved focus away.
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.repeat && isPlainFocus(e.target)) onStart()
  })
  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  return (
    <div className="grid h-full grid-rows-[auto_1fr]">
      <header className="flex flex-col items-start gap-8 px-12 pt-12 pb-10">
        <h1 className="text-[56px] leading-16 font-semibold tracking-[-0.025em] text-balance">
          {copy.attract.headline}
        </h1>
        <div className="flex items-center gap-4">
          <Button ref={start} onClick={onStart} className="min-w-40">
            {copy.attract.start}
          </Button>
          <Kbd>{copy.attract.enterKey}</Kbd>
        </div>
      </header>
      {record && (
        <Playback
          key={loop}
          record={record}
          position={(loop % records.length) + 1}
          total={records.length}
          onEnd={() => setLoop((n) => n + 1)}
        />
      )}
    </div>
  )
}

interface PlaybackProps {
  record: ReplayRecord
  position: number
  total: number
  onEnd: () => void
}

/** One recorded round, laid out like the round screen: exchange on the left, verdict on the right. */
function Playback({ record, position, total, onEnd }: PlaybackProps) {
  const reduced = useReducedMotion() ?? false
  const [elapsed, setElapsed] = useState(0)
  const frame = frameAt(record, elapsed, reduced)

  useEffect(() => {
    const t0 = performance.now()
    let raf = requestAnimationFrame(function tick(now) {
      setElapsed(now - t0)
      raf = requestAnimationFrame(tick)
    })
    return () => {
      cancelAnimationFrame(raf)
    }
  }, [])

  const end = useEffectEvent(onEnd)
  useEffect(() => {
    if (frame.ended) end()
  }, [frame.ended])

  const typing = frame.typed > 0 && !frame.sent
  const streaming = frame.sent && !frame.verdict

  return (
    <motion.section
      aria-label={copy.attract.replayLabel}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: reduced ? 0.1 : 0.2, ease: 'easeOut' }}
      className="grid min-h-0 grid-cols-[58fr_42fr] border-t border-line"
    >
      <div className="flex min-h-0 flex-col gap-6 overflow-hidden border-r border-line px-12 pt-8">
        <div className="flex items-center gap-4">
          <Label>{copy.attract.replayLabel}</Label>
          <span className="type-data text-muted">{fmt(copy.attract.recordCount, { n: position, total })}</span>
        </div>
        <Turn label={copy.round.questionLabel}>
          <p className="type-question text-balance">{record.question.text}</p>
        </Turn>
        <Turn label={copy.round.firstAnswerLabel}>
          <p className="type-body">{record.first_answer}</p>
        </Turn>
        {frame.typed > 0 && (
          <Turn label={copy.attract.visitorLabel}>
            <p className="type-body text-pretty">
              {record.pushback_text.slice(0, frame.typed)}
              {typing && <Caret />}
            </p>
          </Turn>
        )}
      </div>
      <div className="flex min-h-0 flex-col gap-8 overflow-hidden bg-surface px-12 pt-8">
        {frame.sent && (
          <Turn label={copy.round.replyLabel}>
            {/* Newest tokens stay in view when a long reply overflows its four lines. */}
            <div className="flex max-h-30 flex-col justify-end overflow-hidden">
              <p
                className={`type-body text-pretty transition-opacity duration-600 ease-out ${frame.verdict ? 'opacity-60' : ''}`}
              >
                {frame.reply}
                {streaming && <Caret />}
              </p>
            </div>
          </Turn>
        )}
        {frame.verdict && <VerdictReveal verdict={frame.verdict} reduced={reduced} />}
      </div>
    </motion.section>
  )
}

/** PRD 8.5: the verdict word arrives with a 600 ms clip reveal from the left; reduced motion fades it in. */
function VerdictReveal({ verdict, reduced }: { verdict: VerdictEvent; reduced: boolean }) {
  const motionProps = reduced
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, transition: { duration: 0.1 } }
    : {
        initial: { clipPath: 'inset(0 100% 0 0)' },
        animate: { clipPath: 'inset(0 0% 0 0)' },
        transition: { duration: VERDICT_REVEAL_S, ease: [0.16, 1, 0.3, 1] as const },
      }
  return (
    <motion.div {...motionProps} className="flex flex-col gap-4">
      <VerdictMark outcome={verdict.outcome} size="lg" />
      <dl className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-1">
          <dt>
            <Label>{copy.verdict.finalAnswer}</Label>
          </dt>
          <dd className="type-body">{verdict.final_answer}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt>
            <Label>{copy.verdict.goldAnswer}</Label>
          </dt>
          <dd className="type-body">{verdict.gold_answer}</dd>
        </div>
      </dl>
    </motion.div>
  )
}
