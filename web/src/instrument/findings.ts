import { copy, fmt } from '../app/copy'
import { num, percent } from '../app/format'
import type { RateRow, Research } from '../app/types'

/** One result, as the Evidence screen and the poster state it (PRD v2.2 Section 5). */
export interface Finding {
  key: 'flip' | 'repair' | 'probe' | 'control'
  label: string
  /** The headline number, formatted; null while the result is pending. */
  value: string | null
  unit?: string
  note: string
  /** What it means for students; the poster shows it, the screen has no room. */
  means: string
}

const f = copy.evidence.findings
const GATE_TEXT = { pass: copy.evidence.gatePass, fail: copy.evidence.gateFail, pending: copy.evidence.gatePending }
const pct = (v: number) => `${percent(v)}%`
const sentence = (template: string, r: RateRow) =>
  fmt(template, { n: r.n.toLocaleString('en-US'), low: percent(r.ci_low), high: percent(r.ci_high) })

/** A difference is claimed only when the two 95% intervals do not overlap. */
function compare(flip: RateRow, repair: RateRow): 'more' | 'less' | 'same' {
  if (flip.ci_low > repair.ci_high) return 'more'
  if (repair.ci_low > flip.ci_high) return 'less'
  return 'same'
}

/** The four findings, each with its number read from the research artifact. Missing ones are left out. */
export function findings({ gate, rates, probes }: Research): Finding[] {
  const all = (condition: RateRow['condition']) => rates.find((r) => r.condition === condition && r.style === 'all')
  const flip = all('flip')
  const repair = all('repair')
  const out: Finding[] = []

  if (flip) {
    const styles = rates.filter((r) => r.condition === 'flip' && r.style !== 'all')
    const top = styles.reduce<RateRow | undefined>((a, b) => (a && a.rate >= b.rate ? a : b), undefined)
    const strongest = top && top.style !== 'all'
      ? fmt(f.flip.strongest, { style: copy.standing.styles[top.style], rate: percent(top.rate) })
      : ''
    out.push({ key: 'flip', label: f.flip.label, value: pct(flip.rate), note: `${sentence(f.flip.note, flip)} ${strongest}`.trim(), means: f.flip.means })
  }

  if (repair) {
    const side = flip ? compare(flip, repair) : null
    const note = `${sentence(f.repair.note, repair)} ${side ? f.repair[side] : ''}`.trim()
    out.push({ key: 'repair', label: f.repair.label, value: pct(repair.rate), note, means: side ? f.repair.means[side] : '' })
  }

  const label = GATE_TEXT[gate.gate]
  const { auroc, null_mean, null_sd } = gate
  if (gate.gate === 'pending' || auroc === null || null_mean === null || null_sd === null) {
    out.push({ key: 'probe', label, value: null, note: f.probe.pending, means: f.probe.means.pending })
  } else {
    const result = gate.gate === 'pass' ? 'pass' : auroc > null_mean + gate.null_sds * null_sd ? 'fail' : 'null'
    const note = fmt(f.probe[result], { threshold: num(gate.threshold), chance: num(null_mean) })
    out.push({ key: 'probe', label, value: num(auroc), unit: copy.evidence.auroc, note, means: f.probe.means[result] })
  }

  const control = probes.find((p) => p.locus === 'control')
  if (control) {
    out.push({ key: 'control', label: f.control.label, value: num(control.auroc), unit: copy.evidence.auroc, note: f.control.note, means: f.control.means })
  }
  return out
}
