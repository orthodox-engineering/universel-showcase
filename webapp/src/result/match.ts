import type { CompileMessage, Evaluation, Expected, Position } from '../api'

/** A position as the documents write it: `@3`, `@5:27`, `@5:27-5:33`. */
export function positionText(position: Position): string {
  if (!position.column) return `@${position.line}`
  if (position.endLine === position.line && position.endColumn === position.column) return `@${position.line}:${position.column}`
  return `@${position.line}:${position.column}-${position.endLine}:${position.endColumn}`
}

/** One outcome line in the notation the documents use: `==> [Ann, Cy]`, `!!! compile @11:14-11:19 The name`. */
export function expectedText(expected: Expected): string {
  const at = expected.position ? ` ${positionText(expected.position)}` : ''
  switch (expected.kind) {
    case 'value':
      return `==> ${expected.text ?? ''}${expected.type ? ` : ${expected.type}` : ''}`
    case 'runtime':
      return `!!! runtime${at} ${expected.type ?? ''}${expected.text ? ` ${expected.text}` : ''}`
    default:
      return `!!! ${expected.kind}${at}${expected.text ? ` ${expected.text}` : ''}`
  }
}

/** Whether a message is at the position (only its line when the position has no column). */
function at(message: { line?: number; column?: number; endLine?: number; endColumn?: number }, position: Position): boolean {
  if (message.line !== position.line) return false
  if (!position.column) return true
  return message.column === position.column && message.endLine === position.endLine && message.endColumn === position.endColumn
}

/** A document's outcome line, and whether the evaluation shows it. */
export interface Check {
  expected: Expected
  ok: boolean
  /** Why not, when not. */
  why?: string
}

/** How an evaluation compares with what the document says, outcome line by outcome line. */
export interface Comparison {
  ok: boolean
  checks: Check[]
  /** Problems not tied to one line: the status, or messages the document does not list. */
  problems: string[]
}

const STATUS_FOR: Record<Expected['kind'], Evaluation['status'] | null> = {
  value: 'ok',
  warning: 'ok',
  compile: 'compile-error',
  runtime: 'runtime-error',
  unknown: null,
}

/**
 * Compares an evaluation with the document's outcome lines, as Universel's documentation tests do: every listed message
 * must be there (its kind, the fragment in its text, and its position when given); when listed errors or warnings give
 * positions, they must be all of them, so unexpected (or cascading) messages fail.
 */
export function compare(expected: Expected[], evaluation: Evaluation): Comparison {
  const problems: string[] = []
  const strongest = expected.find((e) => e.kind === 'compile') ?? expected.find((e) => e.kind === 'runtime') ?? expected[0]
  const wantStatus = strongest ? STATUS_FOR[strongest.kind] : null
  if (wantStatus && evaluation.status !== wantStatus) problems.push(`expected ${wantStatus}, but it was ${evaluation.status}`)

  const messages = evaluation.messages ?? []
  const used = new Set<CompileMessage>()
  const checks: Check[] = expected.map((e) => {
    switch (e.kind) {
      case 'value': {
        if (evaluation.status !== 'ok') return { expected: e, ok: false, why: 'there is no value' }
        if (evaluation.value?.text !== e.text) return { expected: e, ok: false, why: `the value is ${evaluation.value?.text}` }
        if (e.type && (evaluation.value?.type ?? 'null') !== e.type) return { expected: e, ok: false, why: `its type is ${evaluation.value?.type}` }
        return { expected: e, ok: true }
      }
      case 'compile':
      case 'warning': {
        const severity = e.kind === 'compile' ? 'error' : 'warning'
        const found = messages.find(
          (m) =>
            !used.has(m) &&
            m.severity === severity &&
            (!e.text || m.message.includes(e.text)) &&
            (!e.position || at(m, e.position)),
        )
        if (!found) return { expected: e, ok: false, why: `no such ${severity}${e.position ? ' there' : ''}` }
        used.add(found)
        return { expected: e, ok: true }
      }
      case 'runtime': {
        const error = evaluation.error
        if (evaluation.status !== 'runtime-error' || !error) return { expected: e, ok: false, why: 'it did not fail while running' }
        const thrown = [error, ...(error.causes ?? [])]
        const named = thrown.some(
          (t) =>
            (!e.type || t.exception === e.type || t.exception.endsWith(`.${e.type}`)) &&
            (!e.text || (t.message ?? '').includes(e.text)),
        )
        if (!named) return { expected: e, ok: false, why: `it threw ${error.exception}` }
        if (e.position && error.line !== e.position.line) return { expected: e, ok: false, why: `it came from line ${error.line ?? '?'}` }
        return { expected: e, ok: true }
      }
      default:
        return { expected: e, ok: false, why: 'not understood' }
    }
  })

  // Listed with positions: then the listed ones are all of them.
  for (const [kind, severity] of [['compile', 'error'], ['warning', 'warning']] as const) {
    const listed = expected.filter((e) => e.kind === kind)
    if (!listed.some((e) => e.position)) continue
    const extra = messages.filter((m) => m.severity === severity && !used.has(m))
    if (extra.length) problems.push(`${extra.length} ${severity}${extra.length === 1 ? '' : 's'} the document does not list`)
  }

  return { ok: problems.length === 0 && checks.every((c) => c.ok), checks, problems }
}

/** Whether an evaluation is what the document says. */
export function matches(expected: Expected[], evaluation: Evaluation): boolean {
  return compare(expected, evaluation).ok
}

/** How an example came out, beside it in the navigation: ✓ as documented, ⚠ as documented with warnings, ✗ not. */
export type ExampleOutcome = 'ok' | 'warnings' | 'mismatch'

export function outcomeOf(example: { expected: Expected[] }, evaluation: Evaluation): ExampleOutcome {
  if (!compare(example.expected, evaluation).ok) return 'mismatch'
  return (evaluation.messages ?? []).some((m) => m.severity === 'warning') ? 'warnings' : 'ok'
}
