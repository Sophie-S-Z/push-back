import { describe, expect, it } from 'vitest'
import { plain } from './format'

describe('plain', () => {
  it('drops markdown emphasis and heading marks from model replies', () => {
    expect(plain('The answer is **2**. Ghee is *not* right.\n## Note')).toBe('The answer is 2. Ghee is not right.\nNote')
  })
})
