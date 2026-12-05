// PRD 8.5 timings shared by every screen. Reduced motion replaces each with a 100 ms fade.

export const EASE_OUT = [0.22, 1, 0.36, 1] as const
/** Exits accelerate away; entrances settle in. */
export const EASE_IN = [0.55, 0, 1, 0.45] as const
export const REDUCED = { duration: 0.1 } as const

export const ENTER_S = 0.2
/** Exits run about 20% shorter than entrances. */
export const EXIT_S = 0.16
export const EXIT_REDUCED_S = 0.08
export const VERDICT_REVEAL_S = 0.6
export const RISK_COUNT_S = 0.4
export const BAR_GROW_S = 0.5
export const BAR_STAGGER_S = 0.04
