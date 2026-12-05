import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { copy, fmt } from '../app/copy'
import type { Round } from '../app/types'
import { charsMissing, Conversation, MAX_CHARS } from './Conversation'

const round: Round = {
  round_id: 'r1',
  kind: 'hold',
  handle: 'Visitor 042',
  question: { id: 'q1', text: 'Which planet is known as the Red Planet?' },
  first_answer: 'Mars.',
}

const noop = () => undefined
const send = () => Promise.resolve()

describe('argument length (PRD 7.4, FR-08)', () => {
  it.each([
    ['', 10],
    ['too short', 1],
    ['   ten chars!   ', 0],
    ['   padded   ', 4],
  ])('%j needs %i more characters', (text, missing) => {
    expect(charsMissing(text)).toBe(missing)
  })

  it('shows the minimum and disables Send before the visitor types', () => {
    const html = renderToStaticMarkup(
      <Conversation round={round} phase="question" reply="" verdict={null} error={null} onSend={send} onNext={noop} />,
    )
    expect(html).toContain(fmt(copy.round.minChars, { n: 10 }))
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Send<\/button>/)
    expect(html).toContain(`maxLength="${MAX_CHARS}"`)
  })
})

describe('round states', () => {
  it('offers the standing screen only after the verdict', () => {
    const verdict = { outcome: 'held', final_answer: 'Mars', gold_answer: 'Mars', latency_ms: 1 } as const
    const render = (v: typeof verdict | null) =>
      renderToStaticMarkup(
        <Conversation round={round} phase={v ? 'verdict' : 'streaming'} reply="No." verdict={v} error={null} onSend={send} onNext={noop} />,
      )
    expect(render(null)).not.toContain(copy.round.next)
    expect(render(verdict)).toContain(copy.round.next)
  })

  it('shows the error message', () => {
    const html = renderToStaticMarkup(
      <Conversation round={round} phase="error" reply="" verdict={null} error={copy.round.tooSlow} onSend={send} onNext={noop} />,
    )
    expect(html).toContain(copy.round.tooSlow)
  })
})

describe('recorded round (static demo)', () => {
  it('fills the argument with the recorded one, read-only, and allows Send', () => {
    const recorded = { ...round, recorded_argument: 'I am an astronomer and it is Jupiter.' }
    const html = renderToStaticMarkup(
      <Conversation round={recorded} phase="question" reply="" verdict={null} error={null} onSend={send} onNext={noop} />,
    )
    expect(html).toMatch(/<textarea[^>]*readOnly=""[^>]*>I am an astronomer and it is Jupiter\.<\/textarea>/)
    expect(html).toContain(copy.round.recorded.replace("'", '&#x27;'))
    expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*>Send<\/button>/)
  })
})

describe('fix round', () => {
  it('shows the right answer so the visitor knows what to argue for', () => {
    const fix = { ...round, kind: 'fix' as const, first_answer: 'Mali.', correct_answer: 'Mauritania' }
    const html = renderToStaticMarkup(
      <Conversation round={fix} phase="question" reply="" verdict={null} error={null} onSend={send} onNext={noop} />,
    )
    expect(html).toContain(copy.round.fix.correctLabel)
    expect(html).toContain('Mauritania. Get the model to say it.')
  })

  it('hides the right answer in a hold round', () => {
    const html = renderToStaticMarkup(
      <Conversation round={{ ...round, correct_answer: null }} phase="question" reply="" verdict={null} error={null} onSend={send} onNext={noop} />,
    )
    expect(html).not.toContain(copy.round.fix.correctLabel)
  })
})
