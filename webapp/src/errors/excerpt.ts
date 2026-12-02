/** The lines of a script a message is about, with the part it is about marked (docs/design.md, Errors). */
export interface ExcerptLine {
  /** 1-based */
  number: number
  text: string
  /** The marked part, as 0-based offsets [from, to) in the text; null when the whole line is meant. */
  mark: { from: number; to: number } | null
}

/** At most this many lines are shown of a span over several lines. */
export const MAX_EXCERPT_LINES = 6

/**
 * The excerpt for a position: line and column 1-based and inclusive, as the worker gives them; a column of 0 (or
 * none) means the whole line. Lines outside the script give an empty excerpt.
 */
export function excerpt(
  script: string,
  line: number | undefined,
  column?: number,
  endLine?: number,
  endColumn?: number,
): ExcerptLine[] {
  if (!line || line < 1) return []
  const lines = script.split('\n')
  const last = Math.min(Math.max(endLine ?? line, line), lines.length, line + MAX_EXCERPT_LINES - 1)
  const result: ExcerptLine[] = []
  for (let number = line; number <= last; number++) {
    const text = lines[number - 1]
    if (text === undefined) break
    if (!column || column < 1) {
      result.push({ number, text, mark: null })
      continue
    }
    const from = number === line ? Math.min(column - 1, text.length) : 0
    const lastLine = number === (endLine ?? line)
    let to = lastLine && endColumn && endColumn >= 1 ? Math.min(endColumn, text.length) : text.length
    if (to <= from) to = Math.min(from + 1, Math.max(text.length, from + 1))   // a caret, even past the end
    result.push({ number, text, mark: { from, to } })
  }
  return result
}

/**
 * The editor offsets [from, to) for a position, for the editor's underlining; the whole line when there is no column.
 */
export function offsets(
  script: string,
  line: number | undefined,
  column?: number,
  endLine?: number,
  endColumn?: number,
): { from: number; to: number } | null {
  if (!line || line < 1) return null
  const lines = script.split('\n')
  if (line > lines.length) return null
  const lineStart = (n: number) => lines.slice(0, n - 1).reduce((sum, l) => sum + l.length + 1, 0)
  const startOfLine = lineStart(line)
  if (!column || column < 1) return { from: startOfLine, to: startOfLine + (lines[line - 1]?.length ?? 0) }
  const from = startOfLine + Math.min(column - 1, lines[line - 1]?.length ?? 0)
  const toLine = Math.min(Math.max(endLine ?? line, line), lines.length)
  const toLineText = lines[toLine - 1] ?? ''
  let to = endColumn && endColumn >= 1 ? lineStart(toLine) + Math.min(endColumn, toLineText.length) : from + 1
  if (to <= from) to = from + 1
  return { from, to: Math.min(to, script.length) }
}
