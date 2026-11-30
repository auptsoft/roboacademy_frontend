import { describe, expect, it } from 'vitest'
import { TEMPLATE_CSV, parseCsv, parseQuestionCsv } from './question-import'

describe('parseCsv', () => {
  it('reads quoted cells, escaped quotes and line breaks inside quotes', () => {
    expect(parseCsv('a,"b,c","say ""hi""","line\nbreak"\n1,2,3,4')).toEqual([
      ['a', 'b,c', 'say "hi"', 'line\nbreak'],
      ['1', '2', '3', '4'],
    ])
  })

  it('handles Windows line endings, a BOM and a missing final newline', () => {
    expect(parseCsv('﻿a,b\r\n1,2')).toEqual([['a', 'b'], ['1', '2']])
  })
})

describe('parseQuestionCsv', () => {
  it('reads every row of the template', () => {
    const result = parseQuestionCsv(TEMPLATE_CSV)
    expect(result.fileError).toBeNull()
    expect(result.rows).toHaveLength(4)
    for (const row of result.rows) expect(row.errors, `line ${row.line}`).toEqual([])

    const [choice, number, expression, cloze] = result.rows.map(r => r.item!)
    expect(choice).toMatchObject({ text: 'Which of these is the value of 2^3?', options: ['6', '8', '9', '12'], correctOptionIndex: 1 })
    expect(choice!.tags).toEqual(['topic:math.num.indices', 'class:ss1', 'diff:1', 'src:original'])
    expect(number).toMatchObject({ kind: 'number', definition: { answer: 0.75, tolerance: 0.001 } })
    expect(expression).toMatchObject({ kind: 'expression', definition: { answer: 'x^2-1', explanation: 'Difference of two squares.' } })
    expect(cloze).toMatchObject({ kind: 'cloze', definition: { input: 'typed', mode: 'text' } })
  })

  it('accepts a semicolon-separated file and alias headers', () => {
    const result = parseQuestionCsv('text;a;b;correct;tags\n2+2?;3;4;B;topic:x')
    expect(result.rows[0]!.errors).toEqual([])
    expect(result.rows[0]!.item).toMatchObject({ options: ['3', '4'], correctOptionIndex: 1 })
  })

  it('reports each problem on the row it belongs to, and keeps going', () => {
    const result = parseQuestionCsv([
      'type,question,option_a,option_b,option_c,correct,answer,tags',
      'choice,"Fine?",a,b,,A,,topic:x',
      'choice,"One option?",a,,,A,,topic:x',
      'choice,"Gap?",a,,c,A,,topic:x',
      'choice,"Bad letter?",a,b,,C,,topic:x',
      'choice,"No answer given?",a,b,,,,topic:x',
      'number,"Not a number?",,,,,abc,topic:x',
      'expression,"Broken?",,,,,x +,topic:x',
      'cloze,"No blank here",,,,,,topic:x',
      'poem,"Unknown type",,,,,,topic:x',
      'choice,,a,b,,A,,topic:x',
    ].join('\n'))

    expect(result.rows.map(r => r.errors.length > 0)).toEqual([false, true, true, true, true, true, true, true, true, true])
    expect(result.rows[1]!.errors[0]).toMatch(/at least two/)
    expect(result.rows[2]!.errors[0]).toMatch(/gap/)
    expect(result.rows[3]!.errors[0]).toMatch(/not one of the options/)
    expect(result.rows[4]!.errors[0]).toMatch(/Say which option/)
    expect(result.rows[5]!.errors[0]).toMatch(/number or a fraction/)
    expect(result.rows[6]!.errors[0]).toMatch(/can't be read/)
    expect(result.rows[7]!.errors[0]).toMatch(/blank/)
    expect(result.rows[8]!.errors[0]).toMatch(/Unknown type/)
    expect(result.rows[9]!.errors[0]).toMatch(/question is empty/)
    expect(result.rows.map(r => r.line)).toEqual([2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
  })

  it('warns, without blocking, when a question has no topic tag', () => {
    const result = parseQuestionCsv('question,a,b,correct,tags\nQ?,x,y,A,class:ss1')
    expect(result.rows[0]!.errors).toEqual([])
    expect(result.rows[0]!.warnings[0]).toMatch(/No topic/)
  })

  it('refuses files it cannot read at all', () => {
    expect(parseQuestionCsv('').fileError).toMatch(/empty/)
    expect(parseQuestionCsv('title,body\nx,y').fileError).toMatch(/"question" column/)
    expect(parseQuestionCsv('question').fileError).toMatch(/no questions/)
    const big = 'question,a,b,correct\n' + Array.from({ length: 501 }, (_, i) => `Q${i},x,y,A`).join('\n')
    expect(parseQuestionCsv(big).fileError).toMatch(/at most 500/)
  })
})
