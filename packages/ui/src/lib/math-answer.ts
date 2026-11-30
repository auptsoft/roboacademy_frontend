// Reads what a learner types as a maths answer, and checks it.
//
//   number answers      "3/4"  "2√3"  "3.75 x 10^8"  "1 1/2"  "1,500"  "0,5"  → a value
//   expression answers  "2x+3" is the same as "3+2x" and "x+x+3"; "(3, -2)" is an ordered pair
//
// Expressions are judged by what they equal, not how they are written: both are evaluated at a
// fixed set of sample values and compared. So "(x+1)(x-1)" matches "x^2-1". The answer is not
// required to be simplified.
//
// Mirrored by RoboAcademy.BuildingBlocks.Questions.MathAnswer on the server, which grades quizzes.
// Keep the two in step; both are tested against the same cases.
//
// Conventions: angles in sin, cos, tan and their inverses are in degrees (as in the WAEC syllabus);
// `pi` and `e` are constants; letters are case-insensitive (phones capitalise); `^` is a power;
// juxtaposition multiplies (2x, 2(x+1), (x+1)(x-1), xy); `√` is sqrt.

export type Value = number | number[]

type Node =
  | { t: 'num'; v: number }
  | { t: 'var'; name: string }
  | { t: 'neg'; a: Node }
  | { t: 'bin'; op: '+' | '-' | '*' | '/' | '^'; a: Node; b: Node }
  | { t: 'fn'; name: string; a: Node }
  | { t: 'tuple'; items: Node[] }

type Token = { k: 'num'; v: number } | { k: 'id'; s: string } | { k: 'op'; s: string }

const MAX_INPUT = 200
const MAX_TOKENS = 400
const MAX_DEPTH = 40

const RAD = Math.PI / 180
const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  sin: x => Math.sin(x * RAD),
  cos: x => Math.cos(x * RAD),
  tan: x => Math.tan(x * RAD),
  asin: x => Math.asin(x) / RAD,
  acos: x => Math.acos(x) / RAD,
  atan: x => Math.atan(x) / RAD,
  log: Math.log10,
  ln: Math.log,
  exp: Math.exp,
}
// Longest first, so "asin" is read before "sin".
const FUNCTION_NAMES = Object.keys(FUNCTIONS).sort((a, b) => b.length - a.length)

export interface ParseOptions {
  /** A plain number answer: "0,5" is 0.5 and "x" between numbers multiplies (3.75 x 10^8). */
  scalar?: boolean
}

export interface ParsedMath {
  root: Node
  variables: string[]
}

function normalise(input: string, scalar: boolean): string {
  let s = input.trim().toLowerCase()
    .replace(/[−–—]/g, '-')
    .replace(/[×·⋅]/g, '*')
    .replace(/÷/g, '/')
    .replace(/√/g, 'sqrt')
    .replace(/π/g, 'pi')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/\*\*/g, '^')
    .replace(/[[{]/g, '(')
    .replace(/[\]}]/g, ')')
  // A mixed number, "1 1/2" or "2 3/4".
  s = s.replace(/(\d+)\s+(\d+)\s*\/\s*(\d+)/g, '($1+$2/$3)')
  if (scalar) {
    // "3.75 x 10^8" and "2 x 3": a letter x between numbers is a times sign.
    s = s.replace(/(\d|\))\s*x\s*(?=\d|\()/g, '$1*')
    // Spaces inside a number, "1 500" or "20 000".
    s = s.replace(/(\d)\s+(?=\d)/g, '$1')
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) {
      // A thousands separator, "1,500" or "1,234,567.5" (as written for money in Nigeria).
      s = s.replace(/,/g, '')
    } else if (!s.includes('.') && !/[()]/.test(s) && /^[^,]*,[^,]*$/.test(s)) {
      // A comma as the decimal mark, "0,5" (only with no point, no brackets and one comma).
      s = s.replace(',', '.')
    }
  }
  return s
}

function tokenize(s: string): Token[] | null {
  const tokens: Token[] = []
  let i = 0
  while (i < s.length) {
    const c = s[i]!
    if (c === ' ') { i++; continue }
    if (/[0-9.]/.test(c)) {
      const match = /^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/.exec(s.slice(i))
      if (!match) return null
      const value = Number(match[0])
      if (!Number.isFinite(value)) return null
      tokens.push({ k: 'num', v: value })
      i += match[0].length
    } else if (/[a-z]/.test(c)) {
      let j = i
      while (j < s.length && /[a-z]/.test(s[j]!)) j++
      for (const id of splitWord(s.slice(i, j))) tokens.push({ k: 'id', s: id })
      i = j
    } else if ('+-*/^(),'.includes(c)) {
      tokens.push({ k: 'op', s: c })
      i++
    } else {
      return null
    }
    if (tokens.length > MAX_TOKENS) return null
  }
  return tokens
}

/** "xy" is x times y; "sqrt", "sin", "pi" and a lone "e" are names. */
function splitWord(word: string): string[] {
  if (word === 'e' || word === 'pi') return [word]
  const parts: string[] = []
  let i = 0
  while (i < word.length) {
    const rest = word.slice(i)
    const name = FUNCTION_NAMES.find(f => rest.startsWith(f)) ?? (rest.startsWith('pi') ? 'pi' : null)
    if (name) {
      parts.push(name)
      i += name.length
    } else {
      parts.push(word[i]!)
      i++
    }
  }
  return parts
}

class Parser {
  private pos = 0
  private depth = 0
  private readonly tokens: Token[]

  constructor(tokens: Token[]) {
    this.tokens = tokens
  }

  parse(): Node | null {
    const node = this.expression()
    return node && this.pos === this.tokens.length ? node : null
  }

  private peek(): Token | undefined { return this.tokens[this.pos] }
  private isOp(s: string): boolean { const t = this.peek(); return t?.k === 'op' && t.s === s }

  private expression(): Node | null {
    if (++this.depth > MAX_DEPTH) return null
    let left = this.term()
    while (left && (this.isOp('+') || this.isOp('-'))) {
      const op = (this.tokens[this.pos++] as { s: '+' | '-' }).s
      const right = this.term()
      if (!right) return null
      left = { t: 'bin', op, a: left, b: right }
    }
    this.depth--
    return left
  }

  private term(): Node | null {
    let left = this.unary()
    while (left) {
      const next = this.peek()
      if (this.isOp('*') || this.isOp('/')) {
        const op = (this.tokens[this.pos++] as { s: '*' | '/' }).s
        const right = this.unary()
        if (!right) return null
        left = { t: 'bin', op, a: left, b: right }
      } else if (next && (next.k === 'num' || next.k === 'id' || (next.k === 'op' && next.s === '('))) {
        // Juxtaposition: 2x, 2(x+1), (x+1)(x-1), xy
        const right = this.unary()
        if (!right) return null
        left = { t: 'bin', op: '*', a: left, b: right }
      } else {
        break
      }
    }
    return left
  }

  private unary(): Node | null {
    if (this.isOp('-')) {
      this.pos++
      const a = this.unary()
      return a ? { t: 'neg', a } : null
    }
    if (this.isOp('+')) {
      this.pos++
      return this.unary()
    }
    return this.power()
  }

  private power(): Node | null {
    const base = this.atom()
    if (base && this.isOp('^')) {
      this.pos++
      const exponent = this.unary()
      return exponent ? { t: 'bin', op: '^', a: base, b: exponent } : null
    }
    return base
  }

  private atom(): Node | null {
    const token = this.tokens[this.pos]
    if (!token) return null
    if (token.k === 'num') {
      this.pos++
      return { t: 'num', v: token.v }
    }
    if (token.k === 'id') {
      this.pos++
      if (token.s === 'pi') return { t: 'num', v: Math.PI }
      if (token.s === 'e') return { t: 'num', v: Math.E }
      if (token.s in FUNCTIONS) {
        // sqrt(x), or sqrt3 / sin30: the argument is the next bracket, number or letter.
        const a = this.atom()
        return a ? { t: 'fn', name: token.s, a } : null
      }
      return { t: 'var', name: token.s }
    }
    if (token.s === '(') {
      this.pos++
      const items: Node[] = []
      for (;;) {
        const item = this.expression()
        if (!item) return null
        items.push(item)
        if (this.isOp(',')) { this.pos++; continue }
        break
      }
      if (!this.isOp(')')) return null
      this.pos++
      return items.length === 1 ? items[0]! : { t: 'tuple', items }
    }
    return null
  }
}

function variablesOf(node: Node, into: Set<string>): void {
  switch (node.t) {
    case 'var': into.add(node.name); break
    case 'neg': case 'fn': variablesOf(node.a, into); break
    case 'bin': variablesOf(node.a, into); variablesOf(node.b, into); break
    case 'tuple': node.items.forEach(i => variablesOf(i, into)); break
    default: break
  }
}

/** Reads an answer. Null when it can't be read (a stray symbol, unbalanced brackets, too long). */
export function parseMath(input: string, options: ParseOptions = {}): ParsedMath | null {
  if (typeof input !== 'string' || input.length > MAX_INPUT) return null
  const tokens = tokenize(normalise(input, options.scalar === true))
  if (!tokens || tokens.length === 0) return null
  const root = new Parser(tokens).parse()
  if (!root) return null
  const variables = new Set<string>()
  variablesOf(root, variables)
  return { root, variables: [...variables].sort() }
}

function evaluate(node: Node, env: Record<string, number>): Value | null {
  switch (node.t) {
    case 'num': return node.v
    case 'var': return node.name in env ? env[node.name]! : null
    case 'neg': {
      const a = evaluate(node.a, env)
      return typeof a === 'number' ? -a : null
    }
    case 'fn': {
      const a = evaluate(node.a, env)
      return typeof a === 'number' ? FUNCTIONS[node.name]!(a) : null
    }
    case 'tuple': {
      const items = node.items.map(i => evaluate(i, env))
      return items.every((v): v is number => typeof v === 'number') ? items : null
    }
    case 'bin': {
      const a = evaluate(node.a, env)
      const b = evaluate(node.b, env)
      if (typeof a !== 'number' || typeof b !== 'number') return null
      switch (node.op) {
        case '+': return a + b
        case '-': return a - b
        case '*': return a * b
        case '/': return a / b
        case '^': return Math.pow(a, b)
      }
    }
  }
}

function finite(value: Value | null): value is Value {
  return value !== null && (Array.isArray(value) ? value.every(Number.isFinite) : Number.isFinite(value))
}

/** The number a typed answer works out to ("3/4" is 0.75, "2√3" is 3.4641...). Null if it isn't a
 * plain number: a letter in it, an ordered pair, or an answer that doesn't make sense. */
export function evaluateNumber(input: string): number | null {
  const parsed = parseMath(input, { scalar: true })
  if (!parsed || parsed.variables.length > 0) return null
  const value = evaluate(parsed.root, {})
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Sample values for each letter. Fixed, so a question is marked the same way every time. */
const SAMPLES = [1.3, -0.7, 2.4, 0.45, -1.9, 3.1, 0.85, -2.6, 1.7, 4.2, -3.3, 0.6]
const MIN_VALID_SAMPLES = 5

function close(a: number, b: number): boolean {
  return Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b))
}

function sameValue(a: Value, b: Value): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => close(v, b[i]!))
  }
  return close(a, b)
}

/** Whether what a learner typed equals the expected expression (see the notes at the top). */
export function expressionsEquivalent(expected: string, given: string): boolean {
  const want = parseMath(expected)
  const got = parseMath(given)
  if (!want || !got) return false
  if (want.variables.length === 0) {
    const a = evaluate(want.root, {})
    const b = evaluate(got.root, {})
    return finite(a) && finite(b) && sameValue(a, b)
  }
  let valid = 0
  for (let k = 0; k < SAMPLES.length; k++) {
    const env: Record<string, number> = {}
    want.variables.forEach((name, i) => { env[name] = SAMPLES[(k + i * 3) % SAMPLES.length]! })
    const a = evaluate(want.root, env)
    if (!finite(a)) continue // outside the expression's domain here (for example, a root of a negative)
    const b = evaluate(got.root, env)
    if (!finite(b) || !sameValue(a, b)) return false
    valid++
  }
  return valid >= MIN_VALID_SAMPLES
}

/** For authors: null if an expected answer is usable, otherwise what to fix. */
export function checkExpectedExpression(expected: string): string | null {
  const parsed = parseMath(expected)
  if (!parsed) return "This can't be read as a maths expression. Use + - * / ^, brackets, sqrt, pi and letters."
  if (parsed.variables.length > 4) return 'Use at most 4 different letters.'
  if (parsed.variables.length === 0 && !finite(evaluate(parsed.root, {}))) return "This doesn't work out to a value."
  if (parsed.variables.length > 0) {
    const env: Record<string, number> = {}
    let valid = 0
    for (let k = 0; k < SAMPLES.length; k++) {
      parsed.variables.forEach((name, i) => { env[name] = SAMPLES[(k + i * 3) % SAMPLES.length]! })
      if (finite(evaluate(parsed.root, env))) valid++
    }
    if (valid < MIN_VALID_SAMPLES) return "This expression isn't defined at enough values to be checked."
  }
  return null
}
