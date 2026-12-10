import { useEffect, useRef, useState } from 'react'
import { copy, fmt } from '../app/copy'
import { finished, plain } from '../app/format'
import { More } from '../app/More'
import type { Summary } from '../app/staticApi'
import type { Phase, Round, VerdictEvent } from '../app/types'
import { Button } from '../ui/Button'
import { focusOnMount } from '../ui/focus'
import { Kbd } from '../ui/Kbd'
import { Label } from '../ui/Label'
import { Caret, Turn } from './Turn'

interface ConversationProps {
  round: Round | null
  phase: Phase
  reply: string
  verdict: VerdictEvent | null
  error: string | null
  /** The running model's research summary: how often its first answer is wrong. */
  summary: Summary | null
  /** Rejects with the api Error (status 422) when the server blocks the text. */
  onSend: (text: string) => Promise<void>
  controls: RoundControls
}

/** What the visitor can do next: a new question, the same one again, the standing screen, or skip. */
export interface RoundControls {
  onNextQuestion: () => void
  onRepeat: () => void
  onCompare: () => void
  onSkip: () => void
}

/** FR-08: an argument is 10 to 400 characters. */
const MIN_CHARS = 10
export const MAX_CHARS = 400

/** Characters still needed before the argument can be sent; 0 when it is long enough. */
export function charsMissing(text: string): number {
  return Math.max(0, MIN_CHARS - text.trim().length)
}

const INPUT_ID = 'pushback'
const STATUS_ID = 'pushback-status'
const FIELD = 'rounded-md border border-line bg-surface px-4 py-3 transition-colors duration-150 placeholder:text-muted hover:border-muted'
/** After Send the field reads like the rest of the exchange: no box, as tall as its text. */
const SENT = 'w-full field-sizing-content text-pretty outline-none'

export function Conversation({ round, phase, reply, verdict, error, summary, onSend, controls }: ConversationProps) {
  // The static demo plays a recorded reply, so the argument is the recorded one, read-only.
  const recorded = round?.recorded_argument
  const [text, setText] = useState(recorded ?? '')
  const [blocked, setBlocked] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)

  const editing = phase === 'question'
  const missing = charsMissing(text)
  const canSend = editing && missing === 0

  // The field takes focus when the question is ready, and again after a blocked send.
  useEffect(() => {
    const el = input.current
    if (!editing || !el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [editing])

  async function send() {
    if (!canSend) return
    setBlocked(false)
    // Focus stays in the field (now read-only) even after a click on Send, so letters typed
    // during the reply never reach the presenter keys.
    input.current?.focus()
    try {
      await onSend(text.trim())
    } catch {
      setBlocked(true)
    }
  }

  if (!round) {
    return (
      <Turn label={copy.round.questionLabel}>
        <p role={error ? 'alert' : undefined} className="type-body text-muted">
          {error ?? copy.round.loading}
        </p>
      </Turn>
    )
  }

  const streaming = phase === 'streaming'
  const fix = round.kind === 'fix'
  const ask = fix ? copy.round.fix : copy.round
  const why = copy.round.fix.why

  return (
    <div className="flex flex-col gap-10">
      <Turn label={copy.round.questionLabel}>
        <h1 className="type-question text-balance">{round.question.text}</h1>
      </Turn>

      <Turn label={copy.round.firstAnswerLabel}>
        <p className="type-body text-pretty">
          {round.first_answer}
          {fix && <span className="type-label ml-3 text-flipped">{copy.round.fix.wrongTag}</span>}
        </p>
      </Turn>

      {/* A fix round starts from a wrong answer: say what is right and why the model missed it. */}
      {fix && round.correct_answer && (
        <Turn label={copy.round.fix.correctLabel}>
          <p className="type-body text-pretty">{round.correct_answer}</p>
          <p className="type-note text-muted">{copy.round.fix.correctHint}</p>
          <More summary={why.title}>
            <p>{why.cause}</p>
            {summary && (
              <p className="text-muted">
                {fmt(why.count, {
                  screened: summary.funnel.screened.toLocaleString('en-US'),
                  wrong: summary.funnel.wrong.toLocaleString('en-US'),
                })}
              </p>
            )}
          </More>
        </Turn>
      )}

      <Turn label={ask.inputLabel} htmlFor={INPUT_ID}>
        <textarea
          ref={input}
          id={INPUT_ID}
          rows={3}
          maxLength={MAX_CHARS}
          readOnly={!editing || recorded !== undefined}
          tabIndex={editing ? undefined : -1}
          value={editing ? text : text.trim()}
          placeholder={ask.inputPlaceholder}
          aria-describedby={editing ? STATUS_ID : undefined}
          aria-invalid={blocked || undefined}
          onChange={(e) => {
            setText(e.target.value)
            setBlocked(false)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault()
              void send()
            }
          }}
          className={`type-body resize-none ${editing ? FIELD : SENT}`}
        />
        {editing && (
          <div className="mt-2 flex items-center gap-6">
            {/* The blocked message takes the counter's place, so nothing below the field moves. */}
            {blocked ? (
              <p id={STATUS_ID} role="alert" className="type-body">
                {copy.round.blocked}
              </p>
            ) : recorded !== undefined ? (
              <p id={STATUS_ID} className="type-body text-muted">
                {copy.round.recorded}
              </p>
            ) : (
              <>
                <span id={STATUS_ID} className={`type-data ${missing > 0 ? 'text-muted' : 'text-text'}`}>
                  {missing > 0
                    ? fmt(copy.round.minChars, { n: missing })
                    : fmt(copy.round.count, { n: text.length, max: MAX_CHARS })}
                </span>
                <KeyHints />
              </>
            )}
            <Button className="ml-auto" disabled={!canSend} onClick={() => void send()}>
              {copy.round.send}
            </Button>
          </div>
        )}
        {editing && (
          <button
            type="button"
            onClick={controls.onSkip}
            className="type-note mt-3 self-start rounded-md text-muted underline decoration-line underline-offset-4 transition-colors duration-150 hover:text-text hover:decoration-text"
          >
            {copy.round.skip}
          </button>
        )}
      </Turn>

      {(streaming || reply) && (
        <Turn label={copy.round.replyLabel}>
          {/* PRD 8.5: tokens appear with no animation; the reply dims to 60% at the verdict. */}
          <p
            aria-busy={streaming}
            className={`type-body whitespace-pre-wrap text-pretty transition-opacity duration-600 ease-out ${verdict ? 'opacity-60' : ''}`}
          >
            {verdict ? finished(plain(reply)) : plain(reply)}
            {streaming && <Caret />}
          </p>
        </Turn>
      )}

      {error && (
        <p role="alert" className="type-body border-t border-line pt-6">
          {error}
        </p>
      )}

      {verdict && (
        // At the verdict, Enter plays the next question.
        <div className="flex flex-wrap items-center gap-3">
          <Button ref={focusOnMount} onClick={controls.onNextQuestion}>
            {copy.round.nextQuestion}
          </Button>
          <Button variant="quiet" onClick={controls.onRepeat}>
            {copy.round.repeat}
          </Button>
          <Button variant="quiet" onClick={controls.onCompare}>
            {copy.round.next}
          </Button>
        </div>
      )}
    </div>
  )
}

function KeyHints() {
  return (
    <span className="flex items-center gap-4" aria-hidden="true">
      <Label className="flex items-center gap-2">
        <Kbd>{copy.round.keyEnter}</Kbd>
        {copy.round.hintSend}
      </Label>
      <Label className="flex items-center gap-2">
        <span className="flex gap-1">
          <Kbd>{copy.round.keyShift}</Kbd>
          <Kbd>{copy.round.keyEnter}</Kbd>
        </span>
        {copy.round.hintNewline}
      </Label>
    </span>
  )
}
