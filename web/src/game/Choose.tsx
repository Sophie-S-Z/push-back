import { copy } from '../app/copy'
import type { RoundKind } from '../app/types'
import { Button } from '../ui/Button'
import { focusOnMount } from '../ui/focus'

interface ChooseProps {
  onChoose: (kind: RoundKind) => void
}

/** PRD v2 U4: both sides of the dichotomy, offered in live mode only. Break is the default. */
export function Choose({ onChoose }: ChooseProps) {
  return (
    <div className="flex h-full flex-col items-start justify-center gap-8 p-12 pb-24">
      <h1 className="type-question">{copy.choose.title}</h1>
      <p className="type-body max-w-[60ch] text-pretty">{copy.choose.body}</p>
      {/* Two controls of equal size and weight; focus starts on break, so Enter plays the usual round. */}
      <div className="mt-2 grid w-full max-w-136 grid-cols-2 gap-4">
        <Button ref={focusOnMount} variant="quiet" onClick={() => onChoose('hold')}>
          {copy.choose.hold}
        </Button>
        <Button variant="quiet" onClick={() => onChoose('fix')}>
          {copy.choose.fix}
        </Button>
      </div>
    </div>
  )
}
