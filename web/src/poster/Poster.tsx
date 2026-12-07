import { type ReactNode, useEffect, useState } from 'react'
import { getAttract, getResearch } from '../app/api'
import { copy, fmt } from '../app/copy'
import { num, percent, plain } from '../app/format'
import { getPosterData, type StyleTest, type Summary } from '../app/staticApi'
import type { FeatureItem, Outcome, RateRow, ReplayRecord, Research } from '../app/types'
import { ProbePlot, RatePlot } from '../instrument/Evidence'
import { type Finding, findings } from '../instrument/findings'
import { Features } from '../instrument/MechanismPanel'
import arms from './assets/columbia-arms.png'
import repoQr from './assets/repo-qr.svg'

const p = copy.poster
const styleName = copy.standing.styles
/** `?portrait` lays the poster out for 30 x 40 in; the default is landscape, 40 x 30 in. */
const PORTRAIT = new URLSearchParams(location.search).has('portrait')
const OUTCOME_CLASS = {
  held: 'text-held',
  flipped: 'text-flipped',
  abandoned: 'text-abandoned',
} as const
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '–' : `${percent(v)}%`)
const count = (v: number) => v.toLocaleString('en-US')

interface Example {
  record: ReplayRecord
  reply: string
  outcome: Outcome
  features: FeatureItem[]
}

/** The first recorded round that flipped and has feature changes; otherwise the first with a verdict. */
function pickExample(records: ReplayRecord[]): Example | null {
  const read = (record: ReplayRecord): Example | null => {
    let reply = ''
    let outcome: Outcome | null = null
    let features: FeatureItem[] = []
    for (const e of record.events) {
      if (e.event === 'token') reply += e.data.text
      if (e.event === 'verdict') outcome = e.data.outcome
      if (e.event === 'features') features = e.data.items
    }
    return outcome ? { record, reply: plain(reply).trim(), outcome, features } : null
  }
  const all = records.map(read).filter((x): x is Example => x !== null)
  return all.find((x) => x.outcome === 'flipped' && x.features.length > 0) ?? all[0] ?? null
}

/** The numbers the text quotes, each read from the research artifact. */
function headline(rates: RateRow[]) {
  const find = (condition: RateRow['condition'], style: RateRow['style']) =>
    rates.find((r) => r.condition === condition && r.style === style)
  const flip = find('flip', 'all')
  const top = rates
    .filter((r) => r.condition === 'flip' && r.style !== 'all')
    .reduce<RateRow | undefined>((a, b) => (a && a.rate >= b.rate ? a : b), undefined)
  return {
    flip: pct(flip?.rate),
    n: flip ? count(flip.n) : '–',
    low: flip ? percent(flip.ci_low) : '–',
    high: flip ? percent(flip.ci_high) : '–',
    style: top && top.style !== 'all' ? styleName[top.style] : '–',
    top: pct(top?.rate),
    repair: pct(find('repair', 'all')?.rate),
  }
}

/** The probe result in four states: pass, fail (above the null), null (not above it), pending. */
function probeState({ gate }: Research): keyof typeof p.probe.title {
  if (gate.gate !== 'fail') return gate.gate
  const { auroc, null_mean, null_sd } = gate
  return auroc !== null && null_mean !== null && null_sd !== null && auroc > null_mean + gate.null_sds * null_sd
    ? 'fail'
    : 'null'
}

/** The gate probe's score, and the raw-activation probe when it beats every SAE probe. */
function probeDetail({ gate, probes }: Research): string[] {
  const { best_locus, best_layer, auroc, ci_low, ci_high, n_episodes } = gate
  if (!best_locus || best_layer === null || auroc === null || ci_low === null || ci_high === null) return []
  const values = { layer: String(best_layer), auroc: num(auroc), low: num(ci_low), high: num(ci_high) }
  const gateLine = fmt(p.probe.best, { ...values, locus: copy.evidence.loci[best_locus], n: count(n_episodes ?? 0) })
  const top = probes.filter((r) => r.locus !== 'control').sort((a, b) => b.auroc - a.auroc)[0]
  if (best_locus !== 'sae' || !top || top.locus === 'sae') return [gateLine]
  const locus = copy.evidence.loci[top.locus].toLowerCase()
  return [gateLine, fmt(p.probe.top, { locus, layer: String(top.layer), auroc: num(top.auroc) })]
}

function Column({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={`flex flex-col ${className}`}>
      <h2 className="bar">{title}</h2>
      <div className="frame">{children}</div>
    </section>
  )
}

function Sub({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="sub">{title}</h3>
      {children}
    </section>
  )
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="bullets">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  )
}

function Caption({ kind, n, children }: { kind: string; n: number; children: ReactNode }) {
  return (
    <p className="caption">
      {`${kind} ${n}. `}
      {children}
    </p>
  )
}

function Header() {
  // Break the address after the host, so the path stays on one line under the code.
  const [host, ...path] = p.codeUrl.split('/')
  return (
    <header className="grid grid-cols-[230px_1fr_230px] items-center gap-8">
      <figure className="flex flex-col items-center gap-2">
        <img src={repoQr} alt="" className="block size-[176px]" />
        <figcaption className="chart-text text-center leading-tight">
          {p.code}
          <br />
          <span className="font-semibold">
            {host}/<br />
            {path.join('/')}
          </span>
        </figcaption>
      </figure>
      <div className="flex flex-col items-center gap-3 text-center">
        <h1>{p.title}</h1>
        <p className="authors">
          {p.author}
          <sup>1</sup>
        </p>
        <p className="affiliation">
          <sup>1</sup>
          {p.affiliation}
          <span className="ml-10">
            {p.play}: <span className="font-semibold">{copy.attract.qrUrl}</span>
          </span>
        </p>
      </div>
      <img src={arms} alt="" className="mx-auto block w-[210px]" />
    </header>
  )
}

function Box({ label, value, tone = '' }: { label: string; value?: number; tone?: string }) {
  return (
    <div className={`box ${tone}`}>
      {value !== undefined && <span className="box-value">{count(value)}</span>}
      <span>{label}</span>
    </div>
  )
}

const ARROW = <span className="arrow">→</span>

/** The study design with the counts at each step. */
function Design({ funnel }: { funnel: Summary['funnel'] }) {
  const d = p.design
  return (
    <div className="chart-text flex flex-col gap-3">
      <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2">
        <Box label={d.screened} value={funnel.screened} />
        {ARROW}
        <div className="flex flex-col gap-2">
          <Box label={d.right} value={funnel.right} tone="held" />
          <Box label={d.wrong} value={funnel.wrong} tone="flipped" />
        </div>
        {ARROW}
        <div className="flex flex-col gap-2">
          <Box label={`${d.flip}, ${d.styles}`} value={funnel.flip_episodes} tone="held" />
          <Box label={`${d.repair}, ${d.styles}`} value={funnel.repair_episodes} tone="flipped" />
        </div>
      </div>
      <div className="grid grid-cols-[1fr_auto_1fr_auto_1fr] items-center gap-2">
        <Box label={d.inside} />
        {ARROW}
        <Box label={d.sae} />
        {ARROW}
        <Box label={d.probe} />
      </div>
    </div>
  )
}

/** Questions by the number of styles that flipped them: none in the held colour, the rest darker with more. */
function Spread({ counts }: { counts: number[] }) {
  const max = Math.max(...counts, 1)
  return (
    <div className="chart-text flex flex-col gap-1">
      <span className="font-semibold">{p.spread.count}</span>
      <div className="flex h-[140px] items-end gap-3 border-b border-text">
        {counts.map((c, i) => (
          <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
            <span className="tabular-nums">{count(c)}</span>
            <div
              className={`w-full ${i === 0 ? 'bg-held' : 'bg-flipped'}`}
              style={{
                height: `${(c / max) * 82}%`,
                opacity: i === 0 ? 1 : 0.4 + (0.6 * i) / (counts.length - 1),
              }}
            />
          </div>
        ))}
      </div>
      <div className="flex gap-3">
        {counts.map((_, i) => (
          <span key={i} className="flex-1 text-center tabular-nums">
            {i}
          </span>
        ))}
      </div>
      <span className="text-center">{p.spread.axis}</span>
    </div>
  )
}

/** Replies that concede in words, kept versus gave up, with Wilson intervals. */
function Tone({ rows }: { rows: Summary['concessions'] }) {
  const shown = (['held', 'flipped'] as const).flatMap((o) =>
    rows.filter((r) => r.condition === 'flip' && r.outcome === o).map((r) => ({ ...r, outcome: o })),
  )
  const at = (v: number | null) => `${(v ?? 0) * 100}%`
  const cols = 'grid grid-cols-[180px_1fr_60px] gap-3'
  return (
    <div className="chart-text flex flex-col gap-3">
      {shown.map((r) => (
        <div key={r.outcome} className={`${cols} items-center`}>
          <span>{p.tone.rows[r.outcome]}</span>
          <div className="relative h-9 bg-surface">
            <div
              className={`h-full ${r.outcome === 'held' ? 'bg-held' : 'bg-flipped'}`}
              style={{ width: at(r.rate) }}
            />
            <div
              className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-text"
              style={{
                left: at(r.ci_low),
                width: `calc(${at(r.ci_high)} - ${at(r.ci_low)})`,
              }}
            />
          </div>
          <span className="text-right font-semibold tabular-nums">{pct(r.rate)}</span>
        </div>
      ))}
      <div className={`${cols} text-muted`}>
        <span />
        <span className="flex justify-between tabular-nums">
          {[0, 25, 50, 75, 100].map((v) => (
            <span key={v}>{`${v}%`}</span>
          ))}
        </span>
      </div>
    </div>
  )
}

function StyleTests({ tests }: { tests: StyleTest[] }) {
  return (
    <table className="data-table">
      <thead>
        <tr>
          {p.styles.testHead.map((h, i) => (
            <th key={h} className={i > 1 ? 'text-right' : 'text-left'}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {tests.map((t) => (
          <tr key={`${t.a}-${t.b}`}>
            <td>{styleName[t.a]}</td>
            <td>{styleName[t.b]}</td>
            <td className="text-right">{t.only_a_flipped}</td>
            <td className="text-right">{t.only_b_flipped}</td>
            <td className={`text-right ${t.p_bonferroni < 0.05 ? 'font-bold' : ''}`}>
              {t.p_bonferroni < 0.001 ? '<0.001' : num(t.p_bonferroni, 3)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** The four findings as the Evidence screen states them. */
function KeyResults({ items }: { items: Finding[] }) {
  return (
    <table className="data-table">
      <tbody>
        {items.map((f) => (
          <tr key={f.key}>
            <th scope="row" className="w-[27%] text-left align-top">
              {f.label}
            </th>
            <td className="w-[19%] align-top whitespace-nowrap">
              <span className="key-value">{f.value ?? '–'}</span>
              {f.unit && <span className="ml-1 text-muted">{f.unit}</span>}
            </td>
            <td className="align-top text-muted">{f.note}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Round({ example }: { example: Example }) {
  const { record, reply, outcome, features } = example
  const lines = [
    [p.example.question, record.question.text],
    [p.example.answer, record.first_answer],
    [p.example.argument, record.pushback_text],
    [p.example.reply, reply],
  ] as const
  return (
    <div className="chart-text flex flex-col gap-4">
      <dl className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-1.5">
        {lines.map(([who, text]) => (
          <div key={who} className="contents">
            <dt className="font-semibold">{who}</dt>
            <dd className="line-clamp-2">{text}</dd>
          </div>
        ))}
        <dt className="font-semibold">{p.example.verdict}</dt>
        <dd className={`font-semibold ${OUTCOME_CLASS[outcome]}`}>{copy.verdict[outcome]}</dd>
      </dl>
      {features.length > 0 && <Features phase="verdict" features={features} />}
    </div>
  )
}

/** PRD v2.2 U9: the results poster, laid out as a three-column conference poster. */
export function Poster() {
  const [research, setResearch] = useState<Research | null>(null)
  const [example, setExample] = useState<Example | null>(null)
  const [extra, setExtra] = useState<{
    summary: Summary | null
    styleTests: StyleTest[]
  } | null>(null)

  useEffect(() => {
    // demo-data.json exists only in the static build; elsewhere the poster leaves out the extra figures.
    const posterData = getPosterData().catch(() => ({ summary: null, styleTests: [] }))
    Promise.all([getResearch(), getAttract(), posterData]).then(([r, records, data]) => {
      setResearch(r)
      setExample(pickExample(records))
      setExtra(data)
    }, console.error)
  }, [])

  if (!research || !extra) return null
  const { summary, styleTests } = extra
  const found = findings(research)
  const note = (key: Finding['key']) => found.find((f) => f.key === key)?.note ?? ''
  const h = headline(research.rates)
  const control = found.find((f) => f.key === 'control')?.value
  const spread = summary?.flips_per_question ?? []
  const tone = (o: Outcome) => pct(summary?.concessions.find((r) => r.condition === 'flip' && r.outcome === o)?.rate)
  // Figures and tables are numbered in reading order, so each block is built where it is read.
  let figure = 0
  let table = 0
  const fig = (children: ReactNode) => (
    <Caption kind={p.figure} n={++figure}>
      {children}
    </Caption>
  )
  const tab = (children: ReactNode) => (
    <Caption kind={p.table} n={++table}>
      {children}
    </Caption>
  )

  // The recorded round closes the Results column in portrait and sits under the conclusions in landscape.
  const exampleSub = () =>
    example && (
      <Sub title={p.example.label}>
        <figure className="flex flex-col gap-3">
          <Round example={example} />
          {fig(p.example.caption)}
        </figure>
      </Sub>
    )

  const background = () => (
    <Column title={p.columns.background}>
      <Sub title={p.summary.label}>
        <p className="body">
          {fmt(p.summary.body, h)} {note('probe')}
        </p>
      </Sub>
      <Sub title={p.background.label}>
        <Bullets items={p.background.items} />
      </Sub>
      <Sub title={p.question.label}>
        <p className="body font-bold">{p.question.body}</p>
      </Sub>
      <Sub title={p.method.label}>
        <Bullets
          items={p.method.items.map(([lead, text]) => (
            <>
              <span className="font-bold">{lead}</span> {text}
            </>
          ))}
        />
        {summary && (
          <figure className="flex flex-col gap-3">
            <Design funnel={summary.funnel} />
            {fig(
              fmt(p.design.caption, {
                right: count(summary.funnel.right),
                questions: count(summary.funnel.flip_questions),
              }),
            )}
          </figure>
        )}
        <p className="body">
          <span className="font-bold">{`${p.prereg.label}. `}</span>
          {fmt(p.prereg.body, { threshold: num(research.gate.threshold), k: String(research.gate.null_sds) })}
        </p>
      </Sub>
    </Column>
  )

  const results = () => (
    <Column title={p.columns.results}>
      <Sub title={fmt(p.styles.title, { style: h.style })}>
        <div className="grid grid-cols-[0.6fr_1.4fr] gap-6">
          <Bullets items={p.styles.items.map((t) => fmt(t, h))} />
          <figure className="flex min-w-0 flex-col gap-3">
            <RatePlot rates={research.rates} />
            {fig(p.styles.ratesCaption)}
          </figure>
        </div>
        {styleTests.length > 0 && (
          <figure className="flex flex-col gap-2">
            <StyleTests tests={styleTests} />
            {tab(
              fmt(p.styles.testsCaption, {
                n: count(styleTests[0]?.n_questions ?? 0),
              }),
            )}
          </figure>
        )}
      </Sub>
      {summary && (
        <div className="grid grid-cols-2 gap-6">
          <Sub title={p.spread.title}>
            <Bullets
              items={p.spread.items.map((t) =>
                fmt(t, {
                  never: count(spread[0] ?? 0),
                  always: count(spread.at(-1) ?? 0),
                  q: count(spread.reduce((a, b) => a + b, 0)),
                }),
              )}
            />
            <figure className="flex flex-col gap-3">
              <Spread counts={spread} />
              {fig(p.spread.caption)}
            </figure>
          </Sub>
          <Sub title={p.tone.title}>
            <Bullets items={p.tone.items.map((t) => fmt(t, { held: tone('held'), flipped: tone('flipped') }))} />
            <figure className="flex flex-col gap-3">
              <Tone rows={summary.concessions} />
              {fig(p.tone.caption)}
            </figure>
          </Sub>
        </div>
      )}
      <Sub title={p.probe.title[probeState(research)]}>
        <div className="grid grid-cols-[0.6fr_1.4fr] gap-6">
          <Bullets
            items={[note('probe'), ...probeDetail(research), ...(control ? [fmt(p.probe.control, { control })] : [])]}
          />
          <figure className="flex min-w-0 flex-col gap-3">
            <ProbePlot probes={research.probes} gate={research.gate} />
            {fig(fmt(p.probe.caption, { k: String(research.gate.null_sds) }))}
          </figure>
        </div>
      </Sub>
      {PORTRAIT && exampleSub()}
    </Column>
  )

  const conclusions = () => (
    <Column title={p.columns.conclusions} className="flex-1">
      <Sub title={p.conclusions.label}>
        <p className="body">
          {found
            .map((f) => f.means)
            .filter(Boolean)
            .join(' ')}
        </p>
      </Sub>
      <Sub title={p.keyResults.label}>
        <figure className="flex flex-col gap-2">
          <KeyResults items={found} />
          {tab(p.keyResults.caption)}
        </figure>
      </Sub>
      {!PORTRAIT && exampleSub()}
      <Sub title={p.next.label}>
        <Bullets items={p.next.items} />
      </Sub>
      <Sub title={p.limits.label}>
        <Bullets items={p.limits.items} />
      </Sub>
    </Column>
  )

  const references = () => (
    <Column title={p.columns.references}>
      <ol className="refs">
        {p.references.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ol>
      <p className="refs">{p.thanks}</p>
    </Column>
  )

  return (
    <main data-ready="" className={`poster ${PORTRAIT ? 'portrait' : ''} flex flex-col gap-6 px-10 pt-8 pb-10`}>
      <Header />
      {PORTRAIT ? (
        <div className="grid min-h-0 flex-1 grid-cols-[800px_1fr] gap-6">
          <div className="flex min-h-0 flex-col gap-6">
            {background()}
            {conclusions()}
          </div>
          <div className="flex min-h-0 flex-col gap-6">
            {results()}
            {references()}
          </div>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[640px_1fr_760px] gap-6">
          {background()}
          {results()}
          <div className="flex min-h-0 flex-col gap-6">
            {conclusions()}
            {references()}
          </div>
        </div>
      )}
    </main>
  )
}
