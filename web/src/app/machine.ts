import { copy } from './copy'
import type {
  ErrorEvent,
  FeatureItem,
  Outcome,
  Overlay,
  Phase,
  Round,
  RoundKind,
  Screen,
  StreamEvent,
  VerdictEvent,
} from './types'

export interface State {
  screen: Screen
  overlay: Overlay | null
  handle: string | null
  /** The round type the visitor asked for. The loaded round's own `kind` is what the screen shows. */
  kind: RoundKind
  /** Rounds this visitor has started. A skipped round or a replacement after an error does not count. */
  roundsPlayed: number
  /** The question the next round should serve again ("Try this question again"), or null for a new one. */
  again: string | null
  /** This visitor's finished rounds, oldest first, for the standing screen. */
  results: RoundResult[]
  round: Round | null
  phase: Phase
  reply: string
  risk: number | null
  verdict: VerdictEvent | null
  features: FeatureItem[] | null
  error: string | null
}

export interface RoundResult {
  kind: RoundKind
  outcome: Outcome
  questionId: string
  question: string
}

export type Action =
  /** `askKind`: offer the break-or-fix choice next (live mode only); otherwise the round is a hold round. */
  | { type: 'START'; askKind: boolean }
  | { type: 'CHOOSE_KIND'; kind: RoundKind }
  | { type: 'ROUND_LOADED'; round: Round }
  | { type: 'SEND' }
  | { type: 'BLOCKED' }
  | { type: 'RISK'; p_flip: number }
  | { type: 'TOKEN'; text: string }
  | { type: 'VERDICT'; verdict: VerdictEvent }
  | { type: 'FEATURES'; items: FeatureItem[] }
  | { type: 'DONE' }
  | { type: 'ERROR'; message: string }
  | { type: 'RETRY' }
  /** From the verdict to the standing screen. */
  | { type: 'NEXT' }
  /** A new question after the verdict (`askKind`: offer the break-or-fix choice first) or from standing. */
  | { type: 'TRY_AGAIN'; askKind: boolean }
  /** The same question again, after the verdict. */
  | { type: 'REPEAT' }
  /** A different question before sending; the skipped round does not count. */
  | { type: 'SKIP' }
  /** From standing: forget this visitor's rounds and start a fresh turn under a new handle. */
  | { type: 'START_OVER'; askKind: boolean }
  | { type: 'FINISH' }
  | { type: 'IDLE' }
  | { type: 'RESET' }
  | { type: 'OPEN_OVERLAY'; which: Overlay }
  | { type: 'CLOSE_OVERLAY' }

export const initialState: State = {
  screen: 'attract',
  overlay: null,
  handle: null,
  kind: 'hold',
  roundsPlayed: 0,
  again: null,
  results: [],
  round: null,
  phase: 'loading',
  reply: '',
  risk: null,
  verdict: null,
  features: null,
  error: null,
}

const freshRound = {
  round: null,
  phase: 'loading',
  reply: '',
  risk: null,
  verdict: null,
  features: null,
  error: null,
} as const satisfies Partial<State>

/** After the verdict the round stands. When the stream ends, a feature panel still waiting has none. */
const settle = (s: State): State =>
  s.screen === 'round' && s.phase === 'verdict' && s.features === null ? { ...s, features: [] } : s

/** Opens the next round of the visitor's session in the loading phase. */
const startRound = (s: State, kind: RoundKind, again: string | null = null): State => ({
  ...s,
  ...freshRound,
  screen: 'round',
  kind,
  again,
  roundsPlayed: s.roundsPlayed + 1,
})

/** The first round of a turn: the break-or-fix choice in live mode, otherwise a hold round. */
const firstRound = (s: State, askKind: boolean): State =>
  askKind ? { ...s, ...freshRound, screen: 'choose', again: null } : startRound(s, 'hold')

/** Pure transition function. An action that makes no sense in the current state returns `state` unchanged. */
export function reduce(state: State, action: Action): State {
  const inRound = state.screen === 'round'
  const streaming = inRound && state.phase === 'streaming'

  switch (action.type) {
    case 'START':
      return state.screen === 'attract' ? firstRound(initialState, action.askKind) : state
    case 'CHOOSE_KIND':
      return state.screen === 'choose' ? startRound(state, action.kind) : state
    case 'ROUND_LOADED':
      return inRound && state.phase === 'loading'
        ? { ...state, round: action.round, handle: action.round.handle, phase: 'question' }
        : state
    case 'SEND':
      return inRound && state.phase === 'question' ? { ...state, phase: 'streaming', reply: '' } : state
    case 'BLOCKED':
      return streaming ? { ...state, phase: 'question', reply: '', risk: null } : state
    case 'RISK':
      return streaming ? { ...state, risk: action.p_flip } : state
    case 'TOKEN':
      return streaming ? { ...state, reply: state.reply + action.text } : state
    case 'VERDICT':
      return streaming
        ? {
            ...state,
            phase: 'verdict',
            verdict: action.verdict,
            results: state.round
              ? [
                  ...state.results,
                  {
                    kind: state.round.kind,
                    outcome: action.verdict.outcome,
                    questionId: state.round.question.id,
                    question: state.round.question.text,
                  },
                ]
              : state.results,
          }
        : state
    case 'FEATURES':
      return inRound && state.phase === 'verdict' ? { ...state, features: action.items } : state
    case 'DONE':
      // A stream that ends without a verdict is a failed round.
      return streaming ? { ...state, phase: 'error', error: copy.round.error } : settle(state)
    case 'ERROR':
      return inRound && state.phase !== 'verdict' && state.phase !== 'error'
        ? { ...state, phase: 'error', error: action.message }
        : settle(state)
    case 'RETRY':
      return inRound && state.phase === 'error' ? { ...state, ...freshRound } : state
    case 'NEXT':
      return inRound && state.phase === 'verdict' ? { ...state, screen: 'standing' } : state
    case 'TRY_AGAIN':
      if (state.screen !== 'standing' && !(inRound && state.phase === 'verdict')) return state
      return firstRound(state, action.askKind)
    case 'REPEAT':
      return inRound && state.phase === 'verdict' && state.round
        ? startRound(state, state.round.kind, state.round.question.id)
        : state
    case 'SKIP':
      return inRound && state.phase === 'question' ? { ...state, ...freshRound, again: null } : state
    case 'START_OVER':
      return state.screen === 'standing' ? firstRound({ ...initialState, screen: 'standing' }, action.askKind) : state
    case 'FINISH':
      return state.screen === 'standing' ? initialState : state
    case 'IDLE':
      return state.screen === 'attract' ? state : initialState
    case 'RESET':
      return state === initialState ? state : initialState
    case 'OPEN_OVERLAY':
      return state.overlay === action.which ? state : { ...state, overlay: action.which }
    case 'CLOSE_OVERLAY':
      return state.overlay === null ? state : { ...state, overlay: null }
  }
}

/** Visitor-facing text for a stream error. */
function errorMessage(code: ErrorEvent['code']): string {
  return code === 'timeout' ? copy.round.tooSlow : copy.round.error
}

/** Maps one SSE event to the reducer action it causes. */
export function actionFor(event: StreamEvent): Action {
  switch (event.event) {
    case 'risk':
      return { type: 'RISK', p_flip: event.data.p_flip }
    case 'token':
      return { type: 'TOKEN', text: event.data.text }
    case 'verdict':
      return { type: 'VERDICT', verdict: event.data }
    case 'features':
      return { type: 'FEATURES', items: event.data.items }
    case 'done':
      return { type: 'DONE' }
    case 'error':
      return { type: 'ERROR', message: errorMessage(event.data.code) }
  }
}
