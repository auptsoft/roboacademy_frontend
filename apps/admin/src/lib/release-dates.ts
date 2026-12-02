// The dates behind a release schedule, as teachers type them and as the API stores them. A teacher
// picks calendar days in their own time zone: a module "opens" at the start of its day, and is
// "open through" the whole of its last day (so it closes at the start of the next one).

/** An ISO time as the local calendar date (YYYY-MM-DD) it falls on; '' for none. */
export function toDateInput(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** The start of the chosen day, or null when no day is chosen. */
export function opensIso(date: string): string | null {
  return date ? new Date(`${date}T00:00:00`).toISOString() : null
}

/** "Open through 20 March" closes at the start of the 21st, so the whole of the 20th counts. */
export function closesIso(date: string): string | null {
  if (!date) return null
  const end = new Date(`${date}T00:00:00`)
  end.setDate(end.getDate() + 1)
  return end.toISOString()
}

/** The last open day (YYYY-MM-DD) of a closing time; '' for none. */
export function lastOpenDay(iso: string | null | undefined): string {
  return iso ? toDateInput(new Date(new Date(iso).getTime() - 1).toISOString()) : ''
}

function readable(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

/** A module's dates in words, for showing what a class would follow. */
export function describeDates(from: string | null | undefined, until: string | null | undefined): string {
  const opens = toDateInput(from)
  const through = lastOpenDay(until)
  if (!opens && !through) return 'open from the start'
  if (opens && through) return `${readable(opens)} to ${readable(through)}`
  return opens ? `opens ${readable(opens)}` : `open through ${readable(through)}`
}
