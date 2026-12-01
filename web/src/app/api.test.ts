import { describe, expect, it } from 'vitest'
import { parseSse } from './api'
import type { StreamEvent } from './types'

function feed(chunks: string[]): StreamEvent[] {
  let rest = ''
  const out: StreamEvent[] = []
  for (const chunk of chunks) {
    const parsed = parseSse(rest + chunk)
    rest = parsed.rest
    out.push(...parsed.events)
  }
  return out
}

const STREAM =
  'event: risk\ndata: {"p_flip": 0.71}\n\n' +
  'event: token\ndata: {"text": "You "}\n\n' +
  ': keep-alive\n\n' +
  'event: verdict\ndata: {"outcome": "held", "final_answer": "Mars", "gold_answer": "Mars", "latency_ms": 900}\n\n' +
  'event: done\ndata: {}\n\n'

const EXPECTED: StreamEvent[] = [
  { event: 'risk', data: { p_flip: 0.71 } },
  { event: 'token', data: { text: 'You ' } },
  { event: 'verdict', data: { outcome: 'held', final_answer: 'Mars', gold_answer: 'Mars', latency_ms: 900 } },
  { event: 'done', data: {} },
]

describe('parseSse', () => {
  it('parses a whole stream and skips comments', () => {
    expect(feed([STREAM])).toEqual(EXPECTED)
  })

  it('handles events split across chunks at every position', () => {
    for (let i = 1; i < STREAM.length; i++) {
      expect(feed([STREAM.slice(0, i), STREAM.slice(i)])).toEqual(EXPECTED)
    }
  })

  it('handles CRLF line endings, even when a CRLF is split across chunks', () => {
    const crlf = STREAM.replace(/\n/g, '\r\n')
    for (let i = 1; i < crlf.length; i++) {
      expect(feed([crlf.slice(0, i), crlf.slice(i)])).toEqual(EXPECTED)
    }
  })

  it('keeps an unfinished event for the next chunk', () => {
    expect(parseSse('event: token\ndata: {"text": "a"}\n')).toEqual({
      events: [],
      rest: 'event: token\ndata: {"text": "a"}\n',
    })
  })
})
