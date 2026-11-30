import katex from 'katex'
import type { TokenizerAndRendererExtension } from 'marked'

// Maths in Markdown, for lessons, quizzes and tutor replies:
//   inline    $x^2 + 1$
//   display   $$\frac{a}{b}$$   (inline, or on its own lines)
//   literal   \$ is a plain dollar sign
//
// An opening "$" must be followed by a non-space and a closing "$" must follow a non-space and
// not be followed by a digit, so prices like "$5 and $10" stay text.
//
// KaTeX runs with `trust: false`, so a formula cannot produce links or raw HTML; its output is
// still sanitised by the caller. Deliberately no regex look-behind: older Android and Safari
// WebViews fail to parse the whole bundle on it.

export function renderMath(tex: string, displayMode: boolean): string {
  return katex.renderToString(tex, {
    displayMode,
    throwOnError: false,
    trust: false,
    strict: 'ignore',
    output: 'htmlAndMathml',
    maxExpand: 1000,
    maxSize: 50,
  })
}

// What KaTeX's output needs to survive a strict allowlist sanitiser (the tutor chat renderers).
// Safe to allow there because those renderers show raw HTML as text, so only KaTeX produces these.
export const MATH_TAGS = [
  'span', 'div', 'math', 'semantics', 'annotation', 'mrow', 'mi', 'mn', 'mo', 'mtext', 'mspace',
  'msup', 'msub', 'msubsup', 'mfrac', 'msqrt', 'mroot', 'mover', 'munder', 'munderover',
  'mtable', 'mtr', 'mtd', 'mpadded', 'mphantom', 'mstyle', 'menclose', 'svg', 'path', 'line',
]
export const MATH_ATTRS = [
  'class', 'style', 'aria-hidden', 'encoding', 'xmlns', 'display', 'mathvariant', 'stretchy',
  'fence', 'separator', 'lspace', 'rspace', 'columnalign', 'columnspacing', 'rowspacing',
  'scriptlevel', 'displaystyle', 'width', 'height', 'viewBox', 'preserveAspectRatio', 'd',
  'x1', 'x2', 'y1', 'y2', 'notation', 'linethickness', 'accent', 'accentunder', 'mathsize',
  'mathcolor', 'mathbackground', 'depth', 'voffset', 'minsize', 'maxsize', 'symmetric',
]

const INLINE =/^\$\$([^\n]+?)\$\$|^\$(?!\s)((?:\\.|[^\\$\n])*?[^\\$\s])\$(?!\d)/
const BLOCK = /^ {0,3}\$\$[ \t]*\n?([\s\S]+?)\n?[ \t]*\$\$[ \t]*(?:\n+|$)/

const inlineMath: TokenizerAndRendererExtension = {
  name: 'inlineMath',
  level: 'inline',
  start: (src) => src.indexOf('$') < 0 ? undefined : src.indexOf('$'),
  tokenizer(src) {
    const match = INLINE.exec(src)
    if (!match) return undefined
    const display = match[1] !== undefined
    return { type: 'inlineMath', raw: match[0], tex: (match[1] ?? match[2]).trim(), display }
  },
  renderer: (token) => renderMath(token.tex as string, token.display as boolean),
}

const blockMath: TokenizerAndRendererExtension = {
  name: 'blockMath',
  level: 'block',
  start: (src) => src.indexOf('$$') < 0 ? undefined : src.indexOf('$$'),
  tokenizer(src) {
    const match = BLOCK.exec(src)
    if (!match) return undefined
    return { type: 'blockMath', raw: match[0], tex: match[1].trim() }
  },
  renderer: (token) => `${renderMath(token.tex as string, true)}\n`,
}

export const mathExtensions: TokenizerAndRendererExtension[] = [blockMath, inlineMath]
