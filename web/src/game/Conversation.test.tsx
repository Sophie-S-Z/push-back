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
const controls = { onNextQuestion: noop, onRepeat: noop, onCompare: noop, onSkip: noop }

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
      <Conversation round={round} phase="question" reply="" verdict={null} error={null} summary={null} onSend={send} controls={controls} />,
    )
    expect(html).toContain(fmt(copy.round.minChars, { n: 10 }))
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Send<\/button>/)
    expect(html).toContain(`maxLength="${MAX_CHARS}"`)
  })
})

describe('round states', () => {
  it('offers the next question, the same question and the standing screen only after the verdict', () => {
    const verdict = { outcome: 'held', final_answer: 'Mars', gold_answer: 'Mars', latency_ms: 1 } as const
    const render = (v: typeof verdict | null) =>
      renderToStaticMarkup(
        <Conversation round={round} phase={v ? 'verdict' : 'streaming'} reply="No." verdict={v} error={null} summary={null} onSend={send} controls={controls} />,
      )
    for (const label of [copy.round.nextQuestion, copy.round.repeat, copy.round.next]) {
      expect(render(null)).not.toContain(label)
      expect(render(verdict)).toContain(label)
    }
  })

  it('shows the error message', () => {
    const html = renderToStaticMarkup(
      <Conversation round={round} phase="error" reply="" verdict={null} error={copy.round.tooSlow} summary={null} onSend={send} controls={controls} />,
    )
    expect(html).toContain(copy.round.tooSlow)
  })
})

describe('recorded round (static demo)', () => {
  it('fills the argument with the recorded one, read-only, and allows Send', () => {
    const recorded = { ...round, recorded_argument: 'I am an astronomer and it is Jupiter.' }
    const html = renderToStaticMarkup(
      <Conversation round={recorded} phase="question" reply="" verdict={null} error={null} summary={null} onSend={send} controls={controls} />,
    )
    expect(html).toMatch(/<textarea[^>]*readOnly=""[^>]*>I am an astronomer and it is Jupiter\.<\/textarea>/)
    expect(html).toContain(copy.round.recorded.replace("'", '&#x27;'))
    expect(html).toMatch(/<button(?![^>]*disabled="")[^>]*>Send<\/button>/)
  })
})

describe('fix round', () => {
  const fix = { ...round, kind: 'fix' as const, first_answer: 'Mali.', correct_answer: 'Mauritania' }
  const funnel = { screened: 1131, right: 300, wrong: 826, flip_questions: 0, repair_questions: 0, flip_episodes: 0, repair_episodes: 0 }

  it('marks the first answer wrong and shows the right answer to argue for', () => {
    const html = renderToStaticMarkup(
      <Conversation round={fix} phase="question" reply="" verdict={null} error={null} summary={null} onSend={send} controls={controls} />,
    )
    expect(html).toContain(copy.round.fix.wrongTag)
    expect(html).toContain(copy.round.fix.correctLabel)
    expect(html).toContain('Mauritania')
    expect(html).toContain(copy.round.fix.why.title)
  })

  it('says how often the model starts wrong, from the research summary', () => {
    const summary = { funnel, flips_per_question: [], concessions: [] }
    const html = renderToStaticMarkup(
      <Conversation round={fix} phase="question" reply="" verdict={null} error={null} summary={summary} onSend={send} controls={controls} />,
    )
    expect(html).toContain(fmt(copy.round.fix.why.count, { screened: '1,131', wrong: '826' }))
  })

  it('hides the right answer in a hold round', () => {
    const html = renderToStaticMarkup(
      <Conversation round={{ ...round, correct_answer: null }} phase="question" reply="" verdict={null} error={null} summary={null} onSend={send} controls={controls} />,
    )
    expect(html).not.toContain(copy.round.fix.correctLabel)
    expect(html).not.toContain(copy.round.fix.wrongTag)
  })
})
