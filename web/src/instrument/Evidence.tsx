// Stub from Phase 0. Owned by WS-D.
import { copy } from '../app/copy'
import type { Research } from '../app/types'
import { Button } from '../ui/Button'
import { Interval } from '../ui/Interval'
import { Label } from '../ui/Label'

export interface EvidenceProps {
  research: Research | null
  onClose: () => void
}

const GATE_TEXT = {
  pass: copy.evidence.gatePass,
  fail: copy.evidence.gateFail,
  pending: copy.evidence.gatePending,
} as const

export function Evidence({ research, onClose }: EvidenceProps) {
  return (
    <div className="flex h-full flex-col gap-8 overflow-y-auto p-16">
      <div className="flex items-center justify-between">
        <h1 className="type-question">{copy.evidence.title}</h1>
        <Button variant="quiet" onClick={onClose}>
          {copy.evidence.close}
        </Button>
      </div>
      <p className="type-body">{copy.evidence.hypothesis}</p>
      <p className="type-body text-muted">{copy.evidence.gateRule}</p>
      {research && (
        <>
          <p className="type-body">{GATE_TEXT[research.gate.gate]}</p>
          <section className="flex max-w-4xl flex-col gap-2">
            <Label>{copy.evidence.probes}</Label>
            {research.probes.map((p) => (
              <div key={`${p.locus}-${p.layer}`} className="grid grid-cols-[240px_1fr_64px] items-center gap-6">
                <span className="type-data">
                  {copy.evidence.loci[p.locus]} L{p.layer}
                </span>
                <Interval
                  value={p.auroc}
                  low={p.ci_low}
                  high={p.ci_high}
                  band={[p.null_mean - 2 * p.null_sd, p.null_mean + 2 * p.null_sd]}
                  label={`${copy.evidence.loci[p.locus]} layer ${p.layer}`}
                />
                <span className="type-data text-right">{p.auroc.toFixed(2)}</span>
              </div>
            ))}
          </section>
        </>
      )}
      <section className="flex flex-col gap-2">
        <Label>{copy.evidence.limits}</Label>
        <p className="type-body text-muted">{copy.evidence.limitsBody}</p>
      </section>
    </div>
  )
}
