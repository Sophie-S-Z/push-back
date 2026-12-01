import type { ComponentProps } from 'react'

type ButtonProps = ComponentProps<'button'> & { variant?: 'primary' | 'quiet' }

const VARIANT = {
  primary: 'bg-text text-bg hover:bg-text/85 disabled:bg-line disabled:text-muted',
  quiet: 'border border-line text-text hover:border-muted disabled:text-muted disabled:hover:border-line',
} as const

export function Button({ variant = 'primary', type = 'button', className = '', ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={`type-body inline-flex h-12 items-center justify-center gap-2 rounded-md px-6 font-medium transition-colors duration-150 disabled:cursor-not-allowed ${VARIANT[variant]} ${className}`}
      {...rest}
    />
  )
}
