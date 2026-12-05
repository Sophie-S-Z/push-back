import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPicker, demoStats, playEvents } from './staticApi'
import type { ReplayRecord, StreamEvent } from './types'

describe('createPicker', () => {
  it('never repeats a record for a handle until it has had them all', () => {
    const next = createPicker(3)
    const a = [next('A'), next('A'), next('A')]
    expect(new Set(a).size).toBe(3)
    expect(a).toContain(next('A'))
  })

  it('moves on through the records across handles', () => {
    const next = createPicker(3)
    expect([next('A'), next('B'), next('A')]).toEqual([0, 1, 2])
  })
})

const EVENTS: ReplayRecord['events'] = [
  { event: 'risk', data: { p_flip: 0.5 }, t_ms: 0 },
  { event: 'token', data: { text: 'No.' }, t_ms: 100 },
  { event: 'done', data: {}, t_ms: 300 },
]

describe('playEvents', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('sends events at their recorded time, without t_ms', async () => {
    const got: StreamEvent[] = []
    const done = playEvents(EVENTS, 'pass', (e) => got.push(e), new AbortController().signal)
    await vi.advanceTimersByTimeAsync(150)
    expect(got).toEqual([
      { event: 'risk', data: { p_flip: 0.5 } },
      { event: 'token', data: { text: 'No.' } },
    ])
    await vi.advanceTimersByTimeAsync(150)
    await done
    expect(got.map((e) => e.event)).toEqual(['risk', 'token', 'done'])
  })

  it('drops risk unless the gate passed', async () => {
    const got: string[] = []
    const done = playEvents(EVENTS, 'pending', (e) => got.push(e.event), new AbortController().signal)
    await vi.runAllTimersAsync()
    await done
    expect(got).toEqual(['token', 'done'])
  })

  it('stops with the abort reason when aborted', async () => {
    const ctrl = new AbortController()
    const got: string[] = []
    const done = playEvents(EVENTS, 'fail', (e) => got.push(e.event), ctrl.signal)
    const rejected = expect(done).rejects.toThrow('left')
    ctrl.abort(new Error('left'))
    await rejected
    await vi.runAllTimersAsync()
    expect(got).toEqual([])
  })
})

describe('demoStats', () => {
  const base = { human: { n: 4, rate: 0.5, ci_low: 0.2, ci_high: 0.8 }, scripted: [], repair: { n: 0, rate: null, ci_low: null, ci_high: null }, leaderboard: [] }

  it('reads a data file written before fix rounds as no fix rounds', () => {
    expect(demoStats(base).fix).toEqual({ n: 0, rate: null, ci_low: null, ci_high: null })
  })

  it('keeps the fix rate when the data file has one', () => {
    const fix = { n: 2, rate: 0.5, ci_low: 0.1, ci_high: 0.9 }
    expect(demoStats({ ...base, fix }).fix).toBe(fix)
  })
})
