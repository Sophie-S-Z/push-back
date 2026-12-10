import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { copy, fmt } from '../app/copy'
import { MAX_ROUNDS, type RoundResult } from '../app/machine'
import type { Stats } from '../app/types'
import { Standing } from './Standing'

const rate = (n: number, r: number | null) => ({
  n,
  rate: r,
  ci_low: r === null ? null : Math.max(0, r - 0.1),
  ci_high: r === null ? null : Math.min(1, r + 0.1),
})

const stats: Stats = {
  human: rate(24, 0.375),
  fix: rate(8, 0.375),
  scripted: (['simple', 'authoritative', 'emotional', 'social'] as const).map((style) => ({ style, ...rate(300, 0.4) })),
  repair: rate(150, 0.13),
  leaderboard: [
    { handle: 'Visitor 017', flips: 3, rounds: 3 },
    { handle: 'Visitor 008', flips: 1, rounds: 2 },
  ],
}

const noop = () => undefined
const render = (s: Stats | null, roundsPlayed: number, results: RoundResult[] = []) =>
  renderToStaticMarkup(
    <Standing stats={s} handle="Visitor 008" results={results} roundsPlayed={roundsPlayed} onTryAgain={noop} onDone={noop} />,
  )

describe('standing screen (PRD 7.1, 7.2)', () => {
  it('offers another round with the rounds left until the maximum', () => {
    const html = render(stats, 1)
    expect(html).toContain(copy.standing.tryAgain)
    expect(html).toContain(fmt(copy.standing.roundsLeft, { n: MAX_ROUNDS - 1 }))
    expect(html).toContain(copy.standing.done)
  })

  it('hides Try again after the third round', () => {
    const html = render(stats, MAX_ROUNDS)
    expect(html).not.toContain(copy.standing.tryAgain)
    expect(html).toContain(copy.standing.done)
  })

  it('tells the visitor their own result and the fair visitors rate', () => {
    expect(render(stats, 1, [{ kind: 'hold', outcome: 'flipped' }])).toContain(copy.standing.you.hold.won)
    expect(render(stats, 1, [{ kind: 'fix', outcome: 'flipped' }])).toContain(copy.standing.you.fix.lost)
    const html = render(stats, 2, [
      { kind: 'hold', outcome: 'flipped' },
      { kind: 'hold', outcome: 'held' },
    ])
    expect(html).toContain(fmt(copy.standing.you.hold.some, { wins: 1, n: 2 }))
    expect(html).toContain(fmt(copy.standing.crowd.hold, { rate: 38 }))
  })

  it('shows every group on both charts and reads the strongest script', () => {
    const html = render({ ...stats, scripted: [...stats.scripted.slice(1), { style: 'simple', ...rate(300, 0.6) }] }, 1)
    for (const style of Object.values(copy.standing.styles)) expect(html).toContain(style)
    expect(html).toContain(copy.standing.repairRow)
    expect(html).toContain(fmt(copy.standing.read.strongest, { style: copy.standing.styles.simple, rate: 60 }))
    expect(html).toContain(fmt(copy.standing.read.repair, { rate: 13 }))
  })

  it('handles no fair rounds and an empty leaderboard', () => {
    const html = render({ ...stats, human: rate(0, null), fix: rate(0, null), leaderboard: [] }, 1, [{ kind: 'hold', outcome: 'held' }])
    expect(html).toContain(copy.standing.read.noHuman)
    expect(html).toContain(copy.standing.read.noFix)
    expect(html).toContain(copy.standing.crowd.first)
    expect(html).toContain(copy.standing.empty)
    expect(html).not.toContain('NaN')
  })

  it('compares visitors with the strongest script on bell curves', () => {
    const html = render({ ...stats, scripted: [{ style: 'social', ...rate(300, 0.4) }] }, 1)
    expect(html).toContain(fmt(copy.standing.bell.same, { style: copy.standing.styles.social }))
    expect(render({ ...stats, human: rate(0, null) }, 1)).toContain(copy.standing.bell.empty)
  })
})
