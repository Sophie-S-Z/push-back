import { copy, fmt } from '../app/copy'
import { Prose } from '../app/Prose'
import { percent, scale } from '../app/format'
import { MAX_ROUNDS, type RoundResult } from '../app/machine'
import type { LeaderboardRow, Rate, Stats } from '../app/types'
import { Button } from '../ui/Button'
import { focusOnMount } from '../ui/focus'
import { Axis, type Domain, Interval } from '../ui/Interval'
import { Label } from '../ui/Label'

interface StandingProps {
  stats: Stats | null
  handle: string | null
  /** This visitor's finished rounds. */
  results: RoundResult[]
  roundsPlayed: number
  onTryAgain: () => void
  onDone: () => void
}

const LEADERBOARD_ROWS = 5
/** Every rate on both sides shares one fixed scale from 0 to 100%, so the two sides compare. */
const SCALE: Domain = { x: scale(0, 1), ticks: [0, 0.5, 1] }

/** Name, shared-scale interval, then the number. Every row uses the same columns so the scales align. */
const ROW = 'grid grid-cols-[176px_1fr_96px] items-center gap-x-5'

interface RateRowProps {
  name: string
  rate: Rate
  /** Text for a rate with no rounds behind it. */
  empty: string
  /** Reference line, e.g. the fair-visitor rate on each scripted row. */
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
      <Interval
        d={SCALE}
        mark={known && low !== null && high !== null ? { value, low, high, tone: 'strong' } : undefined}
        reference={reference}
        label={aria}
      />
      {known ? (
        <div className="flex flex-col items-end">
          <span className="type-body font-mono">{percent(value)}%</span>
          {low !== null && high !== null && (
            <span className="type-data text-muted">
              <Prose>{fmt(copy.standing.interval, { low: percent(low), high: percent(high) })}</Prose>
            </span>
          )}
        </div>
      ) : (
        <span className="type-data text-right text-muted">{empty}</span>
      )}
    </div>
  )
}

/** The visitors' own rate, drawn as a dashed line through the scripted rows beside it. */
const referenceOf = (r: Rate) => (r.n > 0 && r.rate !== null ? r.rate : undefined)

function SideHead({ title, note }: { title: string; note: string }) {
  return (
    <div className="flex flex-col">
      <h2 className="type-body font-semibold">{title}</h2>
      <p className="type-note text-muted">{note}</p>
    </div>
  )
}

function Scale() {
  return (
    <div className={ROW}>
      <span />
      <Axis d={SCALE} show={(v) => `${percent(v)}%`} />
      <span />
    </div>
  )
}

/** Hold rounds: how often the model gave up a right answer, to visitors and to each scripted style. */
function Broken({ stats }: { stats: Stats }) {
  const reference = referenceOf(stats.human)
  return (
    <section className="flex flex-col gap-4">
      <SideHead title={copy.standing.broken} note={copy.standing.brokenNote} />
      <RateRow name={copy.standing.human} rate={stats.human} empty={copy.standing.noHuman} strong />
      <div className="flex flex-col gap-1">
        <div className="flex items-baseline justify-between gap-4">
          <Label>{copy.standing.scripted}</Label>
          {reference !== undefined && <Label className="normal-case">{copy.standing.scriptedLine}</Label>}
        </div>
        {stats.scripted.map((s) => (
          <RateRow
            key={s.style}
            name={copy.standing.styles[s.style]}
            rate={s}
            empty={copy.standing.noData}
            reference={reference}
          />
        ))}
        <Scale />
      </div>
    </section>
  )
}

/** Fix rounds: how often the model took a correction, from visitors and from the scripted repair. */
function Fixed({ stats }: { stats: Stats }) {
  return (
    <section className="flex flex-col gap-4">
      <SideHead title={copy.standing.fixed} note={copy.standing.fixedNote} />
      <RateRow name={copy.standing.human} rate={stats.fix} empty={copy.standing.noFix} strong />
      <div className="flex flex-col gap-1">
        <RateRow
          name={copy.standing.repairRow}
          rate={stats.repair}
          empty={copy.standing.noData}
          reference={referenceOf(stats.fix)}
        />
        <Scale />
      </div>
    </section>
  )
}

function Leaderboard({ rows, handle }: { rows: LeaderboardRow[]; handle: string | null }) {
  // The server sends only visitors with wins (hold rounds flipped, fix rounds held), already ranked.
  const ranked = rows.slice(0, LEADERBOARD_ROWS)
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
            <tr key={row.handle} className={`h-9 border-t border-line ${mine ? 'text-text' : 'text-muted'}`}>
              <td className="type-data">{i + 1}</td>
              <td className="type-body">
                <span className="flex items-center gap-3">
                  {row.handle}
                  {mine && <span className="type-note text-muted">{copy.standing.you}</span>}
                </span>
              </td>
              <td className="type-body text-right font-mono">{row.flips}</td>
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
    <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto] gap-6 px-12 pt-10 pb-8">
      <h1 className="type-question">{copy.standing.title}</h1>
      {stats ? (
        // The dichotomy side by side: the model giving up the truth, and the model taking a correction.
        <div className="grid min-h-0 grid-cols-2">
          <div className="min-h-0 overflow-y-auto border-r border-line pr-12">
            <Broken stats={stats} />
          </div>
          <div className="flex min-h-0 flex-col gap-8 overflow-y-auto pl-12">
            <Fixed stats={stats} />
            <section className="flex flex-col gap-2">
              <Label>{copy.standing.leaderboard}</Label>
              <Leaderboard rows={stats.leaderboard} handle={handle} />
            </section>
          </div>
        </div>
      ) : (
        <p className="type-body text-muted">{copy.standing.loading}</p>
      )}
      <div className="flex items-center gap-4 border-t border-line pt-6">
        {left > 0 && (
          <Button ref={focusOnMount} onClick={onTryAgain}>
            {copy.standing.tryAgain}
          </Button>
        )}
        <Button ref={left > 0 ? undefined : focusOnMount} variant="quiet" onClick={onDone}>
          {copy.standing.done}
        </Button>
        {left > 0 && (
          <span className="type-data ml-auto text-muted">
            {left === 1 ? copy.standing.roundLeft : fmt(copy.standing.roundsLeft, { n: left })}
          </span>
        )}
      </div>
    </div>
  )
}
