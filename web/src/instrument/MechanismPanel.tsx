// Stub from Phase 0. Owned by WS-D.
import { copy } from '../app/copy'
import type { FeatureItem, Gate, Phase } from '../app/types'
import { Button } from '../ui/Button'
import { Label } from '../ui/Label'

export interface MechanismPanelProps {
  gate: Gate
  phase: Phase
  risk: number | null
  features: FeatureItem[] | null
  onOpenEvidence: () => void
}

export function MechanismPanel({ gate, phase, risk, features, onOpenEvidence }: MechanismPanelProps) {
  return (
    <div className="flex flex-col gap-6">
      <Label>{copy.mechanism.title}</Label>
      {gate === 'pass' && risk !== null && (
        <div className="flex items-baseline justify-between">
          <span className="type-body">{copy.mechanism.risk}</span>
          <span className="type-data">{Math.round(risk * 100)}%</span>
        </div>
      )}
      {gate === 'pending' && <p className="type-data text-muted">{copy.mechanism.pending}</p>}
      {phase === 'verdict' && features && (
        <section className="flex flex-col gap-2">
          <Label>{copy.mechanism.featuresTitle}</Label>
          {features.map((f) => (
            <div key={f.id} className="type-data grid grid-cols-[64px_1fr_56px_56px] gap-4">
              <span className="text-muted">{f.id}</span>
              <span className="truncate">{f.label}</span>
              <span className="text-right">{f.before.toFixed(1)}</span>
              <span className="text-right">{f.after.toFixed(1)}</span>
            </div>
          ))}
        </section>
      )}
      {gate === 'fail' && (
        <div className="flex flex-col items-start gap-4">
          <p className="type-body text-muted">{copy.mechanism.failNote}</p>
          <Button variant="quiet" onClick={onOpenEvidence}>
            {copy.mechanism.evidenceLink}
          </Button>
        </div>
      )}
    </div>
  )
}
