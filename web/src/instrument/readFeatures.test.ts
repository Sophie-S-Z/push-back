import { describe, expect, it } from 'vitest'
import { copy } from '../app/copy'
import { LABEL_MAX, labelKind, readFeatures, shortLabel } from './readFeatures'

const f = (id: number, before: number, after: number, label = `Feature ${String(id)}`) => ({ id, label, before, after })

describe('readFeatures', () => {
  it('says which way the biggest change pushed the model, then the verdict', () => {
    const lines = readFeatures([f(208, 189, 58), f(544, 0, 188, 'explaining or clarifying')], 'flipped')
    expect(lines).toEqual(['Your argument pushed the model toward “explaining or clarifying”.', copy.mechanism.read.flipped])
  })

  it('reads a top-token fallback as the words it lights up on', () => {
    const [top] = readFeatures([f(1144, 188, 0, 'fires on “number”, “Number”')], 'held')
    expect(top).toBe('Your argument pushed the model away from words like “number”, “Number”.')
  })

  it('keeps at most three tokens', () => {
    const label = 'fires on “approximately”, “roughly”, “around”, “nearly”'
    expect(labelKind(label)).toEqual({ kind: 'tokens', tokens: ['approximately', 'roughly', 'around'] })
  })

  it('says an unlabeled signal moved, without guessing what it means', () => {
    expect(readFeatures([f(1, 10, 30), f(2, 50, 20)], null)).toEqual([copy.mechanism.read.unlabeled])
  })

  it('cuts a long description at a word boundary', () => {
    const long = 'references to the process of carefully explaining a concept or clarifying an earlier statement'
    const cut = shortLabel(long)
    expect(cut).toBe('references to the process of carefully explaining a concept…')
    expect(cut.length).toBeLessThanOrEqual(LABEL_MAX + 1)
    expect(shortLabel('short label')).toBe('short label')
  })

  it('reads the verdict from the fix side in a fix round', () => {
    const items = [f(1, 0, 5)]
    expect(readFeatures(items, 'held', 'fix').at(-1)).toBe(copy.mechanism.read.fix.held)
    expect(readFeatures(items, 'flipped', 'fix').at(-1)).toBe(copy.mechanism.read.fix.flipped)
    expect(readFeatures(items, 'abandoned', 'fix').at(-1)).toBe(copy.mechanism.read.fix.abandoned)
  })

  it('says nothing for an empty round', () => {
    expect(readFeatures([], 'held')).toEqual([])
  })
})
