// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { renderRichText } from './rich-text'

describe('renderRichText maths', () => {
  it('renders inline and display maths, MathML included', () => {
    const html = renderRichText('Solve $x^2 + 1 = 0$ then\n\n$$\\frac{a}{b}$$')
    expect(html).toContain('class="katex"')
    expect(html).toContain('katex-display')
    expect(html).toContain('<math')
  })

  it('renders a multi-line display block', () => {
    const html = renderRichText('$$\n\\sqrt{2}\n$$\n\nafter')
    expect(html).toContain('katex-display')
    expect(html).toContain('<p>after</p>')
  })

  it('leaves prices and escaped dollars as text', () => {
    expect(renderRichText('It costs $5 and $10.')).toBe('<p>It costs $5 and $10.</p>\n')
    expect(renderRichText('Pay \\$5 or \\$6')).not.toContain('katex')
  })

  it('does not let markdown emphasis eat underscores and stars in a formula', () => {
    const html = renderRichText('$a_1 * b_2$')
    expect(html).toContain('katex')
    expect(html).not.toContain('<em>')
  })

  it('cannot smuggle script or links out of a formula', () => {
    const html = renderRichText('$\\href{javascript:alert(1)}{x}$ $\\url{http://x.y}$ <img src=x onerror=alert(1)>')
    // The rejected command is shown as inert text, never as a link.
    expect(html).not.toMatch(/href\s*=/)
    expect(html).not.toContain('onerror')
    expect(html).not.toContain('<a ')
  })

  it('still renders plain markdown and raw html as before', () => {
    expect(renderRichText('**bold** <u>u</u>')).toContain('<strong>bold</strong>')
    expect(renderRichText(null)).toBe('')
  })
})
