import type { ReactNode } from 'react'

/** The line a table or plot shows in place of rows it does not have yet. */
export function Empty({ children }: { children: ReactNode }) {
  return <p className="type-data border-t border-line pt-3 text-muted">{children}</p>
}
