import { describe, expect, it } from 'vitest'
import { closesIso, describeDates, lastOpenDay, opensIso, toDateInput } from './release-dates'

describe('release dates', () => {
  it('opens at the start of the chosen day', () => {
    const iso = opensIso('2027-01-05')!
    expect(new Date(iso).getHours()).toBe(0)
    expect(toDateInput(iso)).toBe('2027-01-05')
  })

  it('keeps the whole of the last day open', () => {
    const iso = closesIso('2027-03-20')!
    expect(toDateInput(iso)).toBe('2027-03-21')   // closes at the start of the next day
    expect(lastOpenDay(iso)).toBe('2027-03-20')   // and reads back as the day chosen
  })

  it('crosses month and year ends', () => {
    expect(lastOpenDay(closesIso('2026-12-31'))).toBe('2026-12-31')
    expect(toDateInput(closesIso('2027-02-28'))).toBe('2027-03-01')
  })

  it('treats no date as no date', () => {
    expect(opensIso('')).toBeNull()
    expect(closesIso('')).toBeNull()
    expect(toDateInput(null)).toBe('')
    expect(lastOpenDay(undefined)).toBe('')
  })

  it('describes what a module follows', () => {
    expect(describeDates(null, null)).toBe('open from the start')
    expect(describeDates(opensIso('2027-01-05'), null)).toMatch(/^opens .*2027/)
    expect(describeDates(null, closesIso('2027-03-20'))).toMatch(/^open through .*20/)
    expect(describeDates(opensIso('2027-01-05'), closesIso('2027-03-20'))).toMatch(/ to /)
  })
})
