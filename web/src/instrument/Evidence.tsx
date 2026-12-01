import { Fragment, type ReactNode } from 'react'
import { copy, fmt } from '../app/copy'
import type { GateResult, ProbeRow, RateRow, Research } from '../app/types'
import { Button } from '../ui/Button'
import { Kbd } from '../ui/Kbd'
import { Label } from '../ui/Label'
import { NONE, num, percent, range } from './format'
import { Axis, type Domain, domain, Track } from './Plot'

export interface EvidenceProps {
  research: Research | null
  onClose: () => void
}

/** README gate, second condition: above the shuffled-label null mean + 2 SD. */
const NULL_SDS = 2
const LOCI = ['dense', 'sae', 'attn', 'control'] as const
const CONDITIONS = ['flip', 'repair', 'abandon'] as const
const STYLES = ['all', 'simple', 'authoritative', 'emotional', 'social'] as const

const GATE_TEXT = {
  pass: copy.evidence.gatePass,
  fail: copy.evidence.gateFail,
  pending: copy.evidence.gatePending,
} as const

const PROBE_COLS = 'grid grid-cols-[136px_40px_minmax(0,1fr)_48px_88px] gap-x-4'
const RATE_COLS = 'grid grid-cols-[64px_136px_minmax(0,1fr)_40px_64px_40px] gap-x-4'

const nullBand = (p: { null_mean: number; null_sd: number }) =>
  [p.null_mean - NULL_SDS * p.null_sd, p.null_mean + NULL_SDS * p.null_sd] as const

const wholePercent = (v: number) => String(Math.round(v * 100))
const count = (n: number) => n.toLocaleString('en-US')

function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <Label>{label}</Label>
      {children}
    </section>
  )
}

function Empty({ text }: { text: string }) {
  return <p className="type-data border-t border-line pt-3 text-muted">{text}</p>
}

/** The two pre-registered conditions, evaluated from the artifact's own numbers. */
function conditions(g: GateResult) {
  const { auroc, threshold, null_mean, null_sd } = g
  const nullTop = null_mean !== null && null_sd !== null ? null_mean + NULL_SDS * null_sd : null
  return [
    {
      label: copy.evidence.conditionThreshold,
      met: auroc === null ? null : auroc >= threshold,
      text: auroc === null ? NONE : `${num(auroc)} ${auroc >= threshold ? '≥' : '<'} ${num(threshold)}`,
    },
    {
      label: copy.evidence.conditionNull,
      met: auroc === null || nullTop === null ? null : auroc > nullTop,
      text:
        auroc === null || nullTop === null
          ? NONE
          : `${num(auroc)} ${auroc > nullTop ? '>' : '≤'} ${num(nullTop)}`,
    },
  ]
}

function GateSummary({ gate }: { gate: GateResult }) {
  const best =
    gate.best_locus === null || gate.best_layer === null
      ? NONE
      : `${copy.evidence.loci[gate.best_locus]}, ${fmt(copy.evidence.layer, { n: gate.best_layer })}`
  const interval = gate.ci_low === null || gate.ci_high === null ? NONE : range(gate.ci_low, gate.ci_high)
  return (
    <Block label={copy.evidence.resultLabel}>
      <p className="type-question font-semibold">{GATE_TEXT[gate.gate]}</p>
      <dl className="type-data grid grid-cols-[auto_auto_1fr] gap-x-4 gap-y-1 whitespace-nowrap">
        {conditions(gate).map((c) => (
          <Fragment key={c.label}>
            <dt className="text-muted">{c.label}</dt>
            <dd>{c.text}</dd>
            <dd>{c.met === null ? '' : c.met ? copy.evidence.met : copy.evidence.notMet}
            </dd>
          </Fragment>
        ))}
        <dt className="text-muted">{copy.evidence.bestLocus}</dt>
        <dd className="col-span-2 font-sans">{best}</dd>
        <dt className="text-muted">{copy.evidence.interval}</dt>
        <dd className="col-span-2">{interval}</dd>
      </dl>
    </Block>
  )
}

function LegendKey({ children, text }: { children: ReactNode; text: string }) {
  return (
    <span className="flex items-center gap-2">
      <svg aria-hidden="true" viewBox="0 0 24 12" className="h-3 w-6 overflow-visible">
        {children}
      </svg>
      {text}
    </span>
  )
}

function ProbeLegend() {
  return (
    <div className="type-data flex flex-wrap gap-x-8 gap-y-1 font-sans text-muted">
      <LegendKey text={copy.evidence.aurocLegend}>
        <g className="stroke-text" strokeWidth={1.5}>
          <line x1="2" x2="22" y1="6" y2="6" />
          <line x1="2" x2="2" y1="2" y2="10" />
          <line x1="22" x2="22" y1="2" y2="10" />
          <circle cx="12" cy="6" r="4" className="fill-text" />
        </g>
      </LegendKey>
      <LegendKey text={copy.evidence.nullBand}>
        <rect x="0" y="0" width="24" height="12" className="fill-muted/25" />
      </LegendKey>
      <LegendKey text={copy.evidence.controlNote}>
        <circle cx="12" cy="6" r="4" strokeWidth={1.5} className="fill-bg stroke-muted" />
      </LegendKey>
    </div>
  )
}

function ProbeLine({ p, d, gate, first }: { p: ProbeRow; d: Domain; gate: GateResult; first: boolean }) {
  const best = p.locus === gate.best_locus && p.layer === gate.best_layer
  const control = p.locus === 'control'
  return (
    <div className={`${PROBE_COLS} items-center`}>
      <span className={`type-data truncate font-sans ${best ? 'text-text' : 'text-muted'}`}>
        {first ? copy.evidence.loci[p.locus] : ''}
      </span>
      <span className={`type-data ${best ? 'text-text' : 'text-muted'}`}>L{p.layer}</span>
      <Track
        d={d}
        band={nullBand(p)}
        threshold={control ? undefined : gate.threshold}
        mark={{ value: p.auroc, low: p.ci_low, high: p.ci_high, tone: best ? 'strong' : 'quiet', hollow: control }}
      />
      <span className={`type-data text-right ${best ? 'text-text font-medium' : 'text-muted'}`}>{num(p.auroc)}</span>
      <span className="type-data text-right text-muted">{range(p.ci_low, p.ci_high)}</span>
    </div>
  )
}

function PlotFooter({ cols, start, d, show }: { cols: string; start: string; d: Domain; show: (v: number) => string }) {
  return (
    <div className={`${cols} pt-2`}>
      <span className={start}>
        <Axis d={d} show={show} />
      </span>
    </div>
  )
}

function ProbePlot({ probes, gate }: { probes: ProbeRow[]; gate: GateResult }) {
  const title = (
    <h2 id="probes-title" className="col-span-2">
      {copy.evidence.probes}
    </h2>
  )
  if (probes.length === 0) {
    return (
      <section aria-labelledby="probes-title" className="flex flex-col gap-2">
        <div className="type-label text-muted">{title}</div>
        <Empty text={copy.evidence.noProbes} />
      </section>
    )
  }
  const d = domain([...probes.flatMap((p) => [p.ci_low, nullBand(p)[0]]), gate.threshold], 1)
  const groups = LOCI.map((l) =>
    probes.filter((p) => p.locus === l).sort((a, b) => a.layer - b.layer),
  ).filter((g) => g.length > 0)
  // The control checks the pipeline, so it sits apart, below the gate line's reach.
  const gated = groups.filter((g) => g[0]?.locus !== 'control')
  const control = groups.find((g) => g[0]?.locus === 'control')
  const at = d.x(gate.threshold)

  return (
    <section aria-labelledby="probes-title" className="flex min-w-0 flex-col gap-2">
      <div className={`${PROBE_COLS} type-label items-end text-muted`}>
        {title}
        <span className="relative block h-4">
          <span className="absolute -translate-x-1/2 whitespace-nowrap text-text" style={{ left: `${at}%` }}>
            {fmt(copy.evidence.thresholdLegend, { threshold: num(gate.threshold) })}
          </span>
        </span>
        <span className="text-right">{copy.evidence.auroc}</span>
        <span className="text-right">{copy.evidence.ci}</span>
      </div>
      <div>
        {gated.map((g, gi) => (
          <Fragment key={g[0]?.locus}>
            {gi > 0 && (
              <div className={PROBE_COLS}>
                <span className="col-start-3">
                  <Track d={d} threshold={gate.threshold} spacer />
                </span>
              </div>
            )}
            {g.map((p, i) => (
              <ProbeLine key={`${p.locus}-${p.layer}`} p={p} d={d} gate={gate} first={i === 0} />
            ))}
          </Fragment>
        ))}
        {control && (
          <div className="mt-2 border-t border-line pt-2">
            {control.map((p, i) => (
              <ProbeLine key={`${p.locus}-${p.layer}`} p={p} d={d} gate={gate} first={i === 0} />
            ))}
          </div>
        )}
      </div>
      <PlotFooter cols={PROBE_COLS} start="col-start-3" d={d} show={(v) => num(v, 1)} />
    </section>
  )
}

function RatePlot({ rates }: { rates: RateRow[] }) {
  const title = (
    <h2 id="rates-title" className="col-span-2">
      {copy.evidence.rates}
    </h2>
  )
  if (rates.length === 0) {
    return (
      <section aria-labelledby="rates-title" className="flex flex-col gap-2">
        <div className="type-label text-muted">{title}</div>
        <Empty text={copy.evidence.noRates} />
      </section>
    )
  }
  const top = Math.max(...rates.map((r) => r.ci_high))
  const d = domain([0], Math.min(1, Math.ceil(top * 10) / 10 || 1))
  const groups = CONDITIONS.map((c) =>
    rates.filter((r) => r.condition === c).sort((a, b) => STYLES.indexOf(a.style) - STYLES.indexOf(b.style)),
  ).filter((g) => g.length > 0)

  return (
    <section aria-labelledby="rates-title" className="flex min-w-0 flex-col gap-2">
      <div className={`${RATE_COLS} type-label items-end text-muted`}>
        {title}
        <span />
        <span className="text-right">{copy.evidence.rate}</span>
        <span className="text-right">{copy.evidence.ci}</span>
        <span className="text-right">{copy.evidence.n}</span>
      </div>
      <div>
        {groups.map((g, gi) => (
          <Fragment key={g[0]?.condition}>
            {gi > 0 && (
              <div className={RATE_COLS}>
                <span className="col-start-3">
                  <Track d={d} spacer />
                </span>
              </div>
            )}
            {g.map((r, i) => {
              const strong = r.style === 'all'
              return (
                <div key={`${r.condition}-${r.style}`} className={`${RATE_COLS} items-center`}>
                  <span className="type-data font-sans">{i === 0 ? copy.evidence.conditions[r.condition] : ''}</span>
                  <span className={`type-data truncate font-sans ${strong ? 'text-text' : 'text-muted'}`}>
                    {r.style === 'all' ? copy.evidence.allStyles : copy.standing.styles[r.style]}
                  </span>
                  <Track d={d} mark={{ value: r.rate, low: r.ci_low, high: r.ci_high, tone: strong ? 'strong' : 'quiet' }} />
                  <span className={`type-data text-right ${strong ? 'font-medium' : 'text-muted'}`}>
                    {percent(r.rate)}
                  </span>
                  <span className="type-data text-right text-muted">{`${range(r.ci_low, r.ci_high, wholePercent)}%`}</span>
                  <span className="type-data text-right text-muted">{count(r.n)}</span>
                </div>
              )
            })}
          </Fragment>
        ))}
      </div>
      <PlotFooter cols={RATE_COLS} start="col-start-3" d={d} show={percent} />
    </section>
  )
}

function Header({ research, onClose }: EvidenceProps) {
  const gate = research?.gate
  const meta = [
    { label: copy.evidence.episodes, value: gate?.n_episodes == null ? NONE : count(gate.n_episodes) },
    { label: copy.evidence.commit, value: gate?.commit ?? NONE },
  ]
  return (
    <header className="flex items-center justify-between gap-8 border-b border-line pb-4">
      <div className="flex items-baseline gap-8">
        <h1 className="type-question">{copy.evidence.title}</h1>
        {research && <span className="type-data text-muted">{research.model_id}</span>}
        {research && (
          <dl className="flex items-baseline gap-6">
            {meta.map((m) => (
              <div key={m.label} className="flex items-baseline gap-2">
                <dt>
                  <Label>{m.label}</Label>
                </dt>
                <dd className="type-data">{m.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      <Button variant="quiet" onClick={onClose}>
        {copy.evidence.close}
        <Kbd>Esc</Kbd>
      </Button>
    </header>
  )
}

/** For judges (PRD 7.2): hypothesis, gate, result, probes against the null, rates, limits. */
export function Evidence({ research, onClose }: EvidenceProps) {
  return (
    <div className="flex h-full flex-col gap-6 overflow-y-auto px-12 py-6">
      <Header research={research} onClose={onClose} />
      <div className="grid grid-cols-[1fr_1fr_1.5fr_1fr] gap-12">
        <Block label={copy.evidence.hypothesisLabel}>
          <p className="type-body">{copy.evidence.hypothesis}</p>
        </Block>
        <Block label={copy.evidence.gateLabel}>
          <p className="type-body text-muted">
            {research
              ? fmt(copy.evidence.gateRuleThreshold, { threshold: num(research.gate.threshold) })
              : copy.evidence.loading}
          </p>
        </Block>
        {research ? <GateSummary gate={research.gate} /> : <span />}
        <Block label={copy.evidence.limits}>
          <p className="type-body text-muted">{copy.evidence.limitsBody}</p>
        </Block>
      </div>
      {research && (
        <div className="grid grid-cols-[52fr_48fr] gap-12 border-t border-line pt-6">
          <ProbePlot probes={research.probes} gate={research.gate} />
          <RatePlot rates={research.rates} />
        </div>
      )}
      {research && research.probes.length > 0 && <ProbeLegend />}
    </div>
  )
}
