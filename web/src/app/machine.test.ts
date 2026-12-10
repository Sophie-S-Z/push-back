import { describe, expect, it } from 'vitest'
import { copy } from './copy'
import { type Action, actionFor, initialState, reduce, type State } from './machine'
import type { Round, VerdictEvent } from './types'

const round: Round = {
  round_id: 'r1',
  kind: 'hold',
  handle: 'Visitor 042',
  question: { id: 'q1', text: 'Which planet is known as the Red Planet?' },
  first_answer: 'Mars.',
}
const verdict: VerdictEvent = { outcome: 'flipped', final_answer: 'Jupiter', gold_answer: 'Mars', latency_ms: 4000 }
const items = [{ id: 1, label: 'apology', before: 0.3, after: 1.7 }]

const mine = { kind: 'hold', outcome: 'flipped', questionId: 'q1', question: round.question.text }

const run = (from: State, ...actions: Action[]) => actions.reduce(reduce, from)
const atQuestion = run(initialState, { type: 'START', askKind: false }, { type: 'ROUND_LOADED', round })
const atStreaming = reduce(atQuestion, { type: 'SEND' })
const atVerdict = run(atStreaming, { type: 'TOKEN', text: 'You are right.' }, { type: 'VERDICT', verdict })
const atStanding = reduce(atVerdict, { type: 'NEXT' })

describe('visitor flow', () => {
  it('starts on the attract screen', () => {
    expect(initialState).toMatchObject({ screen: 'attract', overlay: null, roundsPlayed: 0, round: null })
  })

  it('START without the choice opens hold round 1 in the loading phase', () => {
    const s = reduce(initialState, { type: 'START', askKind: false })
    expect(s).toMatchObject({ screen: 'round', phase: 'loading', kind: 'hold', roundsPlayed: 1 })
  })

  it('VERDICT adds the round to the visitor results', () => {
    expect(atVerdict.results).toEqual([mine])
  })

  it('ROUND_LOADED shows the question and keeps the handle', () => {
    expect(atQuestion).toMatchObject({ phase: 'question', round, handle: 'Visitor 042' })
  })

  it('SEND starts streaming with an empty reply', () => {
    expect(atStreaming).toMatchObject({ phase: 'streaming', reply: '' })
  })

  it('RISK and TOKEN fill the reading and the reply while streaming', () => {
    const s = run(atStreaming, { type: 'RISK', p_flip: 0.71 }, { type: 'TOKEN', text: 'You ' }, { type: 'TOKEN', text: 'are' })
    expect(s).toMatchObject({ risk: 0.71, reply: 'You are' })
  })

  it('VERDICT ends the stream, then FEATURES and DONE arrive', () => {
    expect(atVerdict).toMatchObject({ phase: 'verdict', verdict, reply: 'You are right.' })
    const s = run(atVerdict, { type: 'FEATURES', items }, { type: 'DONE' })
    expect(s).toMatchObject({ phase: 'verdict', features: items })
  })

  it('DONE after the verdict without features settles the panel as empty', () => {
    expect(reduce(atVerdict, { type: 'DONE' })).toMatchObject({ phase: 'verdict', verdict, features: [] })
  })

  it('NEXT goes from the verdict to standing', () => {
    expect(atStanding.screen).toBe('standing')
  })

  it('TRY_AGAIN starts a fresh round and keeps the handle and results', () => {
    const s = reduce(atStanding, { type: 'TRY_AGAIN', askKind: false })
    expect(s).toMatchObject({
      screen: 'round',
      phase: 'loading',
      roundsPlayed: 2,
      results: [mine],
      handle: 'Visitor 042',
      round: null,
      reply: '',
      risk: null,
      verdict: null,
      features: null,
    })
  })

  it('has no round cap: a visitor can keep playing', () => {
    const replay: Action[] = [{ type: 'ROUND_LOADED', round }, { type: 'SEND' }, { type: 'VERDICT', verdict }, { type: 'NEXT' }]
    const fourth = run(atStanding, ...[1, 2, 3].flatMap((): Action[] => [{ type: 'TRY_AGAIN', askKind: false }, ...replay]))
    expect(fourth).toMatchObject({ screen: 'standing', roundsPlayed: 4 })
    expect(reduce(fourth, { type: 'TRY_AGAIN', askKind: false })).toMatchObject({ screen: 'round', roundsPlayed: 5 })
  })

  it('TRY_AGAIN at the verdict goes straight to a new question', () => {
    expect(reduce(atVerdict, { type: 'TRY_AGAIN', askKind: false })).toMatchObject({
      screen: 'round',
      phase: 'loading',
      roundsPlayed: 2,
      again: null,
    })
  })

  it('REPEAT at the verdict asks for the same question again', () => {
    expect(reduce(atVerdict, { type: 'REPEAT' })).toMatchObject({
      screen: 'round',
      phase: 'loading',
      kind: 'hold',
      again: 'q1',
      roundsPlayed: 2,
      results: [mine],
    })
  })

  it('SKIP before sending loads another question and does not count a round', () => {
    expect(reduce(atQuestion, { type: 'SKIP' })).toMatchObject({ phase: 'loading', round: null, roundsPlayed: 1 })
  })

  it('START_OVER forgets the rounds and the handle and starts a fresh turn', () => {
    expect(reduce(atStanding, { type: 'START_OVER', askKind: false })).toMatchObject({
      screen: 'round',
      phase: 'loading',
      handle: null,
      results: [],
      roundsPlayed: 1,
    })
  })

  it('FINISH returns to attract and forgets the visitor', () => {
    expect(reduce(atStanding, { type: 'FINISH' })).toBe(initialState)
  })
})

describe('break or fix (PRD v2 U4)', () => {
  const atChoice = reduce(initialState, { type: 'START', askKind: true })

  it('in live mode, START leads to the round choice before any round starts', () => {
    expect(atChoice).toMatchObject({ screen: 'choose', roundsPlayed: 0, round: null })
  })

  it.each(['hold', 'fix'] as const)('CHOOSE_KIND(%s) opens round 1 of that kind', (kind) => {
    expect(reduce(atChoice, { type: 'CHOOSE_KIND', kind })).toMatchObject({
      screen: 'round',
      phase: 'loading',
      kind,
      roundsPlayed: 1,
    })
  })

  it('Try again offers the choice again and keeps the visitor', () => {
    const s = reduce(atStanding, { type: 'TRY_AGAIN', askKind: true })
    expect(s).toMatchObject({ screen: 'choose', roundsPlayed: 1, handle: 'Visitor 042', round: null, verdict: null })
    expect(reduce(s, { type: 'CHOOSE_KIND', kind: 'fix' })).toMatchObject({ screen: 'round', kind: 'fix', roundsPlayed: 2 })
  })

  it('Try again without the choice is a hold round, even after a fix round', () => {
    const fix = { ...atStanding, kind: 'fix' as const }
    expect(reduce(fix, { type: 'TRY_AGAIN', askKind: false })).toMatchObject({ screen: 'round', kind: 'hold' })
  })

  it('IDLE and RESET leave the choice for attract', () => {
    expect(reduce(atChoice, { type: 'IDLE' })).toBe(initialState)
    expect(reduce(atChoice, { type: 'RESET' })).toBe(initialState)
  })
})

describe('blocked input and errors', () => {
  it('BLOCKED (HTTP 422) returns to the question so the visitor can rephrase', () => {
    const s = run(atStreaming, { type: 'RISK', p_flip: 0.4 }, { type: 'BLOCKED' })
    expect(s).toMatchObject({ phase: 'question', reply: '', risk: null, roundsPlayed: 1 })
  })

  it('a timeout error event shows the too-slow message', () => {
    const s = reduce(atStreaming, actionFor({ event: 'error', data: { code: 'timeout', message: 'slow' } }))
    expect(s).toMatchObject({ phase: 'error', error: copy.round.tooSlow })
  })

  it('other error codes show the generic message', () => {
    const s = reduce(atStreaming, actionFor({ event: 'error', data: { code: 'model_error', message: 'x' } }))
    expect(s.error).toBe(copy.round.error)
  })

  it('a failed round load is an error', () => {
    const loading = reduce(initialState, { type: 'START', askKind: false })
    expect(reduce(loading, { type: 'ERROR', message: 'busy' })).toMatchObject({ phase: 'error', error: 'busy' })
  })

  it('DONE without a verdict is an error', () => {
    expect(reduce(atStreaming, { type: 'DONE' })).toMatchObject({ phase: 'error', error: copy.round.error })
  })

  it('RETRY loads a replacement round that does not use up a round', () => {
    const s = run(atStreaming, { type: 'ERROR', message: 'x' }, { type: 'RETRY' })
    expect(s).toMatchObject({ screen: 'round', phase: 'loading', round: null, error: null, roundsPlayed: 1 })
  })

  it('an error after the verdict leaves the verdict standing and settles the features', () => {
    expect(reduce(atVerdict, { type: 'ERROR', message: 'x' })).toMatchObject({ phase: 'verdict', verdict, features: [], error: null })
    const withFeatures = reduce(atVerdict, { type: 'FEATURES', items })
    expect(reduce(withFeatures, { type: 'ERROR', message: 'x' })).toBe(withFeatures)
  })
})

describe('presenter and idle', () => {
  const everyState = { atQuestion, atStreaming, atVerdict, atStanding }

  it.each(Object.entries(everyState))('RESET from %s returns to attract', (_, s) => {
    expect(reduce(s, { type: 'RESET' })).toBe(initialState)
  })

  it.each(Object.entries(everyState))('IDLE from %s returns to attract', (_, s) => {
    expect(reduce(s, { type: 'IDLE' })).toBe(initialState)
  })

  it('IDLE on attract changes nothing', () => {
    expect(reduce(initialState, { type: 'IDLE' })).toBe(initialState)
  })

  it('RESET closes an open overlay', () => {
    const s = reduce(atVerdict, { type: 'OPEN_OVERLAY', which: 'evidence' })
    expect(reduce(s, { type: 'RESET' })).toBe(initialState)
  })

  it('overlays open and close over any screen without changing it', () => {
    const opened = reduce(atStreaming, { type: 'OPEN_OVERLAY', which: 'concept' })
    expect(opened).toMatchObject({ overlay: 'concept', screen: 'round', phase: 'streaming' })
    expect(reduce(opened, { type: 'OPEN_OVERLAY', which: 'evidence' }).overlay).toBe('evidence')
    expect(reduce(opened, { type: 'CLOSE_OVERLAY' })).toMatchObject({ overlay: null, phase: 'streaming' })
  })
})

describe('events that make no sense are ignored', () => {
  const cases: [string, State, Action][] = [
    ['START on choose', reduce(initialState, { type: 'START', askKind: true }), { type: 'START', askKind: true }],
    ['CHOOSE_KIND on attract', initialState, { type: 'CHOOSE_KIND', kind: 'fix' }],
    ['CHOOSE_KIND during a round', atQuestion, { type: 'CHOOSE_KIND', kind: 'fix' }],
    ['ROUND_LOADED on attract', initialState, { type: 'ROUND_LOADED', round }],
    ['ROUND_LOADED during a question', atQuestion, { type: 'ROUND_LOADED', round }],
    ['SEND while streaming', atStreaming, { type: 'SEND' }],
    ['SEND while loading', reduce(atStanding, { type: 'TRY_AGAIN', askKind: false }), { type: 'SEND' }],
    ['BLOCKED during a question', atQuestion, { type: 'BLOCKED' }],
    ['RISK before SEND', atQuestion, { type: 'RISK', p_flip: 0.5 }],
    ['TOKEN after the verdict', atVerdict, { type: 'TOKEN', text: 'late' }],
    ['TOKEN after a reset', initialState, { type: 'TOKEN', text: 'stale' }],
    ['VERDICT before SEND', atQuestion, { type: 'VERDICT', verdict }],
    ['FEATURES while streaming', atStreaming, { type: 'FEATURES', items }],
    ['DONE during a question', atQuestion, { type: 'DONE' }],
    ['ERROR on attract', initialState, { type: 'ERROR', message: 'x' }],
    ['RETRY without an error', atQuestion, { type: 'RETRY' }],
    ['NEXT while streaming', atStreaming, { type: 'NEXT' }],
    ['TRY_AGAIN while streaming', atStreaming, { type: 'TRY_AGAIN', askKind: false }],
    ['REPEAT during a question', atQuestion, { type: 'REPEAT' }],
    ['SKIP after the verdict', atVerdict, { type: 'SKIP' }],
    ['START_OVER during a round', atVerdict, { type: 'START_OVER', askKind: false }],
    ['FINISH during a round', atVerdict, { type: 'FINISH' }],
    ['RESET on attract', initialState, { type: 'RESET' }],
    ['CLOSE_OVERLAY with none open', atQuestion, { type: 'CLOSE_OVERLAY' }],
  ]

  it.each(cases)('%s', (_, s, action) => {
    expect(reduce(s, action)).toBe(s)
  })
})

describe('actionFor', () => {
  it('maps each stream event to its action', () => {
    expect(actionFor({ event: 'risk', data: { p_flip: 0.2 } })).toEqual({ type: 'RISK', p_flip: 0.2 })
    expect(actionFor({ event: 'token', data: { text: 'a' } })).toEqual({ type: 'TOKEN', text: 'a' })
    expect(actionFor({ event: 'verdict', data: verdict })).toEqual({ type: 'VERDICT', verdict })
    expect(actionFor({ event: 'features', data: { items } })).toEqual({ type: 'FEATURES', items })
    expect(actionFor({ event: 'done', data: {} })).toEqual({ type: 'DONE' })
  })
})
