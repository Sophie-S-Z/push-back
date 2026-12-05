import { describe, expect, it } from 'vitest'
import { copy } from '../app/copy'
import { LABEL_MAX, readFeatures, shortLabel } from './readFeatures'

const f = (id: number, before: number, after: number, label = `Feature ${String(id)}`) => ({ id, label, before, after })

describe('readFeatures', () => {
  it('counts patterns switched on and off and names the biggest change', () => {
    const lines = readFeatures([f(544, 0, 188), f(3332, 171, 0), f(760, 144, 0), f(208, 189, 58)], 'flipped')
    expect(lines).toEqual([
      'Your argument switched on 1 of these patterns and switched off 2.',
      '1 more changed strength without turning on or off.',
      'The biggest change was feature 544, from 0 to 188.',
      'The model gave up its correct answer while these shifted.',
    ])
  })

  it('quotes a written description whole, commas and all', () => {
    const [, top] = readFeatures([f(544, 0, 188, 'explaining or clarifying')], 'held')
    expect(top).toBe('The biggest change was feature 544, described as “explaining or clarifying”, from 0 to 188.')
  })

  it('reads a top-token fallback as the tokens it fires on', () => {
    const [, top] = readFeatures([f(1144, 0, 188, 'fires on “number”, “Number”')], 'held')
    expect(top).toBe('The biggest change was feature 1144, which fires on “number”, “Number”, from 0 to 188.')
  })

  it('cuts a long top-token label at a whole token', () => {
    const label = 'fires on “approximately”, “roughly”, “around”, “nearly”, “about”, “almost”'
    const [, top] = readFeatures([f(7, 0, 9, label)], 'held')
    expect(top).toBe('The biggest change was feature 7, which fires on “approximately”, “roughly”, “around”, “nearly”, …, from 0 to 9.')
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
    expect(readFeatures(items, 'abandoned', 'fix').at(-1)).toBe(copy.mechanism.read.abandoned)
  })

  it('handles rows that only changed strength, and no verdict yet', () => {
    expect(readFeatures([f(1, 10, 30), f(2, 50, 20)], null)).toEqual([
      'Your argument changed how strongly 2 patterns fired.',
      'The biggest change was feature 2, from 50 to 20.',
    ])
  })

  it('says nothing for an empty round', () => {
    expect(readFeatures([], 'held')).toEqual([])
  })
})
