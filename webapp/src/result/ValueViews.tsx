import { useState, type ReactNode } from 'react'
import {
  Box,
  Chip,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import type { ValueNode } from '../api'
import { cell, isCollection, isLeaf, rowColumns, summary, viewsFor, type View } from './views'

const MONO = '"JetBrains Mono", "Fira Code", Menlo, Consolas, monospace'

/** The node shown in a view. */
export function ValueView({ node, view }: { node: ValueNode; view: View }) {
  switch (view) {
    case 'value':
      return node.kind === 'string' ? <StringBlock node={node} /> : <BigValue node={node} />
    case 'list':
      return <NumberedList node={node} />
    case 'chips':
      return <Chips node={node} />
    case 'table':
      return <TableOf node={node} />
    case 'tree':
      return <Tree node={node} depth={0} label={null} />
    case 'text':
      return <TextBlock text={node.text ?? summary(node)} />
  }
}

/** The node in the view that suits it best: for nested values. */
export function BestView({ node }: { node: ValueNode }) {
  const view = viewsFor(node)[0] ?? 'text'
  return <ValueView node={node} view={view} />
}

function BigValue({ node }: { node: ValueNode }) {
  if (node.kind === 'null')
    return (
      <Typography sx={{ fontFamily: MONO, fontSize: 28, color: 'text.secondary', fontStyle: 'italic' }}>null</Typography>
    )
  return (
    <Typography sx={{ fontFamily: MONO, fontSize: 28, wordBreak: 'break-all' }}>
      {node.text}
    </Typography>
  )
}

function StringBlock({ node }: { node: ValueNode }) {
  if (!node.text) return <Typography sx={{ fontFamily: MONO, color: 'text.secondary' }}>"" (an empty string)</Typography>
  return <TextBlock text={node.text} />
}

export function TextBlock({ text }: { text: string }) {
  return (
    <Box
      component="pre"
      sx={{
        m: 0,
        p: 1.5,
        fontFamily: MONO,
        fontSize: 14,
        whiteSpace: 'pre-wrap',
        wordBreak: 'break-word',
        bgcolor: 'action.hover',
        borderRadius: 1,
        maxHeight: '50vh',
        overflow: 'auto',
      }}
    >
      {text}
    </Box>
  )
}

function Truncated({ node }: { node: ValueNode }) {
  if (!node.truncated) return null
  const shown = node.items?.length ?? node.entries?.length
  return (
    <Typography variant="caption" color="warning.main" sx={{ display: 'block', mt: 1 }}>
      {shown !== undefined && node.size !== undefined
        ? `Showing ${shown} of ${node.size}.`
        : 'Not all of this is shown: it is too big or too deep.'}
    </Typography>
  )
}

function NumberedList({ node }: { node: ValueNode }) {
  const items = node.items ?? []
  if (!items.length) return node.truncated ? <TextBlock text={node.text ?? ''} /> : <Empty what="list" />
  return (
    <Box>
      <Table size="small" sx={{ width: 'auto', minWidth: 240 }}>
        <TableBody>
          {items.map((item, i) => (
            <TableRow key={i}>
              <TableCell sx={{ color: 'text.secondary', fontFamily: MONO, width: 0, pr: 2, verticalAlign: 'top' }}>{i}</TableCell>
              <TableCell sx={{ verticalAlign: 'top' }}>
                <Cell node={item} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <Truncated node={node} />
    </Box>
  )
}

function Chips({ node }: { node: ValueNode }) {
  const items = node.items ?? []
  if (!items.length) return <Empty what={node.kind === 'set' ? 'set' : 'collection'} />
  const allLeaves = items.every(isLeaf)
  if (!allLeaves) return <NumberedList node={node} />
  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
        {items.map((item, i) => (
          <Chip key={i} label={leafText(item)} variant="outlined" sx={{ fontFamily: MONO }} />
        ))}
      </Box>
      {node.kind === 'set' && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          A set: its items are not in any particular order.
        </Typography>
      )}
      <Truncated node={node} />
    </Box>
  )
}

function Empty({ what }: { what: string }) {
  return (
    <Typography color="text.secondary" sx={{ fontStyle: 'italic' }}>
      An empty {what}
    </Typography>
  )
}

function leafText(node: ValueNode): ReactNode {
  if (node.kind === 'null') return <i>null</i>
  if (node.kind === 'string' && !node.text) return '""'
  return node.text ?? summary(node)
}

/** A table: of a map's keys and values, an object's fields, or the rows of a list of maps. */
function TableOf({ node }: { node: ValueNode }) {
  const columns = rowColumns(node)
  if (columns) return <RowsTable node={node} columns={columns} />
  const pairs: { key: ReactNode; value: ValueNode }[] =
    node.kind === 'map'
      ? (node.entries ?? []).map((e) => ({ key: <Cell node={e.key} />, value: e.value }))
      : (node.fields ?? []).map((f) => ({ key: f.name, value: f.value }))
  if (!pairs.length) return node.truncated ? <TextBlock text={node.text ?? ''} /> : <Empty what={node.kind === 'map' ? 'map' : 'object'} />
  return (
    <Box>
      <TableContainer sx={{ maxHeight: '60vh' }}>
        <Table size="small" stickyHeader sx={{ width: 'auto', minWidth: 320 }}>
          <TableHead>
            <TableRow>
              <TableCell>{node.kind === 'map' ? 'Key' : 'Field'}</TableCell>
              <TableCell>Value</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {pairs.map((pair, i) => (
              <TableRow key={i}>
                <TableCell sx={{ fontFamily: MONO, fontWeight: 600, verticalAlign: 'top' }}>{pair.key}</TableCell>
                <TableCell sx={{ verticalAlign: 'top' }}>
                  <Cell node={pair.value} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Truncated node={node} />
    </Box>
  )
}

function RowsTable({ node, columns }: { node: ValueNode; columns: string[] }) {
  const rows = node.items ?? []
  return (
    <Box>
      <TableContainer sx={{ maxHeight: '60vh' }}>
        <Table size="small" stickyHeader sx={{ width: 'auto', minWidth: 320 }}>
          <TableHead>
            <TableRow>
              <TableCell sx={{ width: 0 }} />
              {columns.map((c) => (
                <TableCell key={c} sx={{ fontFamily: MONO, fontWeight: 600 }}>
                  {c}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, i) => (
              <TableRow key={i}>
                <TableCell sx={{ color: 'text.secondary', fontFamily: MONO }}>{i}</TableCell>
                {columns.map((c) => {
                  const value = cell(row, c)
                  return (
                    <TableCell key={c} sx={{ verticalAlign: 'top' }}>
                      {value ? <Cell node={value} /> : null}
                    </TableCell>
                  )
                })}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      <Truncated node={node} />
    </Box>
  )
}

/** A value in a table cell or list: leaves as text, collections closed until opened. */
function Cell({ node }: { node: ValueNode }) {
  const [open, setOpen] = useState(false)
  if (isLeaf(node) || node.kind === 'cycle') {
    return (
      <Box
        component="span"
        sx={{
          fontFamily: MONO,
          fontSize: 14,
          whiteSpace: 'pre-wrap',
          color: node.kind === 'null' || node.kind === 'cycle' ? 'text.secondary' : undefined,
        }}
      >
        {isCollection(node) || node.kind === 'map' ? (node.text ?? summary(node)) : leafText(node)}
      </Box>
    )
  }
  return (
    <Box>
      <Box
        component="button"
        onClick={() => setOpen(!open)}
        sx={{
          all: 'unset',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          fontFamily: MONO,
          fontSize: 14,
          color: 'primary.main',
        }}
      >
        {open ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
        {open ? summary(node) : (node.text && node.text.length < 80 ? node.text : summary(node))}
      </Box>
      {open && (
        <Box sx={{ pl: 2, pt: 0.5 }}>
          <BestView node={node} />
        </Box>
      )}
    </Box>
  )
}

/** The node as a tree that opens and closes; the first two levels open. */
function Tree({ node, depth, label }: { node: ValueNode; depth: number; label: ReactNode }) {
  const [open, setOpen] = useState(depth < 2)
  const children: { label: ReactNode; node: ValueNode }[] = [
    ...(node.items ?? []).map((item, i) => ({ label: String(i), node: item })),
    ...(node.entries ?? []).map((e) => ({ label: leafText(e.key), node: e.value })),
    ...(node.fields ?? []).map((f) => ({ label: f.name, node: f.value })),
  ]
  const name = label === null ? null : (
    <Box component="span" sx={{ fontFamily: MONO, fontWeight: 600, mr: 1 }}>
      {label}:
    </Box>
  )
  if (!children.length) {
    return (
      <Box sx={{ pl: depth ? 3.5 : 0, py: 0.25, fontFamily: MONO, fontSize: 14 }}>
        {name}
        <Tooltip title={node.type ?? node.kind}>
          <Box component="span" sx={{ color: node.kind === 'null' ? 'text.secondary' : undefined }}>
            {isCollection(node) || node.kind === 'map' ? (node.text ?? summary(node)) : leafText(node)}
          </Box>
        </Tooltip>
      </Box>
    )
  }
  return (
    <Box sx={{ pl: depth ? 1 : 0 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', fontFamily: MONO, fontSize: 14 }}>
        <IconButton size="small" onClick={() => setOpen(!open)} aria-label={open ? 'Close' : 'Open'}>
          {open ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
        </IconButton>
        {name}
        <Box component="span" sx={{ color: 'text.secondary' }}>
          {summary(node)}
        </Box>
      </Box>
      {open && (
        <Box sx={{ pl: 2, borderLeft: 1, borderColor: 'divider', ml: 1.5 }}>
          {children.map((child, i) => (
            <Tree key={i} node={child.node} depth={depth + 1} label={child.label} />
          ))}
          {node.truncated && (
            <Typography variant="caption" color="warning.main" sx={{ pl: 3.5 }}>
              … and more not shown
            </Typography>
          )}
        </Box>
      )}
    </Box>
  )
}
