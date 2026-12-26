import { describe, expect, it } from 'vitest'
import { StringStream } from '@codemirror/language'
import { codeColourCss, universelParser, type UniverselState } from './universel'

/** Each token of the source, line by line, as [text, style]; the state carried across lines as the editor does. */
function tokens(source: string): [string, string][] {
  const result: [string, string][] = []
  let state: UniverselState = universelParser.startState!(2)
  for (const line of source.split('\n')) {
    const stream = new StringStream(line, 2, 2)
    while (!stream.eol()) {
      const style = universelParser.token(stream, state)
      const text = stream.current()
      if (stream.pos === stream.start) throw new Error(`no progress at ${stream.pos} in ${line}`)
      if (text.trim() && style) result.push([text, style])
      stream.start = stream.pos
    }
    state = universelParser.copyState!(state)
  }
  return result
}

function styleOf(source: string, text: string): string | undefined {
  return tokens(source).find(([t]) => t === text)?.[1]
}

describe('Universel colouring', () => {
  it('keywords, word operators and constants', () => {
    const source = "if (x > 1 and name starts-with 'A') return true else null"
    expect(styleOf(source, 'if')).toBe('keyword')
    expect(styleOf(source, 'and')).toBe('operatorKeyword')
    expect(styleOf(source, 'starts-with')).toBe('operatorKeyword')
    expect(styleOf(source, 'true')).toBe('atom')
    expect(styleOf(source, "'A'")).toBe('string')
  })

  it('outer joins and windows', () => {
    const source = 'select rank() over (partition by d order by p rows 2 preceding) as r from xs as $x left outer join ys as $y on true qualify r <= 3'
    for (const word of ['over', 'partition', 'preceding', 'left', 'outer', 'join', 'qualify']) expect(styleOf(source, word)).toBe('keyword')
  })

  it('operator marks an operator method', () => {
    expect(styleOf('operator Money plus(Money other) { other }', 'operator')).toBe('keyword')
  })

  it('raw strings, patterns with their flags, and the matching operators', () => {
    expect(tokens('`C:\\Users``x`')).toEqual([['`C:\\Users``x`', 'string']])
    expect(tokens('~`(\\d+)`i')).toEqual([['~`(\\d+)`i', 'string']])
    expect(styleOf("s matches ~'\\w+'", 'matches')).toBe('operatorKeyword')
    expect(styleOf("s =~ ~'\\w+'", '=~')).toBe('operator')
    expect(styleOf('~"^${p}$"', 'p')).not.toBe('string')
  })

  it('numbers with their suffixes, and ranges', () => {
    for (const n of ['42', '1_000', '0xFF', '0b1010', '3.14', '2.5e-3', '1.5D', '10L', '7I']) expect(styleOf(`x = ${n}`, n)).toBe('number')
    expect(tokens('1..5')).toEqual([['1', 'number'], ['..', 'operator'], ['5', 'number']])
  })

  it('interpolated strings colour their expressions as code', () => {
    expect(tokens('"total ${sum + 1} items"')).toEqual([
      ['"total ', 'string'], ['${', 'meta'], ['sum', 'variableName'], ['+', 'operator'], ['1', 'number'], ['}', 'meta'], [' items"', 'string'],
    ])
    expect(tokens("'plain ${not}'")).toEqual([["'plain ${not}'", 'string']])
    expect(styleOf('"${m[\'a\'] + "}"}"', "'a'")).toBe('string')
  })

  it('XML literals: tags, attributes, values, text, entities and ${...} as code', () => {
    expect(tokens('var p = <p class="note" id=${n}>Hi ${name} &amp; <b>x</b></p>')).toEqual([
      ['var', 'keyword'], ['p', 'variableName'], ['=', 'operator'], ['<p', 'keyword'], ['class', 'variableName'], ['=', 'operator'],
      ['"', 'string'], ['note"', 'string'], ['id', 'variableName'], ['=', 'operator'], ['${', 'meta'], ['n', 'variableName'], ['}', 'meta'],
      ['>', 'operator'], ['${', 'meta'], ['name', 'variableName'], ['}', 'meta'], ['&amp;', 'atom'], ['<b', 'keyword'], ['>', 'operator'], ['</b>', 'keyword'],
      ['</p>', 'keyword'],
    ])
    expect(styleOf('<ul>\n  ${xs\\(<li>${.}</li>)}\n</ul>.size()', 'size')).toBe('function')
    expect(styleOf('<!-- note --><x/>', '<!-- note -->')).toBe('comment')
  })

  it('XML literals: doctypes, processing instructions and a leading comment', () => {
    const source = 'x = <!DOCTYPE html>\n<html><body><?php echo 1?></body></html>.toHtml()'
    expect(styleOf(source, '<!DOCTYPE html>')).toBe('meta')
    expect(styleOf(source, '<?php echo 1?>')).toBe('meta')
    expect(styleOf(source, '<body')).toBe('keyword')
    expect(styleOf(source, 'toHtml')).toBe('function')
    expect(styleOf('x = <?xml version="1.0"?><!-- c --><a/>', '<?xml version="1.0"?>')).toBe('meta')
  })

  it('a comparison and generics are not markup', () => {
    expect(styleOf('a <b', '<')).toBe('operator')
    expect(styleOf('List<String> xs', 'String')).toBe('typeName')
    expect(styleOf('<T> T first(List<T> xs) { xs.get(0) }', 'first')).toBe('function')
    expect(styleOf('U.<String>id(x)', 'id')).toBe('function')
    expect(styleOf('if (vip) <b>VIP</b>', '<b')).toBe('keyword')
    expect(styleOf('f(x) <b', '<')).toBe('operator')
  })

  it('multi-line strings and comments carry over lines', () => {
    expect(tokens('"""Dear\n${name},"""')).toEqual([['"""Dear', 'string'], ['${', 'meta'], ['name', 'variableName'], ['}', 'meta'], [',"""', 'string']])
    expect(tokens('/* one\ntwo */ x')).toEqual([['/* one', 'comment'], ['two */', 'comment'], ['x', 'variableName']])
    expect(tokens('#!/usr/bin/env ush\nx // note')).toEqual([['#!/usr/bin/env ush', 'comment'], ['x', 'variableName'], ['// note', 'comment']])
  })

  it('declarations, annotations, calls and navigation', () => {
    const source = "@SuperBuilder abstract class Shape<out T> { get set String name; double area() { 0 } }\norders\\lines[qty > 1]\\#[] ?: []"
    expect(styleOf(source, '@SuperBuilder')).toBe('meta')
    expect(styleOf(source, 'class')).toBe('keyword')
    expect(styleOf(source, 'Shape')).toBe('typeName')
    expect(styleOf(source, 'out')).toBe('keyword')
    expect(styleOf(source, 'get')).toBe('keyword')
    expect(styleOf(source, 'area')).toBe('function')
    expect(styleOf(source, '\\')).toBe('operator')
    expect(styleOf(source, '#[]')).toBe('operator')
    expect(styleOf(source, '?:')).toBe('operator')
    expect(styleOf("get('/items')", 'get')).toBe('function')
  })

  it('code colours from the brand, for each theme', () => {
    const css = codeColourCss()
    expect(css).toContain(':root, .dark { --uel-code-keyword: #F5B83D;')
    expect(css).toContain('.light { --uel-code-keyword: #B45309;')
  })
})
