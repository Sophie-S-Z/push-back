import { describe, expect, it } from 'vitest'
import { readFeatures } from './readFeatures'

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

  it('quotes the words a labelled feature fires on, at most three', () => {
    const [, top] = readFeatures([f(902, 0, 40, 'sorry, apolog, mistake, wrong')], 'held')
    expect(top).toBe('The biggest change was feature 902, which usually fires on “sorry”, “apolog”, “mistake”: from 0 to 40.')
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
