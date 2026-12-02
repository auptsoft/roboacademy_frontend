import { Marked } from 'marked'
import DOMPurify from 'dompurify'
import { mathExtensions } from './math'

// Author-written HTML or Markdown, with `$…$` / `$$…$$` maths (see ./math). marked passes raw
// HTML through untouched, and DOMPurify sanitizes the combined output before it's rendered via
// v-html. This is the one renderer for lessons, quizzes, help articles and course text in both
// apps; the apps' own `lib/rich-text.ts` re-export it.
const markdown = new Marked({ extensions: mathExtensions })

export function renderRichText(source: string | null | undefined): string {
  if (!source) return ''
  return DOMPurify.sanitize(markdown.parse(source, { async: false }))
}
