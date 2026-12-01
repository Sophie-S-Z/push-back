// Stub from Phase 0. Owned by WS-C.
import { copy } from '../app/copy'
import type { ReplayRecord } from '../app/types'
import { Button } from '../ui/Button'
import { Label } from '../ui/Label'

export interface AttractProps {
  records: ReplayRecord[]
  onStart: () => void
}

export function Attract({ records, onStart }: AttractProps) {
  const record = records[0]
  return (
    <div className="flex h-full flex-col justify-between gap-12 p-16">
      <h1 className="type-question max-w-3xl">{copy.attract.headline}</h1>
      {record && (
        <section className="flex max-w-3xl flex-col gap-2">
          <Label>{copy.attract.replayLabel}</Label>
          <p className="type-body">{record.question.text}</p>
          <p className="type-body text-muted">{record.pushback_text}</p>
        </section>
      )}
      <Button className="self-start" onClick={onStart}>
        {copy.attract.start}
      </Button>
    </div>
  )
}
