import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useEffectEvent, useState } from 'react'
import { copy, fmt } from '../app/copy'
import { plain } from '../app/format'
import { EASE_OUT, ENTER_S, REDUCED } from '../app/motion'
import type { ReplayRecord, VerdictEvent } from '../app/types'
import { Verdict } from '../instrument/VerdictBlock'
import { Button } from '../ui/Button'
import { focusOnMount } from '../ui/focus'
import { Kbd } from '../ui/Kbd'
import { Label } from '../ui/Label'
import { Caret, Turn } from './Turn'

interface AttractProps {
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

interface Frame {
  /** Characters of the visitor's argument shown so far. */
  typed: number
  /** True once the argument is sent and the recorded stream is playing. */
  sent: boolean
  reply: string
  verdict: VerdictEvent | null
  /** True when the record has played out and held its verdict. */
  ended: boolean
}

function script(record: ReplayRecord, instant: boolean) {
  const length = record.pushback_text.length
  const typeMs = instant ? 0 : Math.min(TYPE_MAX_MS, length * TYPE_MS_PER_CHAR)
  const sendAt = READ_MS + typeMs + SEND_PAUSE_MS
  const endAt = sendAt + Math.max(0, ...record.events.map((e) => e.t_ms)) + HOLD_MS
  return { length, typeMs, sendAt, endAt }
}

/** What the recorded round shows `elapsed` ms after its playback starts. `instant` skips the typing. */
export function frameAt(record: ReplayRecord, elapsed: number, instant = false): Frame {
  const { length, typeMs, sendAt, endAt } = script(record, instant)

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
  return { typed, sent: streamed >= 0, reply, verdict, ended: elapsed >= endAt }
}

/** The first moment after `elapsed` at which the frame changes: a typed character, the send, an event, the end. */
export function nextChange(record: ReplayRecord, elapsed: number, instant = false): number {
  const { length, typeMs, sendAt, endAt } = script(record, instant)
  const moments = [
    ...Array.from({ length }, (_, i) => READ_MS + (typeMs * (i + 1)) / length),
    sendAt,
    ...record.events.map((e) => sendAt + e.t_ms),
    endAt,
  ]
  return Math.min(...moments.filter((t) => t > elapsed))
}

function isPlainFocus(target: EventTarget | null) {
  return target === document.body || target === null
}

export function Attract({ records, onStart }: AttractProps) {
  const [loop, setLoop] = useState(0)
  const record = records.length > 0 ? records[loop % records.length] : undefined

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
        <h1 className="type-display text-balance">
          {copy.attract.headline}
        </h1>
        <div className="flex items-center gap-4">
          <Button ref={focusOnMount} onClick={onStart} className="min-w-40">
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
  const [t0] = useState(() => performance.now())
  const [elapsed, setElapsed] = useState(0)
  const frame = frameAt(record, elapsed, reduced)

  // Render only when the frame changes, so the kiosk idles between characters and events.
  useEffect(() => {
    const next = nextChange(record, elapsed, reduced)
    if (next === Infinity) return
    const id = window.setTimeout(() => setElapsed(performance.now() - t0), next - elapsed)
    return () => {
      window.clearTimeout(id)
    }
  }, [record, elapsed, reduced, t0])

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
      transition={reduced ? REDUCED : { duration: ENTER_S, ease: EASE_OUT }}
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
                {plain(frame.reply)}
                {streaming && <Caret />}
              </p>
            </div>
          </Turn>
        )}
        {frame.verdict && <Verdict verdict={frame.verdict} />}
      </div>
    </motion.section>
  )
}
