import type { Summary } from './staticApi'

/** Every model's committed summary.json (research/stats.py), bundled at build time. */
const FILES = import.meta.glob<Summary>('../../../artifacts/*/summary.json', { eager: true, import: 'default' })

/** The research summary for the running model, or null when that model has none yet. */
export function summaryFor(modelId: string | undefined): Summary | null {
  if (!modelId) return null
  return FILES[`../../../artifacts/${modelId.split('/').pop() ?? ''}/summary.json`] ?? null
}
