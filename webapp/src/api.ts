/** The showcase service's API (docs/design.md). */

/** A place in a script: 1-based and inclusive; a column of 0 is not given (the line only). */
export interface Position {
  line: number
  column: number
  endLine: number
  endColumn: number
}

/** One outcome line of what a document says an example gives. */
export interface Expected {
  kind: 'value' | 'compile' | 'runtime' | 'warning' | 'unknown'
  text: string | null
  type: string | null
  /** `!!! compile @11:14-11:19 ...` */
  position?: Position | null
}

export interface Example {
  id: string
  /** Its name in plain English (the document's `@title`), or null when the document gives none. */
  title?: string | null
  line: number
  intro: string | null
  script: string
  binding: string | null
  timeoutMs: number | null
  printed: string[] | null
  /** One or more consecutive outcome lines: at most one value, and any errors and warnings. */
  expected: Expected[]
}

export interface Section {
  title: string
  level: number
  examples: Example[]
}

export interface CatalogueDocument {
  id: string
  title: string
  path: string
  sections: Section[]
}

export interface Group {
  id: string
  title: string
  documents: CatalogueDocument[]
}

export interface UniverselSource {
  version: string | null
  commit: string | null
  commitDate: string | null
  modified: boolean
}

export interface Catalogue {
  universel: UniverselSource | null
  groups: Group[]
}

export interface Info {
  showcase: string | null
  universel: UniverselSource | null
  workers: number
  timeoutMs: number
  maxTimeoutMs: number
}

export type ValueKind = 'null' | 'scalar' | 'string' | 'list' | 'set' | 'array' | 'sequence' | 'map' | 'object' | 'cycle'

/** A node of a result's tree (the worker's ValueTree). */
export interface ValueNode {
  kind: ValueKind
  type?: string
  text?: string
  size?: number
  truncated?: boolean
  items?: ValueNode[]
  entries?: { key: ValueNode; value: ValueNode }[]
  fields?: { name: string; value: ValueNode }[]
}

export type Source = 'script' | 'binding' | 'worker'

export interface CompileMessage {
  severity: 'error' | 'warning'
  code: string | null
  message: string
  source: Source
  line?: number
  column?: number
  endLine?: number
  endColumn?: number
}

export interface RuntimeError {
  exception: string
  message: string | null
  source: Source
  line?: number
  causes?: { exception: string; message: string | null }[]
  stack: string[]
}

export type Status = 'ok' | 'compile-error' | 'runtime-error' | 'binding-error' | 'timeout' | 'internal-error' | 'rejected'

export interface Evaluation {
  status: Status
  staticType?: string
  /** The class of the binding's value, when a binding was given ("null" for none). */
  bindingType?: string
  value?: ValueNode
  printed?: string
  messages?: CompileMessage[]
  error?: RuntimeError
  compileMs?: number
  runMs?: number
  /** Timeouts, rejections and the service's own failures. */
  message?: string
}

async function json<T>(response: Response): Promise<T> {
  const text = await response.text()
  try {
    return JSON.parse(text) as T
  } catch {
    throw new Error(`${response.status} ${response.statusText}: ${text.slice(0, 200)}`)
  }
}

export async function fetchCatalogue(): Promise<Catalogue> {
  return json<Catalogue>(await fetch('/api/catalogue'))
}

export async function fetchInfo(): Promise<Info> {
  return json<Info>(await fetch('/api/info'))
}

export async function evaluate(script: string, binding: string, timeoutMs?: number): Promise<Evaluation> {
  const response = await fetch('/api/evaluate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ script, binding, timeoutMs }),
  })
  return json<Evaluation>(response)
}
