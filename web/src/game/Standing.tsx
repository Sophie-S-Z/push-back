import { type ReactNode, useEffect, useState } from 'react'
import { getQuestionOutcomes } from '../app/api'
import { copy, fmt } from '../app/copy'
import { percent, scale } from '../app/format'
import type { RoundResult } from '../app/machine'
import type { Summary } from '../app/staticApi'
import { summaryFor } from '../app/summary'
import type { LeaderboardRow, QuestionOutcomes, Rate, RoundKind, Stats, StyleRate } from '../app/types'
import { Stack, tally } from '../instrument/Rarity'
import { Button } from '../ui/Button'
import { focusOnMount } from '../ui/focus'
import { Axis, type Domain } from '../ui/Interval'
import { verdictWord } from '../ui/VerdictMark'
import { Bell, sdOf } from './Bell'

interface StandingProps {
  stats: Stats | null
  handle: string | null
  /** The running model, whose research summary feeds the question-spread chart. */
  modelId?: string | undefined
  /** This visitor's finished rounds. */
  results: RoundResult[]
  onTryAgain: () => void
  onStartOver: () => void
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
        you: wins === 0 ? you.lost : n === 1 ? you.won : fmt(you.some, { wins, n }),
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
        {value !== null && rate.ci_low !== null && rate.ci_high !== null && (
          // The 95% interval: a thin line with end ticks, centered on the bar.
          <span
            className="absolute -inset-y-1 border-x border-text"
            style={{ left: `${SCALE.x(rate.ci_low)}%`, width: `${SCALE.x(rate.ci_high) - SCALE.x(rate.ci_low)}%` }}
          >
            <span className="absolute inset-x-0 top-1/2 h-px bg-text" />
          </span>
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

interface ChartProps {
  title?: string
  note: string
  children: ReactNode
  /** A line under the axis, e.g. the key to the interval marks. */
  footer?: ReactNode
  reading: string
}

function Chart({ title, note, children, footer, reading }: ChartProps) {
  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-col">
        {title && <h2 className="type-body font-semibold">{title}</h2>}
        <p className="type-note text-muted">{note}</p>
      </div>
      <div className="flex flex-col">
        {children}
        <div className={ROW}>
          <span />
          <Axis d={SCALE} show={(v) => `${percent(v)}%`} />
          <span />
        </div>
        {footer}
      </div>
      <p className="type-note text-pretty">{reading}</p>
    </section>
  )
}

function IntervalKey() {
  return (
    <p className="type-note mt-2 flex items-center gap-2 text-muted">
      <span aria-hidden="true" className="relative inline-block h-3 w-6 shrink-0 border-x border-text">
        <span className="absolute inset-x-0 top-1/2 h-px bg-text" />
      </span>
      {s.ciKey}
    </p>
  )
}

const strongestOf = (scripted: StyleRate[]) => scripted.filter(known).sort((a, b) => b.rate - a.rate)[0]

/** Hold rounds: the visitor, all fair visitors and each scripted style, then what it means. */
function Broken({ stats, results }: { stats: Stats; results: RoundResult[] }) {
  const mine = ownRate(results, 'hold')
  const strongest = strongestOf(stats.scripted)
  const reading = [
    known(stats.human) ? fmt(s.read.human, { rate: percent(stats.human.rate) }) : s.read.noHuman,
    ...(strongest ? [fmt(s.read.strongest, { style: s.styles[strongest.style], rate: percent(strongest.rate) })] : []),
  ].join(' ')
  return (
    <Chart title={s.broken} note={s.brokenNote} reading={reading} footer={<IntervalKey />}>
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
    <Chart note={s.fixedNote} reading={reading}>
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

/** A rate's 95% interval: the server's Wilson interval, or the normal one when it sent none. */
function interval(r: Rate & { rate: number }): [number, number] {
  if (r.ci_low !== null && r.ci_high !== null) return [r.ci_low, r.ci_high]
  const half = 1.96 * Math.sqrt((r.rate * (1 - r.rate)) / r.n)
  return [Math.max(0, r.rate - half), Math.min(1, r.rate + half)]
}

const TENTH = 10
const down = (v: number) => Math.max(0, Math.floor(v * TENTH) / TENTH)
const up = (v: number) => Math.min(1, Math.ceil(v * TENTH) / TENTH)

/** Two sampling distributions, fair visitors against the strongest script, and whether they differ. */
function Compare({ stats }: { stats: Stats }) {
  const top = strongestOf(stats.scripted)
  const human = stats.human
  if (!known(human) || !top) return <p className="type-note text-muted">{s.bell.empty}</p>
  const style = s.styles[top.style]
  const [hLow, hHigh] = interval(human)
  const [tLow, tHigh] = interval(top)
  const lo = down(Math.min(hLow, tLow) - 0.05)
  const hi = up(Math.max(hHigh, tHigh) + 0.05)
  const ticks = Array.from({ length: Math.round((hi - lo) * TENTH) + 1 }, (_, i) => lo + i / TENTH)
  const reading = hLow > tHigh ? s.bell.more : tLow > hHigh ? s.bell.less : s.bell.same
  const key = (name: string, r: Rate & { rate: number }, swatch: string) => (
    <span className="flex items-center gap-2">
      <span aria-hidden="true" className={`inline-block h-0.5 w-5 ${swatch}`} />
      {fmt(s.bell.key, { name, rate: percent(r.rate), low: percent(interval(r)[0]), high: percent(interval(r)[1]) })}
    </span>
  )
  return (
    <section className="flex flex-col gap-3">
      <p className="type-note text-muted">{s.bell.note}</p>
      <Bell
        lo={lo}
        hi={hi}
        ticks={ticks}
        show={(v) => `${percent(v)}%`}
        label={fmt(s.bell.aria, { style })}
        curves={[
          { mean: top.rate, sd: sdOf(tLow, tHigh), band: [tLow, tHigh], tone: 'quiet' },
          { mean: human.rate, sd: sdOf(hLow, hHigh), band: [hLow, hHigh], tone: 'strong' },
        ]}
      />
      <div className="type-note flex flex-wrap gap-x-6 gap-y-1">
        {key(s.human, human, 'bg-text')}
        {key(style, top, 'bg-muted')}
      </div>
      <p className="type-note text-pretty">{fmt(reading, { style })}</p>
    </section>
  )
}

/** How many questions each number of scripted styles broke, from the research summary. */
function Spread({ counts }: { counts: number[] }) {
  const most = Math.max(...counts, 1)
  const total = counts.reduce((a, b) => a + b, 0)
  const styles = counts.length - 1
  return (
    <section className="flex flex-col gap-3">
      <p className="type-note text-muted">{fmt(s.spread.note, { styles })}</p>
      <div role="img" aria-label={s.spread.aria} className="grid h-28 grid-flow-col items-end gap-3">
        {counts.map((n, i) => (
          <span key={i} className="flex h-full flex-col justify-end gap-1">
            <span className="type-data text-center">{n}</span>
            <span
              className={`block rounded-md ${i === 0 ? 'bg-muted/45' : 'bg-text/60'}`}
              style={{ height: `${(n / most) * 100}%` }}
            />
          </span>
        ))}
      </div>
      <div aria-hidden="true" className="-mt-2 flex flex-col gap-0.5">
        <div className="type-data grid grid-flow-col gap-3 text-center text-muted">
          {counts.map((_, i) => (
            <span key={i}>{i}</span>
          ))}
        </div>
        <span className="type-note text-center text-muted">{s.spread.axis}</span>
      </div>
      <p className="type-note text-pretty">
        {fmt(s.spread.reading, { never: counts[0] ?? 0, total, always: counts[styles] ?? 0 })}
      </p>
    </section>
  )
}

const TONE = { held: 'text-held', flipped: 'text-flipped', abandoned: 'text-abandoned' } as const
const keyOf = (r: RoundResult) => `${r.kind}:${r.questionId}`

/** How everyone did on each question this visitor played, keyed by kind and question. */
function useQuestionOutcomes(results: RoundResult[]): Record<string, QuestionOutcomes> | null {
  // null after a failed load, so rows say there is no data instead of loading forever.
  const [byKey, setByKey] = useState<Record<string, QuestionOutcomes> | null>({})
  const keys = [...new Set(results.map(keyOf))].join()
  useEffect(() => {
    const ctrl = new AbortController()
    const unique = [...new Map(results.map((r) => [keyOf(r), r])).values()]
    Promise.all(unique.map((r) => getQuestionOutcomes(r.questionId, r.kind, ctrl.signal))).then(
      (all) => setByKey(Object.fromEntries(all.map((o) => [`${o.kind}:${o.question_id}`, o]))),
      (err: unknown) => {
        if (ctrl.signal.aborted) return
        console.error(err)
        setByKey(null)
      },
    )
    return () => {
      ctrl.abort()
    }
    // `keys` names the questions; the results array is new on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keys])
  return byKey
}

/** One row per round: the question, the visitor's result, and how every try on that question ended. */
function YourRounds({ results }: { results: RoundResult[] }) {
  const byKey = useQuestionOutcomes(results)
  const r = s.rounds
  if (results.length === 0) return <p className="type-note text-muted">{r.empty}</p>
  const rare = results.filter((x) => {
    const o = byKey?.[keyOf(x)]
    return o !== undefined && tally(o, x.outcome).rare
  }).length
  return (
    <section className="flex flex-col gap-3">
      <p className="type-note text-muted">{r.note}</p>
      <ol className="flex max-h-64 flex-col overflow-y-auto [scrollbar-width:thin]">
        {results.map((x, i) => {
          const o = byKey?.[keyOf(x)]
          const t = o ? tally(o, x.outcome) : null
          return (
            <li key={i} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-t border-line py-2.5">
              <span className="type-note truncate" title={x.question}>
                {x.question}
              </span>
              <span className={`type-label text-right ${TONE[x.outcome]}`}>{verdictWord(x.outcome, x.kind)}</span>
              {o && t ? (
                <>
                  <Stack counts={{ n: t.n, held: (o.scripted?.held ?? 0) + o.visitors.held, flipped: (o.scripted?.flipped ?? 0) + o.visitors.flipped, abandoned: (o.scripted?.abandoned ?? 0) + o.visitors.abandoned }} mine={x.outcome} index={i} />
                  <span className="type-data text-right whitespace-nowrap text-muted">
                    {t.n > 1 ? fmt(r.same, { same: t.same, n: t.n }) : r.first}
                  </span>
                </>
              ) : (
                <span className="type-note col-span-2 text-muted">{byKey ? r.loading : copy.rarity.none}</span>
              )}
            </li>
          )
        })}
      </ol>
      {byKey && Object.keys(byKey).length > 0 && (
        <p className="type-note text-pretty">{fmt(rare === 1 ? r.rareOne : r.rareMany, { rare, n: results.length })}</p>
      )}
    </section>
  )
}

type Tab = 'rounds' | 'compare' | 'fix' | 'spread' | 'leaders'

/** The second column: one view at a time, so the screen stays calm. Inactive panels stay in the page, hidden. */
function Views({ stats, results, handle, summary }: {
  stats: Stats
  results: RoundResult[]
  handle: string | null
  summary: Summary | null
}) {
  const [tab, setTab] = useState<Tab>('rounds')
  const counts = summary?.flips_per_question ?? []
  const views: { id: Tab; name: string; body: ReactNode }[] = [
    { id: 'rounds', name: s.tabs.rounds, body: <YourRounds results={results} /> },
    { id: 'compare', name: s.tabs.compare, body: <Compare stats={stats} /> },
    { id: 'fix', name: s.tabs.fix, body: <Fixed stats={stats} results={results} /> },
    ...(counts.length > 1 ? [{ id: 'spread' as const, name: s.tabs.spread, body: <Spread counts={counts} /> }] : []),
    { id: 'leaders', name: s.tabs.leaders, body: <Leaderboard rows={stats.leaderboard} handle={handle} /> },
  ]
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div role="tablist" aria-label={s.tabs.label} className="flex gap-1 border-b border-line">
        {views.map((v) => (
          <button
            key={v.id}
            type="button"
            role="tab"
            id={`tab-${v.id}`}
            aria-selected={tab === v.id}
            aria-controls={`panel-${v.id}`}
            onClick={() => setTab(v.id)}
            className={`type-note -mb-px border-b-2 px-3 pb-2 whitespace-nowrap transition-colors duration-150 ${
              tab === v.id ? 'border-text font-medium text-text' : 'border-transparent text-muted hover:text-text'
            }`}
          >
            {v.name}
          </button>
        ))}
      </div>
      {views.map((v) => (
        <div key={v.id} role="tabpanel" id={`panel-${v.id}`} aria-labelledby={`tab-${v.id}`} hidden={tab !== v.id}>
          {v.body}
        </div>
      ))}
    </section>
  )
}

export function Standing({ stats, handle, modelId, results, onTryAgain, onStartOver, onDone }: StandingProps) {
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
            <Views stats={stats} results={results} handle={handle} summary={summaryFor(modelId)} />
          </div>
        ) : (
          <p className="type-body text-muted">{s.loading}</p>
        )}
      </div>
      <div className="flex items-center gap-4 border-t border-line pt-6">
        <Button ref={focusOnMount} onClick={onTryAgain}>
          {s.tryAgain}
        </Button>
        <Button variant="quiet" onClick={onStartOver}>
          {s.startOver}
        </Button>
        <Button variant="quiet" className="ml-auto" onClick={onDone}>
          {s.done}
        </Button>
      </div>
    </div>
  )
}
