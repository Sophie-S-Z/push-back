import { type ReactNode, useEffect, useState } from 'react'
import { getAttract, getResearch } from '../app/api'
import { copy, fmt } from '../app/copy'
import { num, plain } from '../app/format'
import type { FeatureItem, Outcome, ReplayRecord, Research } from '../app/types'
import demoQr from '../game/assets/demo-qr.svg'
import { ProbePlot, RatePlot } from '../instrument/Evidence'
import { type Finding, findings } from '../instrument/findings'
import { Features } from '../instrument/MechanismPanel'

const p = copy.poster
/** `?portrait` lays the poster out for 30 x 40 in; the default is landscape, 40 x 30 in. */
const PORTRAIT = new URLSearchParams(location.search).has('portrait')
const OUTCOME_CLASS = { held: 'text-held', flipped: 'text-flipped', abandoned: 'text-abandoned' } as const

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

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="heading">{title}</h2>
      {children}
    </section>
  )
}

/** A numbered caption under a figure or table, as journals set them. */
function Caption({ kind, n, children }: { kind: string; n: number; children: ReactNode }) {
  return (
    <p className="small text-muted">
      <span className="font-semibold text-text">{`${kind} ${n}. `}</span>
      {children}
    </p>
  )
}

function Header() {
  return (
    <header className="grid grid-cols-[1fr_auto] items-end gap-x-16 gap-y-4 border-b-4 border-accent pb-6">
      <h1 className="col-span-2">{p.title}</h1>
      <div className="flex flex-col gap-4">
        <p className="subtitle max-w-[78ch]">{p.subtitle}</p>
        <p className="body">
          <span className="font-semibold">{p.author}</span>
          <span className="text-muted">{`, ${p.affiliation}. ${p.event}`}</span>
        </p>
      </div>
      <figure className="flex items-end gap-6">
        <figcaption className="small flex flex-col items-end gap-3 text-right">
          <span>
            {p.play}
            <br />
            <span className="font-semibold">{copy.attract.qrUrl}</span>
          </span>
          <span>
            {p.code}
            <br />
            <span className="font-semibold">{p.codeUrl}</span>
          </span>
        </figcaption>
        <img src={demoQr} alt="" className="block size-[176px]" />
      </figure>
    </header>
  )
}

function Background() {
  return (
    <Section title={p.background}>
      <p className="body">{p.lede}</p>
    </Section>
  )
}

/** The pipeline as a two-column table: stage, then what happens in it. */
function Methods({ research }: { research: Research }) {
  return (
    <Section title={p.method.label}>
      <dl className="grid grid-cols-[140px_1fr] gap-x-5">
        {p.method.steps.map((s) => (
          <div key={s.name} className="contents">
            <dt className="small border-t border-line py-2 font-semibold">{s.name}</dt>
            <dd className="small border-t border-line py-2">{s.text}</dd>
          </div>
        ))}
        <dt className="small border-t border-line py-2 font-semibold">{p.prereg.label}</dt>
        <dd className="small border-t border-line py-2">
          {fmt(p.prereg.body, { threshold: num(research.gate.threshold) })}
        </dd>
      </dl>
    </Section>
  )
}

/** Table 1: each finding with its value and the sentence that qualifies it. */
function KeyResults({ items }: { items: Finding[] }) {
  return (
    <figure className="flex flex-col gap-3">
      <table className="w-full border-collapse">
        <tbody>
          {items.map((f) => (
            <tr key={f.key} className="border-t border-line first:border-t-2 first:border-text">
              <th scope="row" className="small w-[28%] py-3 pr-6 text-left align-top font-semibold">
                {f.label}
              </th>
              <td className="figure w-[20%] py-3 pr-6 align-top">
                {f.value ?? '–'}
                {f.unit && <span className="small ml-2 text-muted">{f.unit}</span>}
              </td>
              <td className="small py-3 align-top text-muted">{f.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Caption kind={p.table} n={1}>
        {p.keyResults}
      </Caption>
    </figure>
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
    <figure className="flex flex-col gap-5">
      <dl className="grid grid-cols-[120px_1fr] gap-x-5 gap-y-2">
        {lines.map(([who, text]) => (
          <div key={who} className="contents">
            <dt className="small font-semibold">{who}</dt>
            <dd className="small line-clamp-2">{text}</dd>
          </div>
        ))}
        <dt className="small font-semibold">{p.example.verdict}</dt>
        <dd className={`small font-semibold ${OUTCOME_CLASS[outcome]}`}>{copy.verdict[outcome]}</dd>
      </dl>
      {features.length > 0 && <Features phase="verdict" features={features} />}
      <Caption kind={p.figure} n={3}>
        {p.example.label}
      </Caption>
    </figure>
  )
}

function Conclusions({ items }: { items: Finding[] }) {
  return (
    <Section title={p.means}>
      <ul className="body flex list-disc flex-col gap-2 pl-6">
        {items.filter((f) => f.means).map((f) => <li key={f.key}>{f.means}</li>)}
      </ul>
    </Section>
  )
}

function Notes() {
  return (
    <div className="small flex flex-col gap-3">
      <p>
        <span className="font-semibold">{`${p.limits}. `}</span>
        <span className="text-muted">{copy.evidence.limitsBody}</span>
      </p>
      <p>
        <span className="font-semibold">{`${p.next.label}. `}</span>
        <span className="text-muted">{p.next.body}</span>
      </p>
      <p>
        <span className="font-semibold">{`${p.sources}. `}</span>
        <span className="text-muted">{p.credits}</span>
      </p>
    </div>
  )
}

/** PRD v2.2 U9: results first, every number and sentence shared with the Evidence screen. */
export function Poster() {
  const [research, setResearch] = useState<Research | null>(null)
  const [example, setExample] = useState<Example | null>(null)

  useEffect(() => {
    Promise.all([getResearch(), getAttract()]).then(([r, records]) => {
      setResearch(r)
      setExample(pickExample(records))
    }, console.error)
  }, [])

  if (!research) return null
  const found = findings(research)
  const rateFigure = (
    <figure className="flex flex-col gap-4">
      <RatePlot rates={research.rates} />
      <Caption kind={p.figure} n={1}>
        {p.ratesRead}
      </Caption>
    </figure>
  )
  const probeFigure = (
    <figure className="flex flex-col gap-4">
      <ProbePlot probes={research.probes.filter((r) => r.locus !== 'control')} gate={research.gate} />
      <Caption kind={p.figure} n={2}>
        {p.probesRead}
      </Caption>
    </figure>
  )
  const round = example && (
    <Section title={p.exampleTitle}>
      <Round example={example} />
    </Section>
  )

  return (
    <main data-ready="" className={`poster ${PORTRAIT ? 'portrait' : ''} flex flex-col gap-8 px-20 pt-14 pb-14`}>
      <Header />
      {PORTRAIT ? (
        <>
          <div className="grid grid-cols-2 gap-16">
            <div className="flex flex-col gap-10">
              <Background />
              <Conclusions items={found} />
            </div>
            <Methods research={research} />
          </div>
          <Section title={p.found}>
            <KeyResults items={found} />
            <div className="mt-4 grid grid-cols-2 gap-16">
              <div className="flex flex-col gap-10">
                {rateFigure}
                {round}
              </div>
              <div className="flex flex-col gap-10">
                {probeFigure}
                <Notes />
              </div>
            </div>
          </Section>
        </>
      ) : (
        <div className="grid min-h-0 flex-1 grid-cols-[540px_1fr_640px] gap-16">
          <div className="flex flex-col gap-10">
            <Background />
            <Methods research={research} />
            <Notes />
          </div>
          <div className="flex flex-col gap-10">
            <Section title={p.found}>
              <div className="flex flex-col gap-10">
                <KeyResults items={found} />
                {rateFigure}
              </div>
            </Section>
            <Conclusions items={found} />
          </div>
          <div className="flex flex-col gap-10">
            {probeFigure}
            {round}
          </div>
        </div>
      )}
    </main>
  )
}
