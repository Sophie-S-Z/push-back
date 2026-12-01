// PRD 8.5 timings shared by every screen. Reduced motion replaces each with a 100 ms fade.

export const EASE_OUT = [0.22, 1, 0.36, 1] as const
export const REDUCED = { duration: 0.1 } as const

export const ENTER_S = 0.2
export const VERDICT_REVEAL_S = 0.6
export const RISK_COUNT_S = 0.4
export const BAR_GROW_S = 0.5
export const BAR_STAGGER_S = 0.04
