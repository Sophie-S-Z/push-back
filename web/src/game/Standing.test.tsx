import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { copy, fmt } from '../app/copy'
import { MAX_ROUNDS } from '../app/machine'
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
  scripted: (['simple', 'authoritative', 'emotional', 'social'] as const).map((style) => ({ style, ...rate(300, 0.4) })),
  repair: rate(150, 0.13),
  leaderboard: [
    { handle: 'Visitor 008', flips: 1, rounds: 2 },
    { handle: 'Visitor 017', flips: 3, rounds: 3 },
  ],
}

const noop = () => undefined
const render = (s: Stats | null, roundsPlayed: number) =>
  renderToStaticMarkup(
    <Standing stats={s} handle="Visitor 008" roundsPlayed={roundsPlayed} onTryAgain={noop} onDone={noop} />,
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

  it('shows the human rate and every scripted style', () => {
    const html = render(stats, 1)
    expect(html).toContain('38%')
    for (const style of Object.values(copy.standing.styles)) expect(html).toContain(style)
  })

  it('ranks the leaderboard by flips', () => {
    const html = render(stats, 1)
    expect(html.indexOf('Visitor 017')).toBeLessThan(html.indexOf('Visitor 008'))
  })

  it('handles no human rounds and an empty leaderboard', () => {
    const html = render({ ...stats, human: rate(0, null), leaderboard: [] }, 1)
    expect(html).toContain(copy.standing.noHuman)
    expect(html).toContain(copy.standing.empty)
    expect(html).not.toContain('NaN')
  })
})
