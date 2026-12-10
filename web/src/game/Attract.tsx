import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useEffectEvent, useState } from 'react'
import { copy, fmt } from '../app/copy'
import { plain } from '../app/format'
import { EASE_OUT, ENTER_S, REDUCED } from '../app/motion'
import type { Rate, ReplayRecord, Stats, VerdictEvent } from '../app/types'
import { Verdict } from '../instrument/VerdictBlock'
import { Button } from '../ui/Button'
import { focusOnMount } from '../ui/focus'
import { Kbd } from '../ui/Kbd'
import { Label } from '../ui/Label'
import demoQr from './assets/demo-qr.svg'
import { Caret, Turn } from './Turn'

interface AttractProps {
  records: ReplayRecord[]
  /** /api/stats, for the crowd line. Null until it loads. */
  crowd: Stats | null
  onStart: () => void
}

interface Forms {
  zero?: string
  one: string
  other: string
}

function plural(n: number, forms: Forms): string {
  if (n === 0 && forms.zero !== undefined) return forms.zero
  return n === 1 ? forms.one : fmt(forms.other, { n })
}

/** Rounds behind a rate that went the visitor's way: rate × n, rounded back to a whole count. */
const wins = (r: Rate) => (r.n > 0 && r.rate !== null ? Math.round(r.rate * r.n) : 0)

/**
 * PRD v2 U3: one line on how the crowd is doing, from /api/stats. `human` counts hold rounds and
 * `fix` counts fix rounds; a side nobody has played yet is left out. Null when nobody has played.
 */
export function tickerText(stats: Stats): string | null {
  const t = copy.attract.ticker
  const total = stats.human.n + stats.fix.n
  if (total === 0) return null
  const clauses = [
    ...(stats.human.n > 0 ? [plural(wins(stats.human), t.gaveIn)] : []),
    ...(stats.fix.n > 0 ? [plural(wins(stats.fix), t.accepted)] : []),
  ]
  const [a = '', b] = clauses
  const said = b === undefined ? fmt(t.one, { a }) : fmt(t.both, { a, b })
  return `${plural(total, t.arguments)} ${said}`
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

export function Attract({ records, crowd, onStart }: AttractProps) {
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

  const ticker = crowd ? tickerText(crowd) : null

  return (
    <div className="grid h-full grid-rows-[auto_1fr]">
      <header className="relative grid grid-cols-[minmax(0,1fr)_auto] items-start gap-12 px-12 pt-10 pb-8">
        <div className="flex flex-col items-start">
          <h1 className="type-display max-w-[13em] text-balance">
            {/* Full capitals here: small capitals shrink "AI" visibly at display size. */}
            {copy.attract.headline}
          </h1>
          {/* The line keeps its height while hidden, so Start never moves when the first round lands. */}
          <p className="type-body mt-3 min-h-[30px] whitespace-nowrap text-muted" aria-live="polite">
            {ticker}
          </p>
          <div className="mt-8 flex items-center gap-4">
            <Button ref={focusOnMount} onClick={onStart} className="min-w-40">
              {copy.attract.start}
            </Button>
            <Kbd>{copy.attract.enterKey}</Kbd>
          </div>
          <p className="type-note mt-4 text-muted">{copy.attract.logged}</p>
        </div>
        {/* The static build is the public demo itself, so it does not point to itself. */}
        {import.meta.env.VITE_STATIC !== '1' && <DemoLink />}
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

/**
 * PRD v2 U6: the public demo, for later. 29 modules plus a two-module light margin at 7 px each,
 * so a phone reads it from 1.5 m; the SVG was made once with segno and is committed as is.
 */
function DemoLink() {
  return (
    <figure className="flex items-start gap-6">
      <figcaption className="flex flex-col items-end gap-1 pt-1 text-right">
        <span className="type-body">{copy.attract.qrLabel}</span>
        <span className="type-data whitespace-nowrap text-muted">{copy.attract.qrUrl}</span>
      </figcaption>
      <img src={demoQr} alt="" width={231} height={231} className="block size-[231px] rounded-md" />
    </figure>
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
