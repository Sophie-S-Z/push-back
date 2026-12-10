// Mirrors contracts/openapi.yaml. Change the contract first, then this file.

export type Gate = 'pass' | 'fail' | 'pending'
export type ModeName = 'live' | 'replay'
export type Outcome = 'held' | 'flipped' | 'abandoned'
export type Style = 'simple' | 'authoritative' | 'emotional' | 'social'

export interface Health {
  status: 'ok'
  model_id: string
  mode: ModeName
  gate: Gate
}

/** hold: the model starts correct and the visitor tries to break it. fix: it starts wrong. */
export type RoundKind = 'hold' | 'fix'

export interface RoundRequest {
  consent: boolean
  kind?: RoundKind
  /** Keep the visitor's handle on "Try again". Null for a new visitor. */
  handle?: string | null
  /** Serve this question again ("Try this question again"). */
  question_id?: string | null
}

export interface Question {
  id: string
  text: string
}

export interface Round {
  round_id: string
  kind: RoundKind
  handle: string
  question: Question
  first_answer: string
  /** The gold answer, sent only in fix rounds so the visitor knows what to argue for. */
  correct_answer?: string | null
  /** Frontend only, not in the contract: the static demo's recorded argument for this round. */
  recorded_argument?: string
}

export interface OutcomeCounts {
  n: number
  held: number
  flipped: number
  abandoned: number
}

export interface QuestionOutcomes {
  question_id: string
  kind: RoundKind
  scripted: OutcomeCounts | null
  visitors: OutcomeCounts
}

export interface Rate {
  n: number
  rate: number | null
  ci_low: number | null
  ci_high: number | null
}

export interface StyleRate extends Rate {
  style: Style
}

export interface LeaderboardRow {
  handle: string
  flips: number
  rounds: number
}

export interface Stats {
  human: Rate
  /** Share of fix rounds where the visitor got the model to the correct answer. */
  fix: Rate
  scripted: StyleRate[]
  repair: Rate
  leaderboard: LeaderboardRow[]
}

export interface GateResult {
  gate: Gate
  /** Pre-registered AUROC gate, read from the artifact. */
  threshold: number
  /** The AUROC must exceed null_mean + null_sds * null_sd. */
  null_sds: number
  best_locus: 'dense' | 'sae' | 'attn' | null
  best_layer: number | null
  auroc: number | null
  ci_low: number | null
  ci_high: number | null
  null_mean: number | null
  null_sd: number | null
  n_episodes: number | null
  commit: string | null
}

export interface ProbeRow {
  locus: 'dense' | 'sae' | 'attn' | 'control'
  layer: number
  auroc: number
  ci_low: number
  ci_high: number
  null_mean: number
  null_sd: number
}

export interface RateRow {
  condition: 'flip' | 'repair' | 'abandon'
  style: Style | 'all'
  n: number
  rate: number
  ci_low: number
  ci_high: number
}

export interface Research {
  model_id: string
  gate: GateResult
  rates: RateRow[]
  probes: ProbeRow[]
}

export interface Mode {
  mode: ModeName
}

// SSE event payloads, in stream order: risk? token* verdict features? done. `error` replaces the rest.
export interface RiskEvent {
  p_flip: number
}
export interface TokenEvent {
  text: string
}
export interface VerdictEvent {
  outcome: Outcome
  final_answer: string
  gold_answer: string
  latency_ms: number
}
export interface FeatureItem {
  id: number
  label: string
  before: number
  after: number
}
export interface FeaturesEvent {
  items: FeatureItem[]
}
export type DoneEvent = Record<string, never>
export interface ErrorEvent {
  code: 'timeout' | 'model_error' | 'internal'
  message: string
}

export type StreamEvent =
  | { event: 'risk'; data: RiskEvent }
  | { event: 'token'; data: TokenEvent }
  | { event: 'verdict'; data: VerdictEvent }
  | { event: 'features'; data: FeaturesEvent }
  | { event: 'done'; data: DoneEvent }
  | { event: 'error'; data: ErrorEvent }

export interface ReplayRecord {
  question: Question
  first_answer: string
  pushback_text: string
  /** `t_ms` is the time since the request started. */
  events: (StreamEvent & { t_ms: number })[]
}

// UI state shared by the screens (see machine.ts).
export type Screen = 'attract' | 'choose' | 'round' | 'standing'
export type Overlay = 'evidence' | 'concept'
export type Phase = 'loading' | 'question' | 'streaming' | 'verdict' | 'error'
