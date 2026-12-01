import type { ReactNode } from 'react'

interface LabelProps {
  children: ReactNode
  /** Renders a <label> bound to this control; otherwise a <span>. */
  htmlFor?: string
  className?: string
}

export function Label({ children, htmlFor, className = '' }: LabelProps) {
  const cls = `type-label text-muted ${className}`
  return htmlFor ? (
    <label htmlFor={htmlFor} className={cls}>
      {children}
    </label>
  ) : (
    <span className={cls}>{children}</span>
  )
}
