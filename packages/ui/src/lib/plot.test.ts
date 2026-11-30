import { describe, expect, it } from 'vitest'
import { checkPlot, snapToGrid } from './plot'

const line = [{ x: 0, y: 0 }, { x: 1, y: 2 }, { x: 2, y: 4 }]

describe('checkPlot', () => {
  it('accepts the right points in any order', () => {
    expect(checkPlot(line, [{ x: 2, y: 4 }, { x: 0, y: 0 }, { x: 1, y: 2 }], 0.5).correct).toBe(true)
  })

  it('says how many were found and how many were extra', () => {
    const result = checkPlot(line, [{ x: 0, y: 0 }, { x: 1, y: 2 }, { x: 5, y: 5 }], 0.5)
    expect(result).toEqual({ correct: false, matched: 2, extra: 1 })
  })

  it('does not let one placed point stand for two expected points', () => {
    const result = checkPlot([{ x: 1, y: 1 }, { x: 1.2, y: 1 }], [{ x: 1, y: 1 }], 0.5)
    expect(result.matched).toBe(1)
    expect(result.correct).toBe(false)
  })

  it('allows the margin but not more', () => {
    expect(checkPlot([{ x: 1, y: 1 }], [{ x: 1.4, y: 1 }], 0.5).correct).toBe(true)
    expect(checkPlot([{ x: 1, y: 1 }], [{ x: 1.6, y: 1 }], 0.5).correct).toBe(false)
  })

  it('fails when nothing is placed', () => {
    expect(checkPlot(line, [], 0.5)).toEqual({ correct: false, matched: 0, extra: 0 })
  })
})

describe('snapToGrid', () => {
  it('snaps to the nearest grid line', () => {
    expect(snapToGrid(1.4, 1)).toBe(1)
    expect(snapToGrid(1.6, 1)).toBe(2)
    expect(snapToGrid(0.26, 0.5)).toBe(0.5)
    expect(snapToGrid(0.3, 0.1)).toBe(0.3)
    expect(snapToGrid(-2.4, 5)).toBe(0)
  })
})
