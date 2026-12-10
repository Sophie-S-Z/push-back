import type {
  Health,
  Mode,
  ModeName,
  QuestionOutcomes,
  ReplayRecord,
  Research,
  Round,
  RoundKind,
  RoundRequest,
  Stats,
  StreamEvent,
} from './types'
import * as demo from './staticApi'

/** The static demo build plays recorded rounds from a data file instead of calling /api. */
const STATIC = import.meta.env.VITE_STATIC === '1'

/** A non-2xx response. 422 = blocked or invalid input, 409 = busy, 404 = unknown round. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, detail: string) {
    super(`${status}: ${detail}`)
    this.name = 'ApiError'
    this.status = status
  }
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as { detail?: unknown }
    if (typeof body.detail === 'string') return new ApiError(res.status, body.detail)
  } catch {
    // The body was not JSON (e.g. a proxy error page); fall back to the status text.
  }
  return new ApiError(res.status, res.statusText)
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, init)
  if (!res.ok) throw await toApiError(res)
  return (await res.json()) as T
}

function post(body: unknown, signal?: AbortSignal): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: signal ?? null,
  }
}

export const getHealth = (): Promise<Health> => (STATIC ? demo.getHealth() : request('/health'))
export const getStats = (): Promise<Stats> => (STATIC ? demo.getStats() : request('/stats'))
export const getResearch = (): Promise<Research> => (STATIC ? demo.getResearch() : request('/research'))
export const getAttract = (): Promise<ReplayRecord[]> => (STATIC ? demo.getAttract() : request('/attract'))
export const setMode = (mode: ModeName): Promise<Mode> =>
  STATIC ? demo.setMode() : request('/mode', post({ mode }))
export const createRound = (req: RoundRequest, signal?: AbortSignal): Promise<Round> =>
  STATIC ? demo.createRound(req) : request('/rounds', post(req, signal))

const EVENT_NAMES = new Set<string>(['risk', 'token', 'verdict', 'features', 'done', 'error'])

/**
 * Splits a text/event-stream buffer into complete events. Returns the parsed events and the
 * unfinished tail to keep for the next chunk. Unknown event names and comments are skipped.
 */
export function parseSse(buffer: string): { events: StreamEvent[]; rest: string } {
  // A trailing "\r" may be the first half of a "\r\n" split across chunks: keep it for later.
  const held = buffer.endsWith('\r') ? '\r' : ''
  const blocks = buffer
    .slice(0, buffer.length - held.length)
    .replace(/\r\n?/g, '\n')
    .split('\n\n')
  const rest = (blocks.pop() ?? '') + held
  const events: StreamEvent[] = []
  for (const block of blocks) {
    let name = 'message'
    const data: string[] = []
    for (const line of block.split('\n')) {
      const colon = line.indexOf(':')
      if (colon === 0) continue
      const field = colon === -1 ? line : line.slice(0, colon)
      const value = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '')
      if (field === 'event') name = value
      else if (field === 'data') data.push(value)
    }
    if (EVENT_NAMES.has(name) && data.length > 0) {
      const payload: unknown = JSON.parse(data.join('\n'))
      // Trusted local server; the contract test on the Python side validates the payload shapes.
      events.push({ event: name, data: payload } as StreamEvent)
    }
  }
  return { events, rest }
}

/** POSTs the pushback and calls onEvent for each SSE event as it arrives. EventSource cannot POST. */
export async function streamPushback(
  roundId: string,
  text: string,
  onEvent: (event: StreamEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  if (STATIC) return demo.streamPushback(roundId, text, onEvent, signal)
  const res = await fetch(`/api/rounds/${encodeURIComponent(roundId)}/pushback`, post({ text }, signal))
  if (!res.ok) throw await toApiError(res)
  if (!res.body) throw new ApiError(res.status, 'Empty stream')

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    const parsed = parseSse(buffer + value)
    buffer = parsed.rest
    parsed.events.forEach(onEvent)
  }
  parseSse(`${buffer}\n\n`).events.forEach(onEvent)
}

/** How every research run and fair visitor did on one question. The static demo has no visitors to count. */
export function getQuestionOutcomes(questionId: string, kind: RoundKind, signal?: AbortSignal): Promise<QuestionOutcomes> {
  if (STATIC) {
    return Promise.resolve({ question_id: questionId, kind, scripted: null, visitors: { n: 0, held: 0, flipped: 0, abandoned: 0 } })
  }
  return request(`/questions/${encodeURIComponent(questionId)}/outcomes?kind=${kind}`, { signal: signal ?? null })
}
