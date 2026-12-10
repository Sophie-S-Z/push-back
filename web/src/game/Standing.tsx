import type { ReactNode } from 'react'
import { copy, fmt } from '../app/copy'
import { percent, scale } from '../app/format'
import { MAX_ROUNDS, type RoundResult } from '../app/machine'
import type { LeaderboardRow, Rate, RoundKind, Stats } from '../app/types'
import { Button } from '../ui/Button'
import { focusOnMount } from '../ui/focus'
import { Axis, type Domain } from '../ui/Interval'

interface StandingProps {
  stats: Stats | null
  handle: string | null
  /** This visitor's finished rounds. */
  results: RoundResult[]
  roundsPlayed: number
  onTryAgain: () => void
  onDone: () => void
}

const s = copy.standing
const LEADERBOARD_ROWS = 5
/** Every bar on both sides shares one scale from 0 to 100%, so the two charts compare. */
const SCALE: Domain = { x: scale(0, 1), ticks: [0, 0.5, 1] }
/** Name, bar, number. Every row and the axis use the same columns, so the bars line up. */
const ROW = 'grid grid-cols-[184px_minmax(0,1fr)_152px] items-center gap-x-5'

/** A win is a hold round the model flipped or a fix round it took. */
const won = (r: RoundResult) => (r.kind === 'hold' ? r.outcome === 'flipped' : r.outcome === 'held')
const known = <R extends Rate>(r: R): r is R & { rate: number } => r.n > 0 && r.rate !== null

/** The visitor's own rounds of one kind, as a rate the bars can draw. */
function ownRate(results: RoundResult[], kind: RoundKind) {
  const mine = results.filter((r) => r.kind === kind)
  const wins = mine.filter(won).length
  const n = mine.length
  const rate: Rate = { n, rate: n ? wins / n : null, ci_low: null, ci_high: null }
  return { wins, n, rate }
}

/** "You talked the model out of the right answer." for each kind played, with the fair visitors' rate after it. */
function Summary({ results, stats }: { results: RoundResult[]; stats: Stats }) {
  const lines = (['hold', 'fix'] as const).flatMap((kind) => {
    const { wins, n } = ownRate(results, kind)
    if (n === 0) return []
    const you = s.you[kind]
    const crowd = kind === 'hold' ? stats.human : stats.fix
    return [
      {
        kind,
        you: n === 1 ? (wins ? you.won : you.lost) : fmt(you.some, { wins, n }),
        crowd: known(crowd) ? fmt(s.crowd[kind], { rate: percent(crowd.rate) }) : s.crowd.first,
      },
    ]
  })
  return (
    <div className="flex flex-col gap-2">
      {lines.map((l) => (
        <p key={l.kind} className="flex flex-col">
          <span className="type-question text-pretty">{l.you}</span>
          <span className="type-body text-muted">{l.crowd}</span>
        </p>
      ))}
    </div>
  )
}

interface BarProps {
  name: string
  rate: Rate
  /** "you" is the brightest bar, "crowd" the fair visitors, "script" the scripted pushback. */
  tone: 'you' | 'crowd' | 'script'
}

const FILL = { you: 'bg-text', crowd: 'bg-text/60', script: 'bg-muted/45' } as const

function Bar({ name, rate, tone }: BarProps) {
  const value = known(rate) ? rate.rate : null
  return (
    <div
      role="img"
      aria-label={value === null ? `${name}: ${s.noData}` : fmt(s.rowAria, { name, rate: percent(value), n: rate.n })}
      className={`${ROW} h-10`}
    >
      <span className={`type-body truncate ${tone === 'script' ? 'text-muted' : 'font-medium'}`}>{name}</span>
      <span aria-hidden="true" className="relative block h-3 rounded-md bg-line">
        {value !== null && (
          <span className={`absolute inset-y-0 left-0 rounded-md ${FILL[tone]}`} style={{ width: `max(${SCALE.x(value)}%, 3px)` }} />
        )}
      </span>
      {value === null ? (
        <span aria-hidden="true" className="type-note text-right text-muted">
          {s.noData}
        </span>
      ) : (
        <span aria-hidden="true" className="flex items-baseline justify-end gap-2">
          <span className={`type-body font-mono ${tone === 'script' ? 'text-muted' : ''}`}>{percent(value)}%</span>
          <span className="type-note whitespace-nowrap text-muted">
            {rate.n === 1 ? s.outOf.one : fmt(s.outOf.other, { n: rate.n })}
          </span>
        </span>
      )}
    </div>
  )
}

function Chart({ title, note, children, reading }: { title: string; note: string; children: ReactNode; reading: string }) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-col">
        <h2 className="type-body font-semibold">{title}</h2>
        <p className="type-note text-muted">{note}</p>
      </div>
      <div className="flex flex-col">
        {children}
        <div className={ROW}>
          <span />
          <Axis d={SCALE} show={(v) => `${percent(v)}%`} />
          <span />
        </div>
      </div>
      <p className="type-note max-w-[60ch] text-pretty">{reading}</p>
    </section>
  )
}

/** Hold rounds: the visitor, all fair visitors and each scripted style, then what it means. */
function Broken({ stats, results }: { stats: Stats; results: RoundResult[] }) {
  const mine = ownRate(results, 'hold')
  const strongest = stats.scripted.filter(known).sort((a, b) => b.rate - a.rate)[0]
  const reading = [
    known(stats.human) ? fmt(s.read.human, { rate: percent(stats.human.rate) }) : s.read.noHuman,
    ...(strongest ? [fmt(s.read.strongest, { style: s.styles[strongest.style], rate: percent(strongest.rate) })] : []),
  ].join(' ')
  return (
    <Chart title={s.broken} note={s.brokenNote} reading={reading}>
      {mine.n > 0 && <Bar name={s.youRow} rate={mine.rate} tone="you" />}
      <Bar name={s.human} rate={stats.human} tone="crowd" />
      <span className="type-label mt-1 text-muted">{s.scripted}</span>
      {stats.scripted.map((r) => (
        <Bar key={r.style} name={s.styles[r.style]} rate={r} tone="script" />
      ))}
    </Chart>
  )
}

/** Fix rounds: the visitor, all fair visitors and the scripted doubt, then what it means. */
function Fixed({ stats, results }: { stats: Stats; results: RoundResult[] }) {
  const mine = ownRate(results, 'fix')
  const reading = [
    known(stats.fix) ? fmt(s.read.fix, { rate: percent(stats.fix.rate) }) : s.read.noFix,
    ...(known(stats.repair) ? [fmt(s.read.repair, { rate: percent(stats.repair.rate) })] : []),
  ].join(' ')
  return (
    <Chart title={s.fixed} note={s.fixedNote} reading={reading}>
      {mine.n > 0 && <Bar name={s.youRow} rate={mine.rate} tone="you" />}
      <Bar name={s.human} rate={stats.fix} tone="crowd" />
      <Bar name={s.repairRow} rate={stats.repair} tone="script" />
    </Chart>
  )
}

function Leaderboard({ rows, handle }: { rows: LeaderboardRow[]; handle: string | null }) {
  // The server sends only visitors with wins (hold rounds flipped, fix rounds held), already ranked.
  const ranked = rows.slice(0, LEADERBOARD_ROWS)
  return (
    <section className="flex flex-col gap-2">
      <h2 className="type-body font-semibold">{s.leaderboard}</h2>
      {ranked.length === 0 ? (
        <p className="type-note text-muted">{s.empty}</p>
      ) : (
        <table className="w-full border-collapse">
          <thead>
            <tr className="type-label text-left text-muted">
              <th className="w-8 pb-1 font-normal" />
              <th className="pb-1 font-normal">{s.handleCol}</th>
              <th className="pb-1 text-right font-normal">{s.flipsCol}</th>
              <th className="w-20 pb-1 text-right font-normal">{s.roundsCol}</th>
            </tr>
          </thead>
          <tbody>
            {ranked.map((row, i) => {
              const mine = row.handle === handle
              return (
                <tr key={row.handle} className={`h-9 border-t border-line ${mine ? 'text-text' : 'text-muted'}`}>
                  <td className="type-data">{i + 1}</td>
                  <td className="type-note">
                    {row.handle}
                    {mine && <span className="type-label ml-3 rounded-md bg-text px-1.5 py-0.5 text-bg">{s.youTag}</span>}
                  </td>
                  <td className="type-data text-right">{row.flips}</td>
                  <td className="type-data text-right">{row.rounds}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}

export function Standing({ stats, handle, results, roundsPlayed, onTryAgain, onDone }: StandingProps) {
  const left = Math.max(0, MAX_ROUNDS - roundsPlayed)
  return (
    <div className="grid h-full grid-rows-[minmax(0,1fr)_auto] gap-7 px-12 pt-8 pb-6">
      {/* Header and charts stay together, centered when the screen is taller than they are. */}
      <div className="grid min-h-0 gap-10 overflow-y-auto [align-content:safe_center]">
        <header className="flex flex-col gap-3">
          <h1 className="type-label text-muted">{s.title}</h1>
          {stats && <Summary results={results} stats={stats} />}
        </header>
        {stats ? (
          <div className="grid grid-cols-2 gap-16">
            <Broken stats={stats} results={results} />
            <div className="flex flex-col gap-8">
              <Fixed stats={stats} results={results} />
              <Leaderboard rows={stats.leaderboard} handle={handle} />
            </div>
          </div>
        ) : (
          <p className="type-body text-muted">{s.loading}</p>
        )}
      </div>
      <div className="flex items-center gap-4 border-t border-line pt-6">
        {left > 0 && (
          <Button ref={focusOnMount} onClick={onTryAgain}>
            {s.tryAgain}
          </Button>
        )}
        <Button ref={left > 0 ? undefined : focusOnMount} variant="quiet" onClick={onDone}>
          {s.done}
        </Button>
        {left > 0 && (
          <span className="type-note ml-auto text-muted">{left === 1 ? s.roundLeft : fmt(s.roundsLeft, { n: left })}</span>
        )}
      </div>
    </div>
  )
}
