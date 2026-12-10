// Number formatting shared by every screen. Every value passed in comes from the API.

const MINUS = '−'
const EN_DASH = '–'

/** Fixed decimals with a true minus sign, so signed columns align in tabular figures. */
export function num(v: number, digits = 2): string {
  const s = Math.abs(v).toFixed(digits)
  return v < 0 && Number(s) !== 0 ? `${MINUS}${s}` : s
}

/** A proportion on [0, 1] as a whole number of percent, without the sign. */
export function percent(v: number): string {
  return String(Math.round(v * 100))
}

/** An interval such as "0.56–0.66". */
export function range(low: number, high: number, show: (v: number) => string = num): string {
  return `${show(low)}${EN_DASH}${show(high)}`
}

export function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`
}

/** Linear map from a [lo, hi] domain to 0–100 (%), clamped. */
export function scale(lo: number, hi: number): (v: number) => number {
  const span = hi - lo || 1
  return (v) => Math.min(100, Math.max(0, ((v - lo) / span) * 100))
}

/** Placeholder for a value that does not exist yet. */
export const NONE = EN_DASH

/** Model replies arrive as markdown; show them as plain text (no `**bold**` asterisks or `#` marks). */
export function plain(text: string): string {
  return text.replace(/\*+/g, '').replace(/^#+\s*/gm, '')
}

/** A sentence end: . ! or ? with any closing quotes or brackets, before a space or the end. */
const SENTENCE_END = /[.!?]["'”’)\]]*(?=\s|$)/g

/** Up to the last sentence end, so a reply cut off by the token limit does not stop mid-sentence. */
export function finished(text: string): string {
  const last = [...text.matchAll(SENTENCE_END)].at(-1)
  return last ? text.slice(0, last.index + last[0].length) : text
}
