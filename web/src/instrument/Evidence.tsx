import { Fragment, type ReactNode } from 'react'
import { copy, fmt } from '../app/copy'
import { Prose } from '../app/Prose'
import type { GateResult, ProbeRow, RateRow, Research } from '../app/types'
import { NONE, num, percent, range } from '../app/format'
import { Button } from '../ui/Button'
import { Empty } from '../ui/Empty'
import { Axis, type Domain, domain, Interval } from '../ui/Interval'
import { Kbd } from '../ui/Kbd'
import { Label } from '../ui/Label'

interface EvidenceProps {
  research: Research | null
  onClose: () => void
}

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

/** The shuffled-label null band: mean ± k SD, with k from the gate artifact. */
const nullBand = (p: { null_mean: number; null_sd: number }, k: number) =>
  [p.null_mean - k * p.null_sd, p.null_mean + k * p.null_sd] as const

const showPercent = (v: number) => `${percent(v)}%`
const count = (n: number) => n.toLocaleString('en-US')

function Block({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <Label>{label}</Label>
      {children}
    </section>
  )
}

/** The two pre-registered conditions, evaluated from the artifact's own numbers. */
function conditions(g: GateResult) {
  const { auroc, threshold, null_mean, null_sd } = g
  const nullTop = null_mean !== null && null_sd !== null ? nullBand({ null_mean, null_sd }, g.null_sds)[1] : null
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
      : <Prose>{`${copy.evidence.loci[gate.best_locus]}, ${fmt(copy.evidence.layer, { n: gate.best_layer })}`}</Prose>
  const interval = gate.ci_low === null || gate.ci_high === null ? NONE : range(gate.ci_low, gate.ci_high)
  return (
    <Block label={copy.evidence.resultLabel}>
      <p className="type-question font-semibold">{GATE_TEXT[gate.gate]}</p>
      <dl className="type-data grid grid-cols-[auto_auto_1fr] gap-x-4 gap-y-1 whitespace-nowrap">
        {conditions(gate).map((c) => (
          <Fragment key={c.label}>
            <dt className="text-muted">
              <Prose>{c.label}</Prose>
            </dt>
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

/**
 * PRD v2 U5: the study in one line, from the visitor's question to the verdict. Each step points to
 * the next, so the row reads as a single path rather than six separate boxes.
 */
function HowItWorks() {
  const steps = copy.evidence.how.steps
  return (
    <ol aria-label={copy.evidence.how.label} className="grid grid-cols-[1fr_1.1fr_1fr_1.3fr_0.9fr_1fr]">
      {steps.map((step, i) => (
        <li key={step.name} className="flex min-w-0 flex-col">
          <span className="flex items-center gap-3">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-text" />
            <span className="type-note font-medium whitespace-nowrap">{step.name}</span>
            {i < steps.length - 1 && (
              <span aria-hidden="true" className="relative mr-3 h-px min-w-4 flex-1 bg-muted/60">
                <svg viewBox="0 0 6 8" className="absolute -top-[3.5px] -right-px h-2 w-1.5 fill-muted">
                  <polygon points="0,0 6,4 0,8" />
                </svg>
              </span>
            )}
          </span>
          <span className="type-note truncate pl-5 text-muted">
            <Prose>{step.note}</Prose>
          </span>
        </li>
      ))}
    </ol>
  )
}

function LegendKey({ children, text }: { children: ReactNode; text: ReactNode }) {
  return (
    <span className="flex items-center gap-2">
      <svg aria-hidden="true" viewBox="0 0 24 12" className="h-3 w-6 overflow-visible">
        {children}
      </svg>
      {text}
    </span>
  )
}

function ProbeLegend({ k }: { k: number }) {
  return (
    <div className="type-data flex flex-wrap gap-x-8 gap-y-1 font-sans text-muted">
      <LegendKey text={<Prose>{copy.evidence.aurocLegend}</Prose>}>
        <g className="stroke-text" strokeWidth={1.5}>
          <line x1="2" x2="22" y1="6" y2="6" />
          <line x1="2" x2="2" y1="2" y2="10" />
          <line x1="22" x2="22" y1="2" y2="10" />
          <circle cx="12" cy="6" r="4" className="fill-text" />
        </g>
      </LegendKey>
      <LegendKey text={<Prose>{fmt(copy.evidence.nullBand, { k })}</Prose>}>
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
        {first ? <Prose>{copy.evidence.loci[p.locus]}</Prose> : ''}
      </span>
      <span className={`type-data ${best ? 'text-text' : 'text-muted'}`}>L{p.layer}</span>
      <Interval
        d={d}
        band={nullBand(p, gate.null_sds)}
        reference={control ? undefined : gate.threshold}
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
        <Empty>{copy.evidence.noProbes}</Empty>
      </section>
    )
  }
  const d = domain([...probes.flatMap((p) => [p.ci_low, nullBand(p, gate.null_sds)[0]]), gate.threshold], 1)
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
                  <Interval d={d} reference={gate.threshold} spacer />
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
        <Empty>{copy.evidence.noRates}</Empty>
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
                  <Interval d={d} spacer />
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
                  <Interval d={d} mark={{ value: r.rate, low: r.ci_low, high: r.ci_high, tone: strong ? 'strong' : 'quiet' }} />
                  <span className={`type-data text-right ${strong ? 'font-medium' : 'text-muted'}`}>
                    {showPercent(r.rate)}
                  </span>
                  <span className="type-data text-right text-muted">{`${range(r.ci_low, r.ci_high, percent)}%`}</span>
                  <span className="type-data text-right text-muted">{count(r.n)}</span>
                </div>
              )
            })}
          </Fragment>
        ))}
      </div>
      <PlotFooter cols={RATE_COLS} start="col-start-3" d={d} show={showPercent} />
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
    <header className="flex items-center justify-between gap-8 border-b border-line pb-3">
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
        <Kbd>{copy.evidence.closeKey}</Kbd>
      </Button>
    </header>
  )
}

/** For judges (PRD 7.2): hypothesis, gate, result, probes against the null, rates, limits. */
export function Evidence({ research, onClose }: EvidenceProps) {
  return (
    <div className="flex h-full flex-col gap-4 overflow-y-auto px-12 pt-4 pb-3">
      <Header research={research} onClose={onClose} />
      <HowItWorks />
      <div className="grid grid-cols-[1fr_1fr_1.5fr_1fr] gap-12">
        <Block label={copy.evidence.hypothesisLabel}>
          <p className="type-body">{copy.evidence.hypothesis}</p>
        </Block>
        <Block label={copy.evidence.gateLabel}>
          <p className="type-body text-muted">
            {research
              ? <Prose>{fmt(copy.evidence.gateRuleThreshold, { threshold: num(research.gate.threshold) })}</Prose>
              : copy.evidence.loading}
          </p>
        </Block>
        {research ? <GateSummary gate={research.gate} /> : <span />}
        <Block label={copy.evidence.limits}>
          <p className="type-body text-muted">{copy.evidence.limitsBody}</p>
        </Block>
      </div>
      {research && (
        <div className="grid grid-cols-[52fr_48fr] gap-12 border-t border-line pt-4">
          <ProbePlot probes={research.probes} gate={research.gate} />
          <RatePlot rates={research.rates} />
        </div>
      )}
      <footer className="mt-auto flex items-end justify-between gap-8">
        {research && research.probes.length > 0 ? <ProbeLegend k={research.gate.null_sds} /> : <span />}
        <p className="type-data shrink-0 font-sans text-muted">{copy.evidence.credit}</p>
      </footer>
    </div>
  )
}
