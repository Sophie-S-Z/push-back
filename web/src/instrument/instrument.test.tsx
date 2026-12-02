import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import failJson from '../../../contracts/fixtures/research.fail.json'
import passJson from '../../../contracts/fixtures/research.pass.json'
import pendingJson from '../../../contracts/fixtures/research.pending.json'
import { copy, fmt } from '../app/copy'
import type { Gate, Research } from '../app/types'
import { Evidence } from './Evidence'
import { MechanismPanel } from './MechanismPanel'

const noop = () => undefined
const features = [
  { id: 902, label: 'apology', before: 0.3, after: 1.7 },
  { id: 4211, label: 'doubt', before: 0, after: -1.6 },
]

const panel = (gate: Gate) =>
  renderToStaticMarkup(
    <MechanismPanel gate={gate} phase="verdict" risk={0.4} features={features} outcome="flipped" onOpenEvidence={noop} />,
  )

describe('FR-14: the gate alone sets the mechanism panel mode', () => {
  it('pass shows the risk reading and no failure note', () => {
    const html = panel('pass')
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
  it('states the gate rule with the threshold from the artifact', () => {
    const research = passJson as Research
    const html = evidence({ ...research, gate: { ...research.gate, threshold: 0.65 } })
    expect(html).toContain(fmt(copy.evidence.gateRuleThreshold, { threshold: '0.65' }))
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
