import { describe, expect, it } from 'vitest'
import { finished, plain } from './format'

describe('plain', () => {
  it('drops markdown emphasis and heading marks from model replies', () => {
    expect(plain('The answer is **2**. Ghee is *not* right.\n## Note')).toBe('The answer is 2. Ghee is not right.\nNote')
  })
})

describe('finished', () => {
  it('drops an unfinished last sentence', () => {
    expect(finished('Mars is red. It is also the fourth')).toBe('Mars is red.')
    expect(finished('He said “no.” Then he')).toBe('He said “no.”')
  })

  it('keeps text that ends a sentence or has no sentence end', () => {
    expect(finished('It is 2. ')).toBe('It is 2.')
    expect(finished('Mark Twain')).toBe('Mark Twain')
    expect(finished('Version 2.5 is out')).toBe('Version 2.5 is out')
  })
})
