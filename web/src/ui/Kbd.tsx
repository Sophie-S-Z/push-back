import type { ReactNode } from 'react'

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="type-label inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-line px-1 text-text">
      {children}
    </kbd>
  )
}
