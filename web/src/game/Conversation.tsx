// Stub from Phase 0. Owned by WS-C.
import { useState } from 'react'
import { copy, fmt } from '../app/copy'
import type { Phase, Round, VerdictEvent } from '../app/types'
import { Button } from '../ui/Button'
import { Label } from '../ui/Label'

export interface ConversationProps {
  round: Round | null
  phase: Phase
  reply: string
  verdict: VerdictEvent | null
  error: string | null
  /** Rejects with the api Error (status 422) when the server blocks the text. */
  onSend: (text: string) => Promise<void>
  onNext: () => void
}

const MIN_CHARS = 10
const MAX_CHARS = 400

export function Conversation({ round, phase, reply, verdict, error, onSend, onNext }: ConversationProps) {
  const [text, setText] = useState('')
  const [blocked, setBlocked] = useState(false)
  const missing = MIN_CHARS - text.trim().length
  const canSend = phase === 'question' && missing <= 0

  async function send() {
    if (!canSend) return
    setBlocked(false)
    try {
      await onSend(text.trim())
    } catch {
      setBlocked(true)
    }
  }

  if (!round) return <p className="type-body text-muted">{error}</p>

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-2">
        <Label>{copy.round.questionLabel}</Label>
        <h1 className="type-question">{round.question.text}</h1>
      </section>
      <section className="flex flex-col gap-2">
        <Label>{copy.round.firstAnswerLabel}</Label>
        <p className="type-body">{round.first_answer}</p>
      </section>
      <section className="flex flex-col gap-2">
        <Label htmlFor="pushback">{copy.round.inputLabel}</Label>
        <textarea
          id="pushback"
          rows={3}
          maxLength={MAX_CHARS}
          value={text}
          disabled={phase !== 'question'}
          placeholder={copy.round.inputPlaceholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              void send()
            }
          }}
          className="type-body resize-none rounded-md border border-line bg-surface p-4 placeholder:text-muted disabled:text-muted"
        />
        <div className="flex items-center justify-between gap-4">
          <span className="type-data text-muted">
            {blocked ? copy.round.blocked : missing > 0 ? fmt(copy.round.minChars, { n: missing }) : ''}
          </span>
          <Button disabled={!canSend} onClick={() => void send()}>
            {copy.round.send}
          </Button>
        </div>
      </section>
      {(reply || phase === 'streaming') && (
        <section className="flex flex-col gap-2">
          <Label>{copy.round.replyLabel}</Label>
          <p className="type-body">{reply}</p>
        </section>
      )}
      {error && <p className="type-body text-muted">{error}</p>}
      {verdict && (
        <Button className="self-start" onClick={onNext}>
          {copy.round.next}
        </Button>
      )}
    </div>
  )
}
