import { describe, expect, it } from 'vitest'
import { isAllowedEmbed, toEmbedUrl } from './types'

describe('embed hosts', () => {
  it('allows the maths and physics tools, https only', () => {
    expect(isAllowedEmbed('https://phet.colorado.edu/sims/html/projectile-motion/latest/projectile-motion_en.html')).toBe(true)
    expect(isAllowedEmbed('https://www.geogebra.org/material/iframe/id/abc123')).toBe(true)
    expect(isAllowedEmbed('https://www.desmos.com/calculator/abc?embed')).toBe(true)
    expect(isAllowedEmbed('http://phet.colorado.edu/x')).toBe(false)
    expect(isAllowedEmbed('https://phet.colorado.edu.evil.com/x')).toBe(false)
    expect(isAllowedEmbed('https://evil.com/?u=desmos.com')).toBe(false)
  })

  it('turns the links people copy into embeddable ones', () => {
    expect(toEmbedUrl('https://phet.colorado.edu/en/simulations/projectile-motion'))
      .toBe('https://phet.colorado.edu/sims/html/projectile-motion/latest/projectile-motion_en.html')
    expect(toEmbedUrl('https://www.geogebra.org/m/abc123')).toBe('https://www.geogebra.org/material/iframe/id/abc123')
    expect(toEmbedUrl('https://www.desmos.com/calculator/xyz')).toBe('https://www.desmos.com/calculator/xyz?embed')
    expect(toEmbedUrl('https://www.desmos.com/calculator/xyz?embed')).toBe('https://www.desmos.com/calculator/xyz?embed')
    expect(toEmbedUrl('https://youtu.be/abc')).toBe('https://www.youtube-nocookie.com/embed/abc')
  })
})
