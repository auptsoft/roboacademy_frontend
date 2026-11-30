import type { AuthoredQuestion, QuestionBankItemSummary, QuestionInput } from '@/api/assessment'
import type { GradedQuestion, QuizKind } from './question-kinds'

/** One quiz question as the quiz forms edit it (AssessmentQuestionRow), and its API conversions. */
export interface QuestionRow {
  source: 'bank' | 'inline'
  bankItemId: string
  /** Inline questions: multiple choice uses text/options/correctOptionIndex, other kinds the definition. */
  kind: QuizKind
  text: string
  options: string[]
  correctOptionIndex: number
  definition: GradedQuestion | null
  /** Inline questions: tags as typed, comma-separated. Bank questions carry the bank item's tags. */
  tags: string
}

export function newQuestionRow(): QuestionRow {
  return { source: 'inline', bankItemId: '', kind: 'choice', text: '', options: ['', ''], correctOptionIndex: 0, definition: null, tags: '' }
}

/** A saved question back into an editable row. Bank questions stay linked to their bank item. */
export function authoredToRow(question: AuthoredQuestion): QuestionRow {
  return {
    source: question.bankItemId ? 'bank' : 'inline',
    bankItemId: question.bankItemId ?? '',
    kind: question.kind ?? 'choice',
    text: question.text,
    options: question.options,
    correctOptionIndex: question.correctOptionIndex,
    definition: question.definition ? JSON.parse(JSON.stringify(question.definition)) : null,
    tags: (question.tags ?? []).join(', '),
  }
}

/** "topic:a, class:ss2" -> ["topic:a", "class:ss2"] */
export function parseTags(text: string): string[] {
  return text.split(',').map(t => t.trim()).filter(Boolean)
}

export function rowToQuestionInput(row: QuestionRow): QuestionInput {
  if (row.source === 'bank') return { bankItemId: row.bankItemId }
  const tags = parseTags(row.tags)
  if (row.kind !== 'choice' && row.definition) return { kind: row.kind, definition: row.definition, tags }
  return { text: row.text, options: row.options, correctOptionIndex: row.correctOptionIndex, tags }
}

/** How many of a quiz's questions carry each tag (lower case), counting a bank question by its bank item's tags. */
export function tagCountsOf(rows: QuestionRow[], bank: QuestionBankItemSummary[]): Map<string, number> {
  const counts = new Map<string, number>()
  for (const row of rows) {
    const tags = row.source === 'bank'
      ? (bank.find(item => item.id === row.bankItemId)?.tags ?? [])
      : parseTags(row.tags)
    for (const tag of new Set(tags.map(t => t.toLowerCase()))) counts.set(tag, (counts.get(tag) ?? 0) + 1)
  }
  return counts
}
