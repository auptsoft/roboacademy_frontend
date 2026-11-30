import { describe, expect, it } from 'vitest'
import { checkExpectedExpression, evaluateNumber, expressionsEquivalent } from './math-answer'

// These cases are repeated, value for value, in the server's MathAnswerTests.cs. Change both.
const NUMBERS: [string, number | null][] = [
  ['20', 20], ['0,5', 0.5], ['0.5', 0.5], ['-3.25', -3.25], ['3.75e8', 3.75e8],
  ['3/4', 0.75], ['-3/4', -0.75], ['1 1/2', 1.5], ['2 3/4', 2.75],
  ['2√3', 2 * Math.sqrt(3)], ['2sqrt3', 2 * Math.sqrt(3)], ['sqrt(12)', Math.sqrt(12)],
  ['3.75 x 10^8', 3.75e8], ['3.75×10^8', 3.75e8], ['6 x 10^-3', 0.006],
  ['2^3', 8], ['2^-1', 0.5], ['-2^2', -4], ['(1+2)(3+4)', 21], ['2(3+4)', 14],
  ['sin30', 0.5], ['cos(60)', 0.5], ['tan 45', 1], ['log100', 2], ['ln(e)', 1], ['pi', Math.PI], ['2π', 2 * Math.PI],
  ['1 000', 1000], ['20 000', 20000], ['1,500', 1500], ['1,234,567.5', 1234567.5], ['0,5', 0.5], ['3,25', 3.25],
  ['10 ÷ 4', 2.5], ['−7', -7], ['8²', 64],
  ['x', null], ['2x', null], ['(3,4)', null], ['', null], ['abc!', null], ['3/0', null], ['(1+2', null], ['1+', null],
]

describe('evaluateNumber', () => {
  for (const [input, expected] of NUMBERS) {
    it(`reads "${input}"`, () => {
      const value = evaluateNumber(input)
      if (expected === null) expect(value).toBeNull()
      else expect(value).toBeCloseTo(expected, 9)
    })
  }
})

const SAME: [string, string, boolean][] = [
  ['x^2-1', '(x+1)(x-1)', true],
  ['2x+3', '3+2x', true],
  ['2x+3', 'x+x+3', true],
  ['x/2', '0.5x', true],
  ['(x+1)^2', 'x^2+2x+1', true],
  ['x^2-1', 'x^2+1', false],
  ['2x+3', '2x+4', false],
  ['x^2', '2x', false],
  ['2xy', 'y*x*2', true],
  ['a+b', 'b+a', true],
  ['a+b', 'a+c', false],
  ['sqrt(x)', 'x^0.5', true],
  ['2sqrt3', 'sqrt12', true],
  ['1/2', '0.5', true],
  ['3/4', '0.76', false],
  ['(3,-2)', '(3, -2)', true],
  ['(3,-2)', '(-2,3)', false],
  ['(3,-2)', '3', false],
  ['(x,2x)', '(x,x+x)', true],
  ['x', 'X', true],
  ['x+1', '', false],
  ['x+1', 'x+', false],
  ['x+1', '1+y', false],
  ['sin(x)', 'sin x', true],
]

describe('expressionsEquivalent', () => {
  for (const [expected, given, same] of SAME) {
    it(`"${given}" ${same ? 'matches' : 'does not match'} "${expected}"`, () => {
      expect(expressionsEquivalent(expected, given)).toBe(same)
    })
  }

  it('does not run away on hostile input', () => {
    expect(expressionsEquivalent('x', '('.repeat(500) + 'x' + ')'.repeat(500))).toBe(false)
    expect(expressionsEquivalent('x', 'x^'.repeat(100) + '2')).toBe(false)
    expect(expressionsEquivalent('x', 'x'.repeat(300))).toBe(false)
  })
})

describe('checkExpectedExpression', () => {
  it('accepts usable answers', () => {
    expect(checkExpectedExpression('x^2-1')).toBeNull()
    expect(checkExpectedExpression('(3,-2)')).toBeNull()
    expect(checkExpectedExpression('2sqrt3')).toBeNull()
  })

  it('explains what to fix', () => {
    expect(checkExpectedExpression('x+')).toMatch(/can't be read/)
    expect(checkExpectedExpression('a+b+c+d+f')).toMatch(/at most 4/)
    expect(checkExpectedExpression('1/0')).toMatch(/work out/)
    expect(checkExpectedExpression('sqrt(-1-x^2)')).toMatch(/isn't defined/)
  })
})
