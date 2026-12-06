import { type ReactNode, useEffect, useState } from 'react'
import { getAttract, getResearch } from '../app/api'
import { copy, fmt } from '../app/copy'
import { num, plain } from '../app/format'
import { Prose } from '../app/Prose'
import type { FeatureItem, Outcome, ReplayRecord, Research } from '../app/types'
import demoQr from '../game/assets/demo-qr.svg'
import { ProbePlot, RatePlot } from '../instrument/Evidence'
import { type Finding, findings } from '../instrument/findings'
import { readFeatures } from '../instrument/readFeatures'

const p = copy.poster
/** The same five rows the round screen lists. */
const VISIBLE_FEATURES = 5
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

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="type-label text-muted">{label}</h3>
      {children}
    </section>
  )
}

function Header() {
  return (
    <header className="grid grid-cols-[1fr_auto] items-end gap-16 border-b border-line pb-6">
      <div className="flex flex-col gap-4">
        <h1>
          <Prose>{p.title}</Prose>
        </h1>
        <p className="prose max-w-[62ch] text-muted">
          <Prose>{p.lede}</Prose>
        </p>
        <p className="type-data">
          {p.author} <span className="text-muted">· {p.affiliation} · {p.event}</span>
        </p>
      </div>
      <figure className="flex items-end gap-5">
        <figcaption className="small flex flex-col items-end gap-3 text-right">
          <span>
            {p.play}
            <br />
            <span className="type-data text-muted">{copy.attract.qrUrl}</span>
          </span>
          <span>
            {p.code}
            <br />
            <span className="type-data text-muted">{p.codeUrl}</span>
          </span>
        </figcaption>
        <img src={demoQr} alt="" className="block size-[168px] rounded-md" />
      </figure>
    </header>
  )
}

/** The pipeline in one row, under the header. */
function Steps() {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="type-label text-muted">{p.method.label}</h3>
      <ol className="grid grid-cols-5 gap-8">
        {p.method.steps.map((s, i) => (
          <li key={s.name} className="small flex flex-col gap-1">
            <span className="flex items-baseline gap-2 font-semibold">
              <span className="type-data font-normal text-muted">{i + 1}</span>
              {s.name}
            </span>
            <span className="text-muted">
              <Prose>{s.text}</Prose>
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Findings({ items }: { items: Finding[] }) {
  return (
    <ol className="grid grid-cols-2 gap-8">
      {items.map((f) => (
        <li key={f.key} className="flex flex-col gap-2 border-t-2 border-text pt-3">
          <span className="small font-semibold">{f.label}</span>
          <span className="figure">
            {f.value ?? '–'}
            {f.unit && (
              <span className="type-data ml-2 font-sans text-muted">
                <Prose>{f.unit}</Prose>
              </span>
            )}
          </span>
          <span className="small text-muted">{f.note}</span>
          {f.means && <span className="small mt-1 border-l-2 border-flipped pl-3">{f.means}</span>}
        </li>
      ))}
    </ol>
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
    <div className="flex flex-col gap-3">
      <dl className="grid grid-cols-[110px_1fr] gap-x-4 gap-y-2">
        {lines.map(([who, text]) => (
          <div key={who} className="contents">
            <dt className="type-label pt-0.5 text-muted">{who}</dt>
            <dd className="small line-clamp-2">{text}</dd>
          </div>
        ))}
        <dt className="type-label pt-0.5 text-muted">{p.example.verdict}</dt>
        <dd className={`type-data font-semibold ${OUTCOME_CLASS[outcome]}`}>{copy.verdict[outcome]}</dd>
      </dl>
      <p className="small text-muted">{readFeatures(features.slice(0, VISIBLE_FEATURES), outcome).join(' ')}</p>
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
  const context = (
    <>
      <Section label={p.why.label}>
        <p className="prose">
          <Prose>{p.why.body}</Prose>
        </p>
      </Section>
      {example && (
        <Section label={p.example.label}>
          <Round example={example} />
        </Section>
      )}
      <Section label={p.prereg.label}>
        <p className="small">
          <Prose>{fmt(p.prereg.body, { threshold: num(research.gate.threshold) })}</Prose>
        </p>
      </Section>
    </>
  )
  const results = (
    <div className="flex min-w-0 flex-col gap-6">
      <h2 className="title">{p.found}</h2>
      <div className="grid grid-cols-2 gap-16">
        <div className="flex flex-col gap-7">
          <Findings items={found.filter((f) => f.key === 'flip' || f.key === 'repair')} />
          <RatePlot rates={research.rates} />
          <p className="small text-muted">{p.ratesRead}</p>
        </div>
        <div className="flex flex-col gap-7">
          <Findings items={found.filter((f) => f.key === 'probe' || f.key === 'control')} />
          <ProbePlot probes={research.probes} gate={research.gate} />
          <p className="small text-muted">{p.probesRead}</p>
        </div>
      </div>
    </div>
  )
  return (
    <main
      data-ready=""
      className={`poster ${PORTRAIT ? 'portrait gap-7' : 'gap-9'} grid grid-rows-[auto_auto_1fr_auto] px-20 pt-16 pb-12`}
    >
      <Header />
      <Steps />
      {PORTRAIT ? (
        <div className="flex min-h-0 flex-col gap-8 border-t border-line pt-7">
          {results}
          <aside className="grid grid-cols-[1fr_1.5fr_0.8fr] gap-12 border-t border-line pt-8">{context}</aside>
        </div>
      ) : (
        <div className="grid min-h-0 grid-cols-[420px_1fr] gap-16 border-t border-line pt-8">
          <aside className="flex flex-col gap-7">{context}</aside>
          {results}
        </div>
      )}
      <footer className="small grid grid-cols-[1fr_1fr_1fr] gap-12 border-t border-line pt-5 text-muted">
        <p>
          <span className="font-semibold text-text">{p.limits}. </span>
          {copy.evidence.limitsBody}
        </p>
        <p>
          <span className="font-semibold text-text">{p.next.label}. </span>
          {p.next.body}
        </p>
        <p>{p.credits}</p>
      </footer>
    </main>
  )
}
