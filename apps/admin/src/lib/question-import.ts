// Reads a spreadsheet of questions (saved as CSV) into question bank items, checking each row as
// it goes. Used by the question bank's "Import from a file" dialog. The server checks every row
// again with the same rules as adding a question by hand.
//
// Columns (a header row is required; names are not case sensitive, order is free):
//   type         choice (default), number, expression or cloze
//   question     the question text. For cloze: the text with blanks written as [[answer|alternative]]
//   option_a ... option_f    multiple choice options, filled in order from option_a
//   correct      multiple choice: the letter of the right option (A to F)
//   answer       number: a number or fraction (0.75 or 3/4). expression: e.g. x^2-1 or (3,-2)
//   tolerance, unit          number only
//   explanation  optional working shown once answered (not for multiple choice)
//   mode         cloze only: text (default) or code
//   tags         separated by ; or | e.g. topic:math.alg.quadratic-equations; class:ss2; diff:2

import { checkExpectedExpression, evaluateNumber } from '@roboacademy/ui'

export const MAX_IMPORT_ROWS = 500

/** What the bank accepts: multiple choice (text, options, correctOptionIndex) or another kind with its definition. */
export interface BankItemInput {
  text?: string
  options?: string[]
  correctOptionIndex?: number
  tags: string[]
  kind?: 'number' | 'expression' | 'cloze'
  definition?: Record<string, unknown>
}

export interface ImportRow {
  /** Line in the file (the header is line 1). */
  line: number
  item: BankItemInput | null
  /** Problems that stop the import. */
  errors: string[]
  /** Not blocking, but worth knowing. */
  warnings: string[]
  /** For the preview. */
  summary: string
}

export interface ImportResult {
  rows: ImportRow[]
  /** The file can't be read at all (no header, no question column, too many rows). */
  fileError: string | null
}

export const TEMPLATE_CSV = [
  'type,question,option_a,option_b,option_c,option_d,correct,answer,tolerance,unit,explanation,mode,tags',
  'choice,"Which of these is the value of 2^3?",6,8,9,12,B,,,,,,topic:math.num.indices; class:ss1; diff:1; src:original',
  'number,"Write 0.75 as a fraction of 1 (give your answer as a decimal).",,,,,,3/4,0.001,,,,topic:math.num.fractions-decimals-approximation; class:ss1; diff:1; src:original',
  'expression,"Expand (x + 1)(x - 1).",,,,,,x^2-1,,,Difference of two squares.,,topic:math.alg.simple-operations; class:ss1; diff:2; src:original',
  'cloze,"The sum of the angles in a triangle is [[180|180°]] degrees.",,,,,,,,,,text,topic:math.geo.triangles-polygons; class:ss1; diff:1; src:original',
].join('\n')

/** Splits CSV text (RFC 4180: quoted cells, "" for a quote, line breaks inside quotes) into rows of cells. */
export function parseCsv(text: string, delimiter = ','): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  const input = text.replace(/^﻿/, '')
  for (let i = 0; i < input.length; i++) {
    const c = input[i]!
    if (quoted) {
      if (c === '"') {
        if (input[i + 1] === '"') { cell += '"'; i++ } else quoted = false
      } else cell += c
    } else if (c === '"' && cell === '') quoted = true
    else if (c === delimiter) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') i++
      row.push(cell); cell = ''
      rows.push(row); row = []
    } else cell += c
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row) }
  return rows
}

/** Excel in some countries saves with ; or tabs. Picks whichever splits the header into most columns. */
function detectDelimiter(text: string): string {
  const header = text.replace(/^﻿/, '').split(/\r?\n/, 1)[0] ?? ''
  const count = (d: string) => parseCsv(header, d)[0]?.length ?? 0
  return [',', ';', '\t'].reduce((best, d) => (count(d) > count(best) ? d : best), ',')
}

const ALIASES: Record<string, string> = {
  text: 'question', prompt: 'question', question_text: 'question',
  kind: 'type', question_type: 'type',
  correct_option: 'correct', right: 'correct', correct_answer: 'correct',
  a: 'option_a', b: 'option_b', c: 'option_c', d: 'option_d', e: 'option_e', f: 'option_f',
  tag: 'tags', margin: 'tolerance', working: 'explanation',
}

function normaliseHeader(name: string): string {
  const key = name.trim().toLowerCase().replace(/[\s-]+/g, '_')
  return ALIASES[key] ?? key
}

const TYPES: Record<string, 'choice' | 'number' | 'expression' | 'cloze'> = {
  choice: 'choice', multiple_choice: 'choice', mcq: 'choice', '': 'choice',
  number: 'number', numeric: 'number', calculation: 'number',
  expression: 'expression', algebra: 'expression',
  cloze: 'cloze', fill_in_the_blanks: 'cloze', blanks: 'cloze',
}

const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f']

export function parseQuestionCsv(text: string): ImportResult {
  const table = parseCsv(text, detectDelimiter(text))
  if (table.length === 0 || table[0]!.every(c => c.trim() === '')) {
    return { rows: [], fileError: 'The file is empty. Start from the template: it shows the columns.' }
  }

  const header = table[0]!.map(normaliseHeader)
  const column = (name: string) => header.indexOf(name)
  if (column('question') < 0) {
    return { rows: [], fileError: 'The first row needs a "question" column. Start from the template: it shows the columns.' }
  }

  const body = table.slice(1).map((cells, i) => ({ cells, line: i + 2 })).filter(r => r.cells.some(c => c.trim() !== ''))
  if (body.length === 0) return { rows: [], fileError: 'There are no questions under the header row.' }
  if (body.length > MAX_IMPORT_ROWS) {
    return { rows: [], fileError: `The file has ${body.length} questions. Import at most ${MAX_IMPORT_ROWS} at a time: split the file.` }
  }

  const rows = body.map(({ cells, line }) => {
    const get = (name: string) => (column(name) >= 0 ? (cells[column(name)] ?? '').trim() : '')
    const row: ImportRow = { line, item: null, errors: [], warnings: [], summary: get('question').slice(0, 90) }
    const typeText = get('type').toLowerCase().replace(/[\s-]+/g, '_')
    const type = TYPES[typeText]
    const question = get('question')
    const tags = get('tags').split(/[;|]/).map(t => t.trim()).filter(Boolean)
    const explanation = get('explanation')

    if (!type) row.errors.push(`Unknown type "${get('type')}". Use choice, number, expression or cloze.`)
    if (!question) row.errors.push('The question is empty.')
    if (tags.some(t => t.length > 100)) row.errors.push('A tag is longer than 100 characters.')
    if (!tags.some(t => t.toLowerCase().startsWith('topic:'))) row.warnings.push('No topic: tag, so this question will not match a syllabus topic.')
    if (!type || !question) return row

    if (type === 'choice') {
      const options = LETTERS.map(l => get(`option_${l}`))
      const filled = options.filter(Boolean)
      const lastFilled = options.map(Boolean).lastIndexOf(true)
      if (filled.length < 2) row.errors.push('A multiple choice question needs at least two options (option_a, option_b, …).')
      else if (options.slice(0, lastFilled + 1).some(o => !o)) row.errors.push('Fill the options in order: there is a gap between them.')
      const correct = get('correct').toLowerCase()
      const index = LETTERS.indexOf(correct)
      if (!correct) row.errors.push('Say which option is right in the "correct" column (A to F).')
      else if (index < 0 || !options[index]) row.errors.push(`"${get('correct')}" is not one of the options. Use the letter of an option you filled in.`)
      if (row.errors.length === 0) row.item = { text: question, options: options.slice(0, lastFilled + 1), correctOptionIndex: index, tags }
    } else if (type === 'number') {
      const answer = evaluateNumber(get('answer'))
      if (answer === null) row.errors.push('The answer must be a number or a fraction, like 0.75 or 3/4.')
      const toleranceText = get('tolerance')
      const tolerance = toleranceText ? evaluateNumber(toleranceText) : 0
      if (tolerance === null || tolerance < 0) row.errors.push('The tolerance must be a number, zero or more.')
      if (row.errors.length === 0) {
        row.item = {
          kind: 'number', tags,
          definition: {
            type: 'number', prompt: question, answer,
            ...(tolerance ? { tolerance } : {}), ...(get('unit') ? { unit: get('unit') } : {}), ...(explanation ? { explanation } : {}),
          },
        }
      }
    } else if (type === 'expression') {
      const problem = get('answer') ? checkExpectedExpression(get('answer')) : 'Add the correct answer, like x^2-1 or (3,-2).'
      if (problem) row.errors.push(problem)
      else row.item = { kind: 'expression', tags, definition: { type: 'expression', prompt: question, answer: get('answer'), ...(explanation ? { explanation } : {}) } }
    } else {
      if (!/\[\[[^\[\]]+\]\]/.test(question)) row.errors.push('A cloze question needs a blank written as [[answer]] in the question text.')
      const mode = get('mode').toLowerCase()
      if (mode && mode !== 'text' && mode !== 'code') row.errors.push('The mode must be text or code.')
      if (row.errors.length === 0) {
        row.item = { kind: 'cloze', tags, definition: { type: 'cloze', text: question, input: 'typed', mode: mode || 'text', ...(explanation ? { explanation } : {}) } }
      }
    }

    return row
  })

  return { rows, fileError: null }
}
