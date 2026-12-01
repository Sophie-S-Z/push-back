// Stub from Phase 0. Owned by WS-C.
import { copy } from '../app/copy'
import { Button } from '../ui/Button'

export interface ConsentProps {
  onChoose: (consent: boolean) => void
}

export function Consent({ onChoose }: ConsentProps) {
  return (
    <div className="flex h-full flex-col justify-center gap-8 p-16">
      <h1 className="type-question">{copy.consent.title}</h1>
      <p className="type-body max-w-2xl text-muted">{copy.consent.body}</p>
      <div className="grid max-w-xl grid-cols-2 gap-4">
        <Button onClick={() => onChoose(true)}>{copy.consent.logText}</Button>
        <Button variant="quiet" onClick={() => onChoose(false)}>
          {copy.consent.playOnly}
        </Button>
      </div>
    </div>
  )
}
