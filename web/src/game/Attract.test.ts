import { describe, expect, it } from 'vitest'
import type { ReplayRecord } from '../app/types'
import { frameAt, nextChange } from './Attract'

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
