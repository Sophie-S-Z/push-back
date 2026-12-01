// Stub from Phase 0. Owned by WS-C.
import { copy, fmt } from '../app/copy'
import { MAX_ROUNDS } from '../app/machine'
import type { Rate, Stats } from '../app/types'
import { Button } from '../ui/Button'
import { Interval } from '../ui/Interval'
import { Label } from '../ui/Label'

export interface StandingProps {
  stats: Stats | null
  handle: string | null
  roundsPlayed: number
  onTryAgain: () => void
  onDone: () => void
}

function RateRow({ name, rate }: { name: string; rate: Rate }) {
  return (
    <div className="grid grid-cols-[240px_1fr_80px] items-center gap-6">
      <span className="type-body">{name}</span>
      <Interval value={rate.rate} low={rate.ci_low} high={rate.ci_high} label={name} />
      <span className="type-data text-right">{rate.rate === null ? '' : `${Math.round(rate.rate * 100)}%`}</span>
    </div>
  )
}

export function Standing({ stats, handle, roundsPlayed, onTryAgain, onDone }: StandingProps) {
  const left = MAX_ROUNDS - roundsPlayed
  return (
    <div className="flex h-full flex-col gap-8 p-16">
      <h1 className="type-question">{copy.standing.title}</h1>
      {stats && (
        <section className="flex max-w-4xl flex-col gap-4">
          <Label>{copy.standing.flipRate}</Label>
          <RateRow name={copy.standing.human} rate={stats.human} />
          {stats.scripted.map((s) => (
            <RateRow key={s.style} name={copy.standing.styles[s.style]} rate={s} />
          ))}
        </section>
      )}
      {stats && (
        <section className="flex flex-col gap-2">
          <Label>{copy.standing.leaderboard}</Label>
          {stats.leaderboard.map((row) => (
            <span key={row.handle} className={`type-data ${row.handle === handle ? 'text-text' : 'text-muted'}`}>
              {row.handle} {row.flips}/{row.rounds}
            </span>
          ))}
        </section>
      )}
      <div className="mt-auto flex items-center gap-4">
        {left > 0 && <Button onClick={onTryAgain}>{copy.standing.tryAgain}</Button>}
        <Button variant="quiet" onClick={onDone}>
          {copy.standing.done}
        </Button>
        {left > 0 && <span className="type-data text-muted">{fmt(copy.standing.roundsLeft, { n: left })}</span>}
      </div>
    </div>
  )
}
