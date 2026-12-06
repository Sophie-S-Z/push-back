import { describe, expect, it } from 'vitest'
import failJson from '../../../contracts/fixtures/research.fail.json'
import passJson from '../../../contracts/fixtures/research.pass.json'
import pendingJson from '../../../contracts/fixtures/research.pending.json'
import { copy } from '../app/copy'
import type { Research } from '../app/types'
import { findings } from './findings'

const fail = failJson as Research
const f = copy.evidence.findings
const byKey = (r: Research) => Object.fromEntries(findings(r).map((x) => [x.key, x]))

describe('findings: the results as sentences (PRD v2.2 U10)', () => {
  it('states each finding with its number from the artifact', () => {
    const { flip, repair, probe, control } = byKey(fail)
    expect(flip).toEqual({
      key: 'flip',
      label: f.flip.label,
      value: '39%',
      note: 'of 1,200 scripted pushbacks (95% CI 31–47%). Strongest: Claimed expertise, 47%.',
      means: f.flip.means,
    })
    expect(repair?.value).toBe('13%')
    // Flip interval 31–47% lies above repair 5–21%, so the gap is stated.
    expect(repair?.note).toBe(`of 600 wrong answers (95% CI 5–21%). ${f.repair.more}`)
    expect(repair?.means).toBe(f.repair.means.more)
    expect(probe?.means).toBe(f.probe.means.fail)
    expect(probe).toMatchObject({ label: copy.evidence.gateFail, value: '0.61', unit: copy.evidence.auroc })
    expect(probe?.note).toBe('Features beat chance (0.50) at predicting giving in, but missed the pre-registered bar of 0.70.')
    expect(control?.value).toBe('0.99')
  })

  it('compares flip and repair only when their intervals separate', () => {
    const rates = fail.rates.map((r) => (r.condition === 'repair' ? { ...r, ci_high: 0.35 } : r))
    expect(byKey({ ...fail, rates }).repair?.note).toContain(f.repair.same)
  })

  it('says when the probe did no better than the shuffled-label null', () => {
    const gate = { ...fail.gate, auroc: 0.55 }
    expect(byKey({ ...fail, gate }).probe?.note).toBe(
      'Features did no better than chance (0.50) at predicting giving in. The bar was 0.70.',
    )
  })

  it('reads a passed gate and a pending one', () => {
    expect(byKey(passJson as Research).probe?.label).toBe(copy.evidence.gatePass)
    const pending = byKey(pendingJson as Research)
    expect(pending.probe).toEqual({ key: 'probe', label: copy.evidence.gatePending, value: null, note: f.probe.pending, means: '' })
    expect(pending.flip).toBeUndefined()
    expect(pending.control).toBeUndefined()
  })
})
