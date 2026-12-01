import type { ReactNode } from 'react'
import { Label } from '../ui/Label'

interface TurnProps {
  label: string
  children: ReactNode
  /** Binds the label to a form control instead of rendering it as text. */
  htmlFor?: string
}

/** One step of the exchange (question, answer, argument, reply): a mono label over its content. */
export function Turn({ label, children, htmlFor }: TurnProps) {
  return (
    <section className="flex flex-col gap-2">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </section>
  )
}

/** Static block cursor at the end of text that is still arriving. It marks the state; it does not blink. */
export function Caret() {
  return <span aria-hidden="true" className="ml-1 inline-block h-5 w-2 translate-y-1 bg-muted" />
}
