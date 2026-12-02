import { describe, expect, it } from 'vitest'
import type { Catalogue, Evaluation, ValueNode } from './api'
import { filter, index, label } from './catalogue'
import { excerpt, offsets } from './errors/excerpt'
import { compare, expectedText, matches, outcomeOf } from './result/match'
import { rowColumns, sizeText, summary, viewsFor } from './result/views'

const s = (text: string): ValueNode => ({ kind: 'string', type: 'String', text })
const n = (text: string): ValueNode => ({ kind: 'scalar', type: 'Integer', text })
const map = (...pairs: [string, ValueNode][]): ValueNode => ({
  kind: 'map',
  type: 'LinkedHashMap',
  size: pairs.length,
  entries: pairs.map(([k, v]) => ({ key: s(k), value: v })),
})

describe('choosing a view', () => {
  it('shows values as values', () => {
    expect(viewsFor(n('7'))[0]).toBe('value')
    expect(viewsFor(s('abc'))[0]).toBe('value')
    expect(viewsFor({ kind: 'null' })[0]).toBe('value')
  })

  it('shows maps as tables', () => {
    expect(viewsFor(map(['tea', n('2')]))).toEqual(['table', 'tree', 'text'])
  })

  it('shows lists of maps (select rows) as tables, with every key a column', () => {
    const rows: ValueNode = { kind: 'list', size: 2, items: [map(['d', s('it')], ['n', n('2')]), map(['d', s('hr')], ['total', n('80')])] }
    expect(viewsFor(rows)[0]).toBe('table')
    expect(rowColumns(rows)).toEqual(['d', 'n', 'total'])
  })

  it('shows other lists as lists, and sets as items', () => {
    expect(viewsFor({ kind: 'list', items: [n('1'), map(['a', n('1')])] })[0]).toBe('list')
    expect(viewsFor({ kind: 'set', items: [s('a')] })[0]).toBe('chips')
    expect(rowColumns({ kind: 'list', items: [] })).toBeNull()
  })

  it('names sizes', () => {
    expect(sizeText({ kind: 'list', size: 1 })).toBe('1 item')
    expect(sizeText(map(['a', n('1')], ['b', n('2')]))).toBe('2 entries')
    expect(summary({ kind: 'set', size: 3 })).toBe('Set (3)')
  })
})

describe('excerpts of errors', () => {
  const script = 'var a = 1\n  nosuchthing + a\nlast'

  it('marks the span on its line', () => {
    expect(excerpt(script, 2, 3, 2, 13)).toEqual([{ number: 2, text: '  nosuchthing + a', mark: { from: 2, to: 13 } }])
  })

  it('marks a single column as a caret, even past the end of the line', () => {
    expect(excerpt('1 +', 1, 4, 1, 4)[0]?.mark).toEqual({ from: 3, to: 4 })
  })

  it('shows the whole line when only the line is known', () => {
    expect(excerpt(script, 3)).toEqual([{ number: 3, text: 'last', mark: null }])
  })

  it('shows nothing for lines outside the script', () => {
    expect(excerpt(script, 9, 1)).toEqual([])
    expect(excerpt(script, undefined)).toEqual([])
  })

  it('gives editor offsets', () => {
    expect(offsets(script, 2, 3, 2, 13)).toEqual({ from: 12, to: 23 })
    expect(script.substring(12, 23)).toBe('nosuchthing')
    expect(offsets(script, 3)).toEqual({ from: 28, to: 32 })
  })
})

describe('matching what the document says', () => {
  const ok = (value: ValueNode): Evaluation => ({ status: 'ok', value: { ...value } })

  it('matches values by their text, and type when given', () => {
    expect(matches([{ kind: 'value', text: '11', type: null }], ok(n('11')))).toBe(true)
    expect(matches([{ kind: 'value', text: '11', type: 'Integer' }], ok(n('11')))).toBe(true)
    expect(matches([{ kind: 'value', text: '11', type: 'Long' }], ok(n('11')))).toBe(false)
    expect(matches([{ kind: 'value', text: '12', type: null }], ok(n('11')))).toBe(false)
  })

  it('matches compilation errors by a fragment of a message', () => {
    const failed: Evaluation = { status: 'compile-error', messages: [{ severity: 'error', code: 'x', message: 'Method named "lenght" not found', source: 'script' }] }
    expect(matches([{ kind: 'compile', text: null, type: null }], failed)).toBe(true)
    expect(matches([{ kind: 'compile', text: 'not found', type: null }], failed)).toBe(true)
    expect(matches([{ kind: 'compile', text: 'missing', type: null }], failed)).toBe(false)
  })

  it('matches runtime errors by the exception, anywhere in the causes', () => {
    const failed: Evaluation = {
      status: 'runtime-error',
      error: { exception: 'java.lang.RuntimeException', message: 'x', source: 'script', stack: [], causes: [{ exception: 'java.lang.IndexOutOfBoundsException', message: 'Index 5' }] },
    }
    expect(matches([{ kind: 'runtime', text: null, type: 'IndexOutOfBoundsException' }], failed)).toBe(true)
    expect(matches([{ kind: 'runtime', text: 'Index 5', type: 'IndexOutOfBoundsException' }], failed)).toBe(true)
    expect(matches([{ kind: 'runtime', text: null, type: 'NullPointerException' }], failed)).toBe(false)
  })

  it('writes expectations as the documents do', () => {
    expect(expectedText({ kind: 'value', text: '11', type: 'Integer' })).toBe('==> 11 : Integer')
    expect(expectedText({ kind: 'runtime', text: null, type: 'IndexOutOfBoundsException' })).toBe('!!! runtime IndexOutOfBoundsException')
    expect(expectedText({ kind: 'compile', text: null, type: null })).toBe('!!! compile')
  })
})

describe('the catalogue', () => {
  const catalogue: Catalogue = {
    universel: null,
    groups: [
      {
        id: 'guide',
        title: 'User Guide',
        documents: [
          {
            id: 'guide/05-collections',
            title: '5. Collections',
            path: 'user-guide/05-collections.md',
            sections: [
              {
                title: 'Ranges',
                level: 2,
                examples: [
                  { id: 'guide/05-collections/1', line: 3, intro: null, script: '// a range\n7 in 1..10', binding: null, timeoutMs: null, printed: null, expected: [{ kind: 'value', text: 'true', type: null }] },
                  { id: 'guide/05-collections/2', line: 9, intro: null, script: '[3, 1].sum()', binding: null, timeoutMs: null, printed: null, expected: [{ kind: 'value', text: '4', type: null }] },
                ],
              },
            ],
          },
        ],
      },
    ],
  }

  it('labels examples by their English title', () => {
    const titled = { ...catalogue.groups[0]!.documents[0]!.sections[0]!.examples[0]!, title: 'Ranges and membership' }
    expect(label(titled)).toBe('Ranges and membership')
  })

  it('labels untitled examples by their first line of code', () => {
    expect(label(catalogue.groups[0]!.documents[0]!.sections[0]!.examples[0]!)).toBe('7 in 1..10')
  })

  it('finds examples by id', () => {
    expect(index(catalogue).get('guide/05-collections/2')?.section.title).toBe('Ranges')
  })

  it('filters by script and heading', () => {
    const sums = filter(catalogue, 'sum')
    expect(sums.groups[0]!.documents[0]!.sections[0]!.examples.map((e) => e.id)).toEqual(['guide/05-collections/2'])
    expect(filter(catalogue, 'ranges').groups[0]!.documents[0]!.sections[0]!.examples).toHaveLength(2)
    expect(filter(catalogue, 'nothing like this').groups).toHaveLength(0)
  })
})

describe('positions in what the document says', () => {
  const msg = (severity: 'error' | 'warning', message: string, line: number, column: number, endColumn: number) => ({
    severity,
    code: 'x',
    message,
    source: 'script' as const,
    line,
    column,
    endLine: line,
    endColumn,
  })
  const failed: Evaluation = {
    status: 'compile-error',
    messages: [msg('error', 'The name "labell" could not be resolved', 11, 14, 19), msg('error', 'Method named "lenght" not found', 10, 23, 30)],
  }

  it('checks each listed message at its span', () => {
    const listed = [
      { kind: 'compile' as const, text: 'The name "labell"', type: null, position: { line: 11, column: 14, endLine: 11, endColumn: 19 } },
      { kind: 'compile' as const, text: 'lenght', type: null, position: { line: 10, column: 23, endLine: 10, endColumn: 30 } },
    ]
    expect(matches(listed, failed)).toBe(true)
    const wrongColumn = [{ ...listed[0]!, position: { line: 11, column: 15, endLine: 11, endColumn: 19 } }, listed[1]!]
    const comparison = compare(wrongColumn, failed)
    expect(comparison.ok).toBe(false)
    expect(comparison.checks[0]?.why).toBe('no such error there')
  })

  it('fails on errors the document does not list, when it gives positions', () => {
    const onlyOne = [{ kind: 'compile' as const, text: null, type: null, position: { line: 11, column: 14, endLine: 11, endColumn: 19 } }]
    expect(compare(onlyOne, failed).problems).toEqual(['1 error the document does not list'])
    expect(matches([{ kind: 'compile', text: null, type: null }], failed)).toBe(true)
  })

  it('takes a value with its warnings', () => {
    const withWarning: Evaluation = { status: 'ok', value: n('5'), messages: [msg('warning', '"minimum" is the variable', 5, 27, 33)] }
    expect(
      matches(
        [
          { kind: 'value', text: '5', type: null },
          { kind: 'warning', text: '"minimum"', type: null, position: { line: 5, column: 27, endLine: 5, endColumn: 33 } },
        ],
        withWarning,
      ),
    ).toBe(true)
  })

  it('checks a runtime error\'s line', () => {
    const thrown: Evaluation = { status: 'runtime-error', error: { exception: 'java.lang.IndexOutOfBoundsException', message: 'Index 5', source: 'script', line: 3, stack: [] } }
    expect(matches([{ kind: 'runtime', text: null, type: 'IndexOutOfBoundsException', position: { line: 3, column: 0, endLine: 3, endColumn: 0 } }], thrown)).toBe(true)
    expect(matches([{ kind: 'runtime', text: null, type: 'IndexOutOfBoundsException', position: { line: 2, column: 0, endLine: 2, endColumn: 0 } }], thrown)).toBe(false)
  })

  it('writes positions as the documents do', () => {
    expect(expectedText({ kind: 'compile', text: 'The name', type: null, position: { line: 11, column: 14, endLine: 11, endColumn: 19 } })).toBe(
      '!!! compile @11:14-11:19 The name',
    )
    expect(expectedText({ kind: 'runtime', text: null, type: 'X', position: { line: 3, column: 0, endLine: 3, endColumn: 0 } })).toBe('!!! runtime @3 X')
  })
})

describe('an example\'s outcome in the navigation', () => {
  const value = { kind: 'value' as const, text: '5', type: null }
  it('is ✓, ⚠ or ✗', () => {
    expect(outcomeOf({ expected: [value] }, { status: 'ok', value: n('5') })).toBe('ok')
    expect(
      outcomeOf({ expected: [value] }, { status: 'ok', value: n('5'), messages: [{ severity: 'warning', code: 'w', message: 'm', source: 'script' }] }),
    ).toBe('warnings')
    expect(outcomeOf({ expected: [value] }, { status: 'ok', value: n('6') })).toBe('mismatch')
  })
})
