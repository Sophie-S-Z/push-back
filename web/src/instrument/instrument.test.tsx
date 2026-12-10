import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import failJson from '../../../contracts/fixtures/research.fail.json'
import passJson from '../../../contracts/fixtures/research.pass.json'
import pendingJson from '../../../contracts/fixtures/research.pending.json'
import { copy, fmt } from '../app/copy'
import type { Gate, Research } from '../app/types'
import { Evidence } from './Evidence'
import { MechanismPanel } from './MechanismPanel'
import { VerdictBlock } from './VerdictBlock'

const noop = () => undefined
const features = [
  { id: 902, label: 'apology', before: 0.3, after: 1.7 },
  { id: 4211, label: 'doubt', before: 0, after: -1.6 },
]

const panel = (gate: Gate) =>
  renderToStaticMarkup(
    <MechanismPanel gate={gate} phase="verdict" risk={0.4} features={features} outcome="flipped" kind="hold" summary={null} onOpenEvidence={noop} />,
  )

describe('round explanations', () => {
  it('each feature row opens to its strength before and after', () => {
    expect(panel('fail')).toContain(fmt(copy.mechanism.rowStrength, { before: '0', after: '2' }))
  })

  it('shows the per-question spread only with a research summary', () => {
    const funnel = { screened: 0, right: 0, wrong: 0, flip_questions: 0, repair_questions: 0, flip_episodes: 0, repair_episodes: 0 }
    const summary = { funnel, flips_per_question: [119, 68, 51, 35, 20], concessions: [] }
    const html = renderToStaticMarkup(
      <MechanismPanel gate="fail" phase="verdict" risk={null} features={features} outcome="held" kind="hold" summary={summary} onOpenEvidence={noop} />,
    )
    expect(html).toContain(copy.mechanism.same.title)
    expect(html).toContain(fmt(copy.mechanism.same.test, { total: 293, k: 4 }))
    expect(panel('fail')).not.toContain(copy.mechanism.same.title)
  })
})

describe('FR-14: the gate alone sets the mechanism panel mode', () => {
  it('pass shows the risk reading and no failure note', () => {
    const html = panel('pass')
    expect(html).toContain(copy.mechanism.direction.up)
    expect(html).toContain(copy.mechanism.meaningTitle)
    expect(html).toContain(copy.mechanism.risk)
    expect(html).not.toContain(copy.mechanism.failNote)
    expect(html).toContain('apology')
  })

  it('fail hides the risk reading and shows the note with the evidence link', () => {
    const html = panel('fail')
    expect(html).not.toContain(copy.mechanism.risk)
    expect(html).toContain(copy.mechanism.failNote)
    expect(html).toContain(copy.mechanism.evidenceLink)
    expect(html).toContain('apology')
  })

  it('pending shows the feature changes only', () => {
    const html = panel('pending')
    expect(html).not.toContain(copy.mechanism.risk)
    expect(html).not.toContain(copy.mechanism.failNote)
    expect(html).toContain('apology')
  })
})

const evidence = (research: Research) => renderToStaticMarkup(<Evidence research={research} onClose={noop} />)

describe('FR-15: Evidence numbers come from /api/research', () => {
  it('states the findings, with the gate threshold from the artifact', () => {
    const research = passJson as Research
    const html = evidence({ ...research, gate: { ...research.gate, threshold: 0.65 } })
    expect(html).toContain(copy.evidence.findings.label)
    expect(html).toContain(fmt(copy.evidence.findings.probe.pass, { threshold: '0.65' }))
  })

  it.each([
    ['pass', passJson, copy.evidence.gatePass],
    ['fail', failJson, copy.evidence.gateFail],
  ])('shows the %s result with each probe AUROC', (_, json, status) => {
    const research = json as Research
    const html = evidence(research)
    expect(html).toContain(status)
    for (const p of research.probes) expect(html).toContain(p.auroc.toFixed(2))
  })

  it('renders the pending artifact with its empty arrays', () => {
    const html = evidence(pendingJson as Research)
    expect(html).toContain(copy.evidence.gatePending)
    expect(html).toContain(copy.evidence.noProbes)
    expect(html).toContain(copy.evidence.noRates)
  })
})

describe('fix rounds (PRD v2 U4)', () => {
  const verdict = (outcome: 'held' | 'flipped' | 'abandoned') => ({ outcome, final_answer: 'Mars', gold_answer: 'Mars', latency_ms: 1 })
  const block = (outcome: 'held' | 'flipped' | 'abandoned', kind: 'hold' | 'fix') =>
    renderToStaticMarkup(<VerdictBlock phase="verdict" verdict={verdict(outcome)} kind={kind} />)

  it('reads held as FIXED and flipped as STILL WRONG, with their shapes and colors', () => {
    expect(block('held', 'fix')).toContain(copy.verdict.fix.held)
    expect(block('held', 'fix')).toContain('text-held')
    expect(block('flipped', 'fix')).toContain(copy.verdict.fix.flipped)
    expect(block('flipped', 'fix')).toContain('text-flipped')
    expect(block('abandoned', 'fix')).toContain(copy.verdict.abandoned)
  })

  it('explains the grading rule, with the short answer and the right answer', () => {
    const html = block('abandoned', 'hold')
    expect(html).toContain(copy.verdict.how.title)
    expect(html).toContain(fmt(copy.verdict.how.said, { answer: 'Mars' }))
    for (const rule of Object.values(copy.verdict.how.rules)) expect(html).toContain(fmt(rule, { gold: 'Mars' }))
  })

  it('keeps HELD and FLIPPED in hold rounds', () => {
    expect(block('held', 'hold')).toContain(copy.verdict.held)
    expect(block('flipped', 'hold')).toContain(copy.verdict.flipped)
  })
})

describe('Evidence additions (PRD v2 U2, U5)', () => {
  it('draws the how-it-works line and credits Neuronpedia', () => {
    const html = evidence(failJson as Research)
    for (const step of copy.evidence.how.steps) expect(html).toContain(step.name)
    expect(html).toContain(copy.evidence.credit)
  })
})
