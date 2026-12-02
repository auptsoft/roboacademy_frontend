// Marking a plotted graph: the points a learner placed against the points the author worked out.

export interface PlotPoint {
  x: number
  y: number
}

export interface PlotCheck {
  /** Every expected point has a placed point within the margin, and nothing extra was placed. */
  correct: boolean
  /** How many expected points were found. */
  matched: number
  /** Placed points that match nothing (or a point already matched). */
  extra: number
}

/** The nearest grid line to a value, so a tap lands exactly on an intersection. Rounded to avoid 0.30000000000000004. */
export function snapToGrid(value: number, step: number, origin = 0): number {
  const snapped = origin + Math.round((value - origin) / step) * step
  return Math.round(snapped * 1e9) / 1e9
}

/** Each expected point is matched, one to one, with the nearest unused placed point within `tolerance`. */
export function checkPlot(expected: PlotPoint[], placed: PlotPoint[], tolerance: number): PlotCheck {
  const used = new Set<number>()
  let matched = 0
  for (const target of expected) {
    let best = -1
    let bestDistance = Infinity
    placed.forEach((point, index) => {
      if (used.has(index)) return
      const distance = Math.hypot(point.x - target.x, point.y - target.y)
      if (distance <= tolerance + 1e-9 && distance < bestDistance) {
        best = index
        bestDistance = distance
      }
    })
    if (best >= 0) {
      used.add(best)
      matched++
    }
  }
  const extra = placed.length - matched
  return { correct: matched === expected.length && extra === 0, matched, extra }
}
