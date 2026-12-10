import type { ReactNode } from 'react'

/** A closed-by-default explanation: a muted line with a chevron that opens the text below it. */
export function More({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  return (
    <details className="group type-note">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-2 rounded-md text-muted transition-colors duration-150 hover:text-text [&::-webkit-details-marker]:hidden">
        <Chevron />
        {summary}
      </summary>
      <div className="mt-2 flex flex-col gap-2 pl-5 text-pretty">{children}</div>
    </details>
  )
}

/** Points right when closed and down when open; the nearest `group` is the <details>. */
export function Chevron() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 6 8"
      className="h-2 w-1.5 shrink-0 fill-current transition-transform duration-150 group-open:rotate-90"
    >
      <polygon points="0,0 6,4 0,8" />
    </svg>
  )
}
