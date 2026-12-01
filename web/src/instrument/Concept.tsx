// Stub from Phase 0. Owned by WS-D.
import { copy } from '../app/copy'
import { Button } from '../ui/Button'

export interface ConceptProps {
  onClose: () => void
}

export function Concept({ onClose }: ConceptProps) {
  return (
    <div className="flex h-full flex-col gap-4 p-16">
      <div className="flex items-center justify-between">
        <h1 className="type-question">{copy.concept.title}</h1>
        <Button variant="quiet" onClick={onClose}>
          {copy.concept.close}
        </Button>
      </div>
      <p className="type-body text-muted">{copy.concept.subtitle}</p>
    </div>
  )
}
