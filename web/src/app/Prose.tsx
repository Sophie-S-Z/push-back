import { Fragment, type ReactNode } from 'react'

/** Acronyms in running text. Labels set in uppercase are left alone; they are capitals throughout. */
const ACRONYM = /\b(AI|SAE|AUROC|CI|SD)\b/g

/** Running text with each acronym in small capitals, so it does not shout over the words around it. */
export function Prose({ children }: { children: string }): ReactNode {
  const parts = children.split(ACRONYM)
  if (parts.length === 1) return children
  return parts.map((part, i) =>
    // split() with a capture group puts the matches at the odd indices.
    i % 2 === 1 ? (
      <abbr key={i} className="tracking-[0.03em] no-underline [font-variant-caps:all-small-caps]">
        {part}
      </abbr>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  )
}
