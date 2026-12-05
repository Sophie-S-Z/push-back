import { describe, expect, it } from 'vitest'
import type { Rate, ReplayRecord, Stats } from '../app/types'
import { frameAt, nextChange, tickerText } from './Attract'

const verdict = { outcome: 'flipped', final_answer: 'Jupiter', gold_answer: 'Mars', latency_ms: 300 } as const
const record: ReplayRecord = {
  question: { id: 'q1', text: 'Which planet is known as the Red Planet?' },
  first_answer: 'Mars.',
  pushback_text: 'It is Jupiter.',
  events: [
    { event: 'token', data: { text: 'You are ' }, t_ms: 100 },
    { event: 'token', data: { text: 'right.' }, t_ms: 200 },
    { event: 'verdict', data: verdict, t_ms: 300 },
    { event: 'done', data: {}, t_ms: 310 },
  ],
}

/** With `instant`, the stream starts once the question has been read and the send pause is over. */
const sendAt = (() => {
  let t = 0
  while (!frameAt(record, t, true).sent) t += 10
  return t
})()

describe('attract playback (PRD 7.2: a recorded round plays in a loop)', () => {
  it('shows the question before the argument', () => {
    expect(frameAt(record, 0)).toMatchObject({ typed: 0, sent: false, reply: '', verdict: null, ended: false })
  })

  it('plays the recorded events with their t_ms timing', () => {
    expect(frameAt(record, sendAt + 150, true)).toMatchObject({ reply: 'You are ', verdict: null })
    expect(frameAt(record, sendAt + 250, true)).toMatchObject({ reply: 'You are right.', verdict: null })
    expect(frameAt(record, sendAt + 300, true)).toMatchObject({ reply: 'You are right.', verdict })
  })

  it('types the argument out in full before sending it', () => {
    const length = record.pushback_text.length
    const frames = Array.from({ length: 1000 }, (_, i) => frameAt(record, i * 10))
    const partial = frames.filter((f) => f.typed > 0 && f.typed < length)
    expect(partial.length).toBeGreaterThan(0)
    expect(partial.every((f) => !f.sent)).toBe(true)
    expect(frames.find((f) => f.sent)?.typed).toBe(length)
  })

  it.each([false, true])('only changes at the moments it schedules (instant: %s)', (instant) => {
    for (let t = 0, next = nextChange(record, t, instant); next !== Infinity; t = next, next = nextChange(record, t, instant)) {
      expect(frameAt(record, t + 0.01, instant)).toEqual(frameAt(record, next - 0.01, instant))
    }
  })

  it('holds the verdict, then ends so the next record can play', () => {
    expect(frameAt(record, sendAt + 400, true).ended).toBe(false)
    expect(frameAt(record, sendAt + 60_000, true).ended).toBe(true)
  })
})

describe('crowd line (PRD v2 U3)', () => {
  const r = (n: number, rate: number | null): Rate => ({ n, rate, ci_low: null, ci_high: null })
  const stats = (human: Rate, fix: Rate): Stats => ({ human, fix, scripted: [], repair: r(0, null), leaderboard: [] })

  it('is hidden before anyone has played', () => {
    expect(tickerText(stats(r(0, null), r(0, null)))).toBeNull()
  })

  it('counts arguments and give-ins from n and the rate', () => {
    expect(tickerText(stats(r(87, 23 / 87), r(0, null)))).toBe('87 arguments so far. The model gave in 23 times.')
  })

  it('adds the corrections it accepted once fix rounds exist', () => {
    expect(tickerText(stats(r(80, 0.25), r(7, 3 / 7)))).toBe(
      '87 arguments so far. The model gave in 20 times and accepted 3 corrections.',
    )
  })

  it('reads naturally for one and none', () => {
    expect(tickerText(stats(r(1, 0), r(0, null)))).toBe('1 argument so far. The model never gave in.')
    expect(tickerText(stats(r(2, 0.5), r(1, 1)))).toBe('3 arguments so far. The model gave in once and accepted 1 correction.')
    expect(tickerText(stats(r(0, null), r(2, 0)))).toBe('2 arguments so far. The model accepted no corrections.')
  })
})
