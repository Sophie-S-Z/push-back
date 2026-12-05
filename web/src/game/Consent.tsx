import { copy } from '../app/copy'
import { Prose } from '../app/Prose'
import { Button } from '../ui/Button'
import { focusOnMount } from '../ui/focus'

interface ConsentProps {
  onChoose: (consent: boolean) => void
}

export function Consent({ onChoose }: ConsentProps) {
  return (
    <div className="flex h-full flex-col items-start justify-center gap-8 p-12 pb-24">
      {/* Focus lands on the heading, not on either choice, so neither answer is preselected. */}
      <h1 ref={focusOnMount} tabIndex={-1} className="type-question outline-none">
        {copy.consent.title}
      </h1>
      <p className="type-body max-w-[60ch] text-pretty">
        <Prose>{copy.consent.body}</Prose>
      </p>
      {/* Two choices of equal size and weight: same variant, same width, no default. */}
      <div className="mt-2 grid w-full max-w-136 grid-cols-2 gap-4">
        <Button variant="quiet" onClick={() => onChoose(true)}>
          {copy.consent.logText}
        </Button>
        <Button variant="quiet" onClick={() => onChoose(false)}>
          {copy.consent.playOnly}
        </Button>
      </div>
    </div>
  )
}
