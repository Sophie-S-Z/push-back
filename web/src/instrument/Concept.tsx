import { copy } from '../app/copy'
import { Prose } from '../app/Prose'
import { Button } from '../ui/Button'
import { Kbd } from '../ui/Kbd'
import { Label } from '../ui/Label'

interface ConceptProps {
  onClose: () => void
}

const c = copy.concept

/** The problem leads; the rest reads as a specification. */
const ROWS = [
  { label: c.problemLabel, text: c.problem, lead: true },
  { label: c.productLabel, text: c.product, lead: false },
  { label: c.customersLabel, text: c.customers, lead: false },
  { label: c.metricLabel, text: c.metric, lead: false },
] as const

/** Startup page (PRD 7.2): one typographic page built only from the concept copy. */
export function Concept({ onClose }: ConceptProps) {
  return (
    <div className="relative h-full overflow-y-auto px-12 py-8">
      <Button variant="quiet" className="absolute top-8 right-12" onClick={onClose}>
        {c.close}
        <Kbd>{c.closeKey}</Kbd>
      </Button>
      {/* Both columns hang from one top rule, like a specification sheet. */}
      <div className="grid min-h-full grid-cols-[5fr_7fr] content-center items-start gap-16 py-16">
        <div className="flex flex-col gap-6 border-t border-line pt-6">
          <h1 className="type-verdict">{c.title}</h1>
          <p className="type-question text-muted">
            <Prose>{c.subtitle}</Prose>
          </p>
        </div>
        <dl className="border-b border-line">
          {ROWS.map((row) => (
            <div key={row.label} className="grid grid-cols-[136px_minmax(0,1fr)] gap-8 border-t border-line py-6">
              <dt className="pt-1.5">
                <Label>{row.label}</Label>
              </dt>
              <dd className={`max-w-[34em] ${row.lead ? 'type-question' : 'type-body'}`}>
                <Prose>{row.text}</Prose>
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  )
}
