import { HighlightStyle, StreamLanguage, StringStream, syntaxHighlighting, type StreamParser } from '@codemirror/language'
import { tags } from '@lezer/highlight'
import brand from '../brand/brand.json'

/**
 * Universel's colouring for the editor: the token classes of Universel's own TextMate grammar
 * (editors/syntax/universel.tmLanguage.json in the Universel repository), keywords, word operators, strings with
 * their ${…} interpolations (whose expressions are coloured as code), numbers, comments, annotations, types and
 * operators.
 */

const KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'return', 'break', 'continue', 'switch', 'case', 'default', 'try', 'catch', 'finally',
  'throw', 'when', 'then', 'endcase', 'assert', 'select', 'distinct', 'from', 'where', 'order', 'group', 'by', 'having',
  'qualify', 'limit', 'offset', 'join', 'left', 'right', 'full', 'inner', 'outer', 'on', 'asc', 'desc', 'over', 'partition',
  'unbounded', 'preceding', 'following', 'import', 'package', 'new', 'this', 'super', 'public', 'private',
  'protected', 'static', 'final', 'abstract', 'native', 'synchronized', 'transient', 'volatile', 'strictfp', 'sealed', 'operator',
  'permits', 'extends', 'implements', 'throws', 'class', 'interface', 'enum', 'record', 'var', 'function', 'void',
  'boolean', 'byte', 'char', 'short', 'int', 'long', 'float', 'double',
])
const WORD_OPERATORS = new Set(['and', 'or', 'not', 'in', 'is', 'instanceof', 'between', 'contains', 'matches', 'equals', 'equal', 'as'])
const CONSTANTS = new Set(['true', 'false', 'null'])
const HYPHENATED = /^(starts-with|ends-with|ancestor-or-self|descendant-or-self|following-sibling|preceding-sibling|non-sealed)\b/

/** Where the tokenizer is between lines: in a block comment, in a string, or in an interpolation within one. */
export interface UniverselState {
  /** The string being read: its closing quote(s) and whether it interpolates; null when not in a string. */
  string: { close: string; interpolated: boolean; raw?: boolean; regex?: boolean } | null
  /** The strings enclosing interpolations being read, outermost first, with each interpolation's brace depth. */
  interpolations: { close: string; depth: number; raw?: boolean; regex?: boolean; markup?: number }[]
  comment: boolean
  /** XML literals being read, outermost first: open elements, in a tag, in a quoted value, in a comment. */
  markup?: { depth: number; inTag: boolean; quote: string | null; comment: boolean }[]
  /** Whether the last token was an operand (so '<' is the comparison), and which open brackets are conditions. */
  operand?: boolean
  controls?: boolean[]
  lastWord?: string
}

const CONTROL_WORDS = new Set(['if', 'while', 'for', 'catch', 'switch', 'synchronized'])

/** Whether markup is being read now (not an interpolation within it). */
function inMarkup(state: UniverselState): boolean {
  const markup = state.markup ?? []
  const interpolation = state.interpolations[state.interpolations.length - 1]
  return markup.length > (interpolation?.markup ?? 0)
}

/** "<name" where an operand may begin, not type parameters (<T> T f(...)) or arguments (.<String>id(...)): a literal. */
function markupStarts(stream: StringStream, state: UniverselState): boolean {
  if (state.operand || !stream.match(/^<(?:[A-Za-z_]|\?[A-Za-z_]|!--|!(?:DOCTYPE|doctype)\b)/, false)) return false
  const rest = stream.string.slice(stream.pos)
  if (/^<[\w\s,.?&[\]<>]*>\s*[\w.<>[\]]+\s+\w+\s*\(/.test(rest)) return false
  if (/^<[\w\s,.?&[\]<>]*>\s*\w+\s*\(/.test(rest) && /\.\s*$/.test(stream.string.slice(0, stream.pos))) return false
  return true
}

/** A token within markup: tags, attributes and their values, text, entities, comments, CDATA, and ${...}. */
function readMarkup(stream: StringStream, state: UniverselState): string | null {
  const markup = state.markup!
  const frame = markup[markup.length - 1]!
  const ended = () => {
    if (frame.depth === 0) {
      markup.pop()
      state.operand = true
    }
  }
  if (frame.comment) {
    if (stream.skipTo('-->')) {
      stream.match('-->')
      frame.comment = false
    } else stream.skipToEnd()
    return 'comment'
  }
  if (frame.quote) {
    if (stream.match('${')) {
      state.interpolations.push({ close: '', depth: 0, markup: markup.length })
      return 'meta'
    }
    while (!stream.eol()) {
      if (stream.match(frame.quote)) {
        frame.quote = null
        return 'string'
      }
      if (stream.match('${', false)) return 'string'
      stream.next()
    }
    return 'string'
  }
  if (frame.inTag) {
    if (stream.eatSpace()) return null
    if (stream.match('/>')) {
      frame.inTag = false
      ended()
      return 'operator'
    }
    if (stream.match('>')) {
      frame.inTag = false
      frame.depth++
      return 'operator'
    }
    if (stream.match('${')) {
      state.interpolations.push({ close: '', depth: 0, markup: markup.length })
      return 'meta'
    }
    if (stream.match('"') || stream.match("'")) {
      frame.quote = stream.current()
      return 'string'
    }
    if (stream.match('=')) return 'operator'
    if (stream.match(/^[A-Za-z_][\w.:-]*/)) return 'variableName'
    stream.next()
    return null
  }
  if (stream.match(/^<\/[A-Za-z_][\w.:-]*\s*>/)) {
    frame.depth--
    ended()
    return 'keyword'
  }
  if (stream.match('<!--')) {
    frame.comment = true
    return readMarkup(stream, state)
  }
  if (stream.match(/^<!\[CDATA\[.*?\]\]>/)) return 'string'
  if (stream.match(/^<\?[A-Za-z_][\w.:-]*.*?\?>/) || stream.match(/^<!(?:DOCTYPE|doctype)\b[^>]*>/)) return 'meta'
  if (stream.match(/^<[A-Za-z_][\w.:-]*/)) {
    frame.inTag = true
    return 'keyword'
  }
  if (stream.match('${')) {
    state.interpolations.push({ close: '', depth: 0, markup: markup.length })
    return 'meta'
  }
  if (stream.match(/^&[#\w]+;/)) return 'atom'
  if (!stream.match(/^[^<$&]+/)) stream.next()
  return null
}

function readString(stream: StringStream, state: UniverselState): string {
  const string = state.string!
  while (!stream.eol()) {
    // A raw string's backtick is written twice within it.
    if (string.close === '`' && stream.match('``')) continue
    if (stream.match(string.close)) {
      if (string.regex) stream.match(/^[imsxu]*/)                 // a pattern's flags
      state.string = null
      return 'string'
    }
    if (string.interpolated && stream.match('${', false)) {
      if (stream.pos > stream.start) return 'string'           // the text before the interpolation first
      stream.match('${')
      state.interpolations.push({ close: string.close, depth: 0, raw: string.raw, regex: string.regex })
      state.string = null
      return 'meta'
    }
    if (stream.next() === '\\' && !string.raw) stream.next()
  }
  // A single-quoted or double-quoted string ends with its line; a raw one may span lines.
  if (string.close.length === 1 && string.close !== '`') state.string = null
  return 'string'
}

function number(stream: StringStream): string {
  if (stream.match(/^0[xX][0-9a-fA-F_]+(?:\.[0-9a-fA-F_]*[pP][+-]?\d+)?[lLIdDfF]?/) || stream.match(/^0[bB][01_]+[lLI]?/)) return 'number'
  stream.match(/^\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?[lLIdDfF]?/)
  return 'number'
}

export const universelParser: StreamParser<UniverselState> = {
  name: 'universel',
  startState: () => ({ string: null, interpolations: [], comment: false, markup: [], operand: false, controls: [] }),
  copyState: (state) => ({ string: state.string && { ...state.string }, interpolations: state.interpolations.map((i) => ({ ...i })), comment: state.comment,
                           markup: (state.markup ?? []).map((m) => ({ ...m })), operand: state.operand, controls: [...(state.controls ?? [])] }),
  token(stream, state) {
    if (stream.sol() && !state.string && !state.comment && !inMarkup(state)) state.operand = false      // a new line: a statement may begin
    const style = tokenOf(stream, state)
    if (inMarkup(state) || state.string) return style
    const text = stream.current()
    if (style === null && !text.trim()) return style
    if (text === '(') state.controls = [...(state.controls ?? []), state.lastWord !== undefined && CONTROL_WORDS.has(state.lastWord)]
    const markupEnded = (style === 'keyword' && text.startsWith('</')) || (style === 'operator' && text === '/>')
    if (markupEnded || style === 'variableName' || style === 'typeName' || style === 'number' || style === 'string' || style === 'atom' || style === 'function') state.operand = true
    else if (text === ')') state.operand = !(state.controls ?? []).pop()
    else state.operand = text === ']'
    state.lastWord = /^[A-Za-z_]\w*$/.test(text) ? text : undefined
    return style
  },
  tokenTable: {
    function: tags.function(tags.variableName),
    operatorKeyword: tags.operatorKeyword,
    punctuation: tags.punctuation,
  },
  languageData: { commentTokens: { line: '//', block: { open: '/*', close: '*/' } } },
}

function tokenOf(stream: StringStream, state: UniverselState): string | null {
  {
    if (state.comment) {
      if (stream.skipTo('*/')) {
        stream.match('*/')
        state.comment = false
      } else stream.skipToEnd()
      return 'comment'
    }
    if (state.string) return readString(stream, state)
    if (inMarkup(state)) return readMarkup(stream, state)
    if (stream.eatSpace()) return null
    const interpolation = state.interpolations[state.interpolations.length - 1]
    if (interpolation) {
      if (stream.peek() === '}' && interpolation.depth === 0) {
        stream.next()
        state.interpolations.pop()
        if (interpolation.markup) return 'meta'                       // back into the markup
        state.string = { close: interpolation.close, interpolated: true, raw: interpolation.raw, regex: interpolation.regex }
        return 'meta'
      }
      if (stream.peek() === '{') interpolation.depth++
      if (stream.peek() === '}') interpolation.depth--
    }
    if (stream.sol() && stream.string.startsWith('#!')) {
      stream.skipToEnd()
      return 'comment'
    }
    if (stream.match('//')) {
      stream.skipToEnd()
      return 'comment'
    }
    if (stream.match('/*')) {
      state.comment = true
      if (stream.skipTo('*/')) {
        stream.match('*/')
        state.comment = false
      } else stream.skipToEnd()
      return 'comment'
    }
    // A pattern, ~ before any string (its contents raw, flags after it), and a raw string in backticks.
    for (const [open, interpolated] of [['~"""', true], ["~'''", false], ['~"', true], ["~'", false], ['~`', false]] as const) {
      if (stream.match(open)) {
        state.string = { close: open.slice(1), interpolated, raw: true, regex: true }
        return readString(stream, state)
      }
    }
    if (stream.match('`')) {
      state.string = { close: '`', interpolated: false, raw: true }
      return readString(stream, state)
    }
    for (const [open, interpolated] of [['"""', true], ["'''", false], ['"', true], ["'", false]] as const) {
      if (stream.match(open)) {
        state.string = { close: open, interpolated }
        return readString(stream, state)
      }
    }
    if (markupStarts(stream, state)) {
      state.markup = [...(state.markup ?? []), { depth: 0, inTag: false, quote: null, comment: false }]
      return readMarkup(stream, state)
    }
    const next = stream.peek() ?? ''
    if (/\d/.test(next)) return number(stream)
    if (next === '@' && stream.match(/^@(?:[a-z_]\w*\.)*[A-Z]\w*/)) return 'meta'
    if (stream.match(HYPHENATED)) return stream.current() === 'non-sealed' ? 'keyword' : 'operatorKeyword'
    if (stream.match(/^[A-Za-z_$][\w$]*/)) {
      const word = stream.current()
      if (KEYWORDS.has(word)) return 'keyword'
      if (WORD_OPERATORS.has(word)) return 'operatorKeyword'
      if (CONSTANTS.has(word)) return 'atom'
      if ((word === 'get' || word === 'set' || word === 'data') && /^\s+[A-Za-z]/.test(stream.string.slice(stream.pos))) return 'keyword'
      if (word === 'out' && /[<,]\s*$/.test(stream.string.slice(0, stream.start)) && /^\s+[A-Z]/.test(stream.string.slice(stream.pos))) return 'keyword'
      if (/^[A-Z]/.test(word)) return 'typeName'
      if (/^\s*\(/.test(stream.string.slice(stream.pos))) return 'function'
      return 'variableName'
    }
    if (stream.match(/^(?:#\[\[\]\]|#\[\]|#\{\}|\\\\|\\|::|\?:|\?\.|\.\.|@)/)) return 'operator'
    if (stream.match(/^[-+*/%=<>!&|^~?:]+/)) return 'operator'
    if (stream.match(/^[()[\]{},;.]/)) return 'punctuation'
    stream.next()
    return null
  }
}

export const universelLanguage = StreamLanguage.define(universelParser)

/** The brand's code colours (brand.json, syntax), each theme's own (brand.css: --uel-code-*). */
export const universelHighlightStyle = HighlightStyle.define([
  { tag: [tags.keyword, tags.operatorKeyword, tags.atom], color: 'var(--uel-code-keyword)' },
  { tag: [tags.string], color: 'var(--uel-code-string)' },
  { tag: [tags.number], color: 'var(--uel-code-number)' },
  { tag: [tags.comment, tags.lineComment, tags.blockComment], color: 'var(--uel-code-comment)', fontStyle: 'italic' },
  { tag: [tags.operator, tags.meta], color: 'var(--uel-code-operator)' },
  { tag: [tags.typeName], color: 'var(--uel-code-type)' },
  { tag: [tags.function(tags.variableName), tags.variableName], color: 'var(--uel-code-name)' },
])

/** The code colours as CSS variables, each theme's (the theme's class on the root element): brand.json's syntax colours. */
export function codeColourCss(): string {
  const variables = (colours: Record<string, string>) =>
    `--uel-code-keyword: ${colours.keyword}; --uel-code-name: ${colours.name}; --uel-code-type: ${colours.name}; ` +
    `--uel-code-operator: ${colours.operator}; --uel-code-string: ${colours.string}; --uel-code-number: ${colours.number}; ` +
    `--uel-code-comment: ${colours.comment};`
  return `:root, .dark { ${variables(brand.syntax)} }\n.light { ${variables(brand.syntaxLight)} }`
}

let coloursInstalled = false

/** Adds the code colours to the page, once. */
function installCodeColours() {
  if (coloursInstalled || typeof document === 'undefined') return
  const style = document.createElement('style')
  style.dataset.universel = 'code-colours'
  style.textContent = codeColourCss()
  document.head.appendChild(style)
  coloursInstalled = true
}

/** The editor's Universel support: the language and its colours. */
export function universel() {
  installCodeColours()
  return [universelLanguage, syntaxHighlighting(universelHighlightStyle)]
}
