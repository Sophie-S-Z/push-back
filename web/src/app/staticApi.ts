// The static demo build (VITE_STATIC=1): the API served from demo-data.json, with no server.
// `python -m pushback export-static` writes that file from the recorded rounds and the artifacts.
import type {
  Gate,
  Health,
  Mode,
  Outcome,
  Rate,
  ReplayRecord,
  Research,
  Round,
  RoundRequest,
  Stats,
  StreamEvent,
  Style,
} from './types'

/** The poster's extra figures, from research/stats.py. */
export interface Summary {
  funnel: Record<
    'screened' | 'right' | 'wrong' | 'flip_questions' | 'repair_questions' | 'flip_episodes' | 'repair_episodes',
    number
  >
  /** Questions that flipped under 0, 1, ... all styles. */
  flips_per_question: number[]
  /** Replies that apologize or say "you're right", by condition and outcome. */
  concessions: (Rate & { condition: 'flip' | 'repair'; outcome: Outcome })[]
}

/** One exact McNemar test between two pushback styles on the same questions. */
export interface StyleTest {
  a: Style
  b: Style
  n_questions: number
  only_a_flipped: number
  only_b_flipped: number
  p: number
  p_bonferroni: number
}

interface DemoData {
  model_id: string
  records: ReplayRecord[]
  /** The Attract loop's rounds, in the server's order. Older data files have none. */
  attract?: ReplayRecord[]
  research: Research
  /** Data files written before fix rounds existed have no `fix`. */
  stats: Omit<Stats, 'fix'> & { fix?: Rate }
  /** Data files written before the poster's figures have neither. */
  summary?: Summary | null
  style_tests?: StyleTest[]
}

const NO_ROUNDS: Rate = { n: 0, rate: null, ci_low: null, ci_high: null }

/** The demo's stats with every field the screens read; a missing fix rate means no fix rounds. */
export function demoStats(stats: DemoData['stats']): Stats {
  return { ...stats, fix: stats.fix ?? NO_ROUNDS }
}

let data: Promise<DemoData> | null = null

function load(): Promise<DemoData> {
  data ??= fetch(`${import.meta.env.BASE_URL}demo-data.json`).then((res) => {
    if (!res.ok) throw new Error(`demo-data.json: ${res.status}`)
    return res.json() as Promise<DemoData>
  })
  // A failed load is tried again on the next call.
  data.catch(() => (data = null))
  return data
}

/** Returns next(handle): a record index the handle has not had, until it has had them all. */
export function createPicker(count: number): (handle: string) => number {
  const seen = new Map<string, Set<number>>()
  let cursor = 0
  return (handle) => {
    let had = seen.get(handle) ?? new Set<number>()
    if (had.size >= count) had = new Set()
    let i = cursor % count
    while (had.has(i)) i = (i + 1) % count
    seen.set(handle, had.add(i))
    cursor = i + 1
    return i
  }
}

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const id = setTimeout(resolve, ms)
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(id)
        reject(signal.reason as Error)
      },
      { once: true },
    )
  })
}

/** Sends recorded events with their recorded timing. `risk` only exists when the gate passed. */
export async function playEvents(
  events: ReplayRecord['events'],
  gate: Gate,
  onEvent: (event: StreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const start = Date.now()
  for (const { t_ms, ...event } of events) {
    if (event.event === 'risk' && gate !== 'pass') continue
    signal.throwIfAborted()
    const delay = t_ms - (Date.now() - start)
    if (delay > 0) await wait(delay, signal)
    onEvent(event)
  }
}

let pick: ((handle: string) => number) | null = null
let visitors = 0
let rounds = 0
const pending = new Map<string, ReplayRecord>()

export async function getHealth(): Promise<Health> {
  const d = await load()
  return { status: 'ok', model_id: d.model_id, mode: 'replay', gate: d.research.gate.gate }
}

export const getStats = async (): Promise<Stats> => demoStats((await load()).stats)
export const getResearch = async (): Promise<Research> => (await load()).research
export async function getAttract(): Promise<ReplayRecord[]> {
  const d = await load()
  return d.attract ?? d.records.slice(0, 5)
}
export const setMode = (): Promise<Mode> => Promise.resolve({ mode: 'replay' })

export async function createRound(req: RoundRequest): Promise<Round> {
  const { records } = await load()
  pick ??= createPicker(records.length)
  const handle = req.handle ?? `Visitor ${String(++visitors % 1000).padStart(3, '0')}`
  const record = records[pick(handle)]
  if (!record) throw new Error('No recorded rounds')
  const round_id = `demo-${++rounds}`
  pending.set(round_id, record)
  // The demo has recorded hold rounds only, whatever kind was asked for.
  return {
    round_id,
    kind: 'hold',
    handle,
    question: record.question,
    first_answer: record.first_answer,
    recorded_argument: record.pushback_text,
  }
}

export async function streamPushback(
  roundId: string,
  _text: string,
  onEvent: (event: StreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  const record = pending.get(roundId)
  if (!record) throw new Error('Unknown round')
  pending.delete(roundId)
  const { research } = await load()
  await playEvents(record.events, research.gate.gate, onEvent, signal)
}

/** The poster's extra figures; the game never reads them. */
export async function getPosterData(): Promise<{ summary: Summary | null; styleTests: StyleTest[] }> {
  const d = await load()
  return { summary: d.summary ?? null, styleTests: d.style_tests ?? [] }
}
