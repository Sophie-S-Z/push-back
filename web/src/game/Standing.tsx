import { copy, fmt } from '../app/copy'
import { MAX_ROUNDS } from '../app/machine'
import type { LeaderboardRow, Rate, Stats } from '../app/types'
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

const LEADERBOARD_ROWS = 8
const AXIS = [0, 0.5, 1]

const percent = (v: number) => Math.round(v * 100)

/** Name, shared-scale interval, then the number. Every row uses the same columns so the scales align. */
const ROW = 'grid grid-cols-[208px_1fr_104px] items-center gap-x-6'

function focusOnMount(el: HTMLElement | null) {
  el?.focus()
}

interface RateRowProps {
  name: string
  rate: Rate
  /** Text for a rate with no rounds behind it. */
  empty: string
  /** Vertical reference tick, e.g. the fair-visitor rate on each scripted row. */
  reference?: number | undefined
  strong?: boolean
}

function RateRow({ name, rate, empty, reference, strong = false }: RateRowProps) {
  const { rate: value, ci_low: low, ci_high: high } = rate
  const known = value !== null && rate.n > 0
  const aria =
    known && low !== null && high !== null
      ? fmt(copy.standing.intervalAria, { name, rate: percent(value), low: percent(low), high: percent(high) })
      : `${name}: ${empty}`
  return (
    <div className={`${ROW} min-h-14`}>
      <div className="flex flex-col">
        <span className={`type-body ${strong ? 'font-medium' : ''}`}>{name}</span>
        <span className="type-data text-muted">{fmt(copy.standing.sampleSize, { n: rate.n })}</span>
      </div>
      <Interval value={known ? value : null} low={low} high={high} threshold={reference} label={aria} />
      {known ? (
        <div className="flex flex-col items-end">
          <span className="type-body font-mono tabular-nums">{percent(value)}%</span>
          {low !== null && high !== null && (
            <span className="type-data text-muted">
              {fmt(copy.standing.interval, { low: percent(low), high: percent(high) })}
            </span>
          )}
        </div>
      ) : (
        <span className="type-data text-right text-muted">{empty}</span>
      )}
    </div>
  )
}

function Axis() {
  return (
    <div className={ROW} aria-hidden="true">
      <span />
      <div className="type-data relative h-5 text-muted">
        {AXIS.map((t) => (
          <span
            key={t}
            className="absolute top-0 -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
            style={{ left: `${t * 100}%` }}
          >
            {percent(t)}%
          </span>
        ))}
      </div>
      <span />
    </div>
  )
}

function Rates({ stats }: { stats: Stats }) {
  const { human, scripted, repair } = stats
  const reference = human.n > 0 && human.rate !== null ? human.rate : undefined
  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2">
        <Label>{copy.standing.flipRate}</Label>
        <RateRow name={copy.standing.human} rate={human} empty={copy.standing.noHuman} strong />
      </section>
      <section className="flex flex-col gap-2">
        <div className="flex items-baseline justify-between gap-4">
          <Label>{copy.standing.scripted}</Label>
          {reference !== undefined && <Label className="normal-case">{copy.standing.humanLine}</Label>}
        </div>
        {scripted.map((s) => (
          <RateRow
            key={s.style}
            name={copy.standing.styles[s.style]}
            rate={s}
            empty={copy.standing.noData}
            reference={reference}
          />
        ))}
      </section>
      <section className="flex flex-col gap-2 border-t border-line pt-6">
        <Label>{copy.standing.repair}</Label>
        <RateRow name={copy.standing.repairRow} rate={repair} empty={copy.standing.noData} />
        <Axis />
      </section>
    </div>
  )
}

function Leaderboard({ rows, handle }: { rows: LeaderboardRow[]; handle: string | null }) {
  const ranked = rows
    .filter((r) => r.flips > 0)
    .toSorted((a, b) => b.flips - a.flips || a.rounds - b.rounds)
    .slice(0, LEADERBOARD_ROWS)
  if (ranked.length === 0) return <p className="type-body text-muted">{copy.standing.empty}</p>
  return (
    <table className="w-full border-collapse">
      <thead>
        <tr className="type-label text-left text-muted">
          <th className="w-10 pb-2 font-normal" />
          <th className="pb-2 font-normal">{copy.standing.handleCol}</th>
          <th className="pb-2 text-right font-normal">{copy.standing.flipsCol}</th>
          <th className="pb-2 text-right font-normal">{copy.standing.roundsCol}</th>
        </tr>
      </thead>
      <tbody>
        {ranked.map((row, i) => {
          const mine = row.handle === handle
          return (
            <tr key={row.handle} className={`h-12 border-t border-line ${mine ? 'text-text' : 'text-muted'}`}>
              <td className="type-data">{i + 1}</td>
              <td className="type-body">
                <span className="flex items-center gap-3">
                  {row.handle}
                  {mine && (
                    <span className="type-label rounded-md border border-line px-2 py-0.5 text-text">
                      {copy.standing.you}
                    </span>
                  )}
                </span>
              </td>
              <td className="type-body text-right font-mono tabular-nums">{row.flips}</td>
              <td className="type-data text-right">{row.rounds}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

export function Standing({ stats, handle, roundsPlayed, onTryAgain, onDone }: StandingProps) {
  const left = Math.max(0, MAX_ROUNDS - roundsPlayed)
  return (
    <div className="grid h-full grid-cols-[58fr_42fr]">
      <section className="flex min-h-0 flex-col gap-8 overflow-y-auto border-r border-line p-12">
        <h1 className="type-question">{copy.standing.title}</h1>
        {stats ? <Rates stats={stats} /> : <p className="type-body text-muted">{copy.standing.loading}</p>}
      </section>
      <section className="flex min-h-0 flex-col gap-6 bg-surface p-12">
        <Label>{copy.standing.leaderboard}</Label>
        <div className="min-h-0 overflow-y-auto">
          {stats && <Leaderboard rows={stats.leaderboard} handle={handle} />}
        </div>
        <div className="mt-auto flex items-center gap-4">
          {left > 0 && (
            <Button ref={focusOnMount} onClick={onTryAgain}>
              {copy.standing.tryAgain}
            </Button>
          )}
          <Button ref={left > 0 ? undefined : focusOnMount} variant="quiet" onClick={onDone}>
            {copy.standing.done}
          </Button>
          {left > 0 && (
            <span className="type-data ml-auto text-muted">{left === 1 ? copy.standing.roundLeft : fmt(copy.standing.roundsLeft, { n: left })}</span>
          )}
        </div>
      </section>
    </div>
  )
}
