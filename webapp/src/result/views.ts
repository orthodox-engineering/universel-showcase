import type { ValueNode } from '../api'

/** The ways a result can be shown (docs/design.md, Results). */
export type View = 'value' | 'list' | 'chips' | 'table' | 'tree' | 'text'

export const VIEW_LABELS: Record<View, string> = {
  value: 'Value',
  list: 'List',
  chips: 'Items',
  table: 'Table',
  tree: 'Tree',
  text: 'Text',
}

const COLLECTIONS = new Set(['list', 'set', 'array', 'sequence'])

export function isCollection(node: ValueNode): boolean {
  return COLLECTIONS.has(node.kind)
}

/** A node with no children worth opening. */
export function isLeaf(node: ValueNode): boolean {
  return !node.items?.length && !node.entries?.length && !node.fields?.length
}

/** The columns when the node is a collection of maps (a select's rows), in first-seen order; null otherwise. */
export function rowColumns(node: ValueNode): string[] | null {
  if (!isCollection(node) || !node.items?.length) return null
  const columns: string[] = []
  const seen = new Set<string>()
  for (const item of node.items) {
    if (item.kind !== 'map' || !item.entries) return null
    for (const entry of item.entries) {
      const key = entry.key.text ?? ''
      if (!seen.has(key)) {
        seen.add(key)
        columns.push(key)
      }
    }
  }
  return columns.length ? columns : null
}

/** A row's value for a column, or undefined when the row has no such key. */
export function cell(row: ValueNode, column: string): ValueNode | undefined {
  return row.entries?.find((entry) => (entry.key.text ?? '') === column)?.value
}

/** The views that suit the node, the best first. */
export function viewsFor(node: ValueNode): View[] {
  switch (node.kind) {
    case 'null':
    case 'scalar':
    case 'string':
    case 'cycle':
      return ['value', 'text']
    case 'map':
      return ['table', 'tree', 'text']
    case 'object':
      return node.fields?.length ? ['table', 'tree', 'text'] : ['value', 'text']
    case 'set':
      return rowColumns(node) ? ['table', 'chips', 'tree', 'text'] : ['chips', 'list', 'tree', 'text']
    default:
      return rowColumns(node) ? ['table', 'list', 'tree', 'text'] : ['list', 'tree', 'text']
  }
}

/** The node's size, in words: "3 items", "2 entries", "1 field". */
export function sizeText(node: ValueNode): string | null {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
  if (node.kind === 'map') return plural(node.size ?? node.entries?.length ?? 0, 'entry').replace('entrys', 'entries')
  if (isCollection(node)) return node.size === undefined ? null : plural(node.size, 'item')
  if (node.kind === 'object' && node.fields) return plural(node.fields.length, 'field')
  if (node.kind === 'string') return plural(node.text?.length ?? 0, 'character')
  return null
}

/** A short summary of a node, for a closed tree node or a table cell: `List (3)`, `Map (2)`. */
export function summary(node: ValueNode): string {
  const kind = node.kind === 'object' ? (node.type ?? 'Object') : (KIND_NAMES[node.kind] ?? node.kind)
  const size = node.size ?? node.items?.length ?? node.entries?.length ?? node.fields?.length
  return size === undefined ? kind : `${kind} (${size})`
}

const KIND_NAMES: Partial<Record<ValueNode['kind'], string>> = {
  list: 'List',
  set: 'Set',
  array: 'Array',
  sequence: 'Sequence',
  map: 'Map',
}
