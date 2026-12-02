import { useState } from 'react'
import { Alert, AlertTitle, Box, Button, Chip, Collapse, Link, Stack, Typography } from '@mui/material'
import { alpha, type SxProps, type Theme } from '@mui/material/styles'
import type { CompileMessage, RuntimeError, Source } from '../api'
import { excerpt } from './excerpt'

const MONO = '"JetBrains Mono", "Fira Code", Menlo, Consolas, monospace'

/** Where in which editor: for moving its cursor there. */
export interface Place {
  source: Source
  line: number
  column?: number
  endLine?: number
  endColumn?: number
}

interface Props {
  messages: CompileMessage[]
  error?: RuntimeError
  script: string
  binding: string
  onGoTo(place: Place): void
}

/**
 * Compilation messages and runtime errors (docs/design.md, Errors): each with the line or lines of the script (or
 * binding) it is about, and the part it is about marked.
 */
export function Problems({ messages, error, script, binding, onGoTo }: Props) {
  const textOf = (source: Source) => (source === 'binding' ? binding : script)
  // The binding's first, then in the order of the text; those Universel does not place, last.
  const ordered = [...messages].sort(
    (a, b) =>
      Number(a.source !== 'binding') - Number(b.source !== 'binding') ||
      (a.line ?? Infinity) - (b.line ?? Infinity) ||
      (a.column ?? 0) - (b.column ?? 0),
  )
  return (
    <Stack spacing={1.5}>
      {ordered.map((m, i) => (
        <Alert key={i} severity={m.severity === 'warning' ? 'warning' : 'error'} variant="outlined" sx={{ '& .MuiAlert-message': { width: '100%' } }}>
          <AlertTitle sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            <Box component="span">{m.message}</Box>
          </AlertTitle>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: m.line ? 1 : 0, flexWrap: 'wrap' }}>
            {m.source === 'binding' && <Chip size="small" label="in the binding" color="secondary" variant="outlined" />}
            {m.line ? (
              <Link component="button" variant="body2" sx={placeLink(m.severity)} onClick={() => onGoTo({ ...m, line: m.line ?? 1, source: m.source })}>
                {placeText(m.line, m.column, m.endLine, m.endColumn)}
              </Link>
            ) : (
              <Typography variant="body2" color="text.secondary">
                Universel does not say where
              </Typography>
            )}
            {m.code && <Chip size="small" label={m.code} variant="outlined" sx={{ fontFamily: MONO }} />}
          </Stack>
          <Excerpt severity={m.severity} text={textOf(m.source)} line={m.line} column={m.column} endLine={m.endLine} endColumn={m.endColumn} />
        </Alert>
      ))}
      {error && <ThrownError error={error} text={textOf(error.source)} onGoTo={onGoTo} />}
    </Stack>
  )
}

/**
 * A position, in its severity's colour: red for an error, amber for a warning. In light mode, where the state colours
 * are too light to read, the text is the reading colour, underlined in the state colour.
 */
function placeLink(severity: 'error' | 'warning'): SxProps<Theme> {
  return (t) => ({
    fontFamily: MONO,
    fontWeight: 500,
    color: t.vars?.palette[severity].main,
    textDecorationColor: t.vars?.palette[severity].main,
    ...t.applyStyles('light', { color: t.vars?.palette.text.primary }),
  })
}

function placeText(line: number, column?: number, endLine?: number, endColumn?: number): string {
  if (!column) return `Line ${line}`
  if (endLine && endLine !== line) return `Line ${line}, column ${column} to line ${endLine}, column ${endColumn ?? '?'}`
  if (endColumn && endColumn > column) return `Line ${line}, columns ${column}–${endColumn}`
  return `Line ${line}, column ${column}`
}

function ThrownError({ error, text, onGoTo }: { error: RuntimeError; text: string; onGoTo(place: Place): void }) {
  const [stackOpen, setStackOpen] = useState(false)
  const simpleName = error.exception.substring(error.exception.lastIndexOf('.') + 1)
  return (
    <Alert severity="error" variant="outlined" sx={{ '& .MuiAlert-message': { width: '100%' } }}>
      <AlertTitle>
        <Box component="span" sx={{ fontFamily: MONO }}>
          {simpleName}
        </Box>
        {error.message ? `: ${error.message}` : ''}
      </AlertTitle>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: error.line ? 1 : 0 }}>
        {error.source === 'binding' && <Chip size="small" label="in the binding" color="secondary" variant="outlined" />}
        {error.line ? (
          <Link component="button" variant="body2" sx={placeLink('error')} onClick={() => onGoTo({ source: error.source, line: error.line ?? 1 })}>
            Line {error.line}
          </Link>
        ) : null}
        <Typography variant="body2" color="text.secondary" sx={{ fontFamily: MONO }}>
          {error.exception}
        </Typography>
      </Stack>
      <Excerpt severity="error" text={text} line={error.line} />
      {error.causes?.map((cause, i) => (
        <Typography key={i} variant="body2" sx={{ mt: 1 }}>
          Caused by <Box component="span" sx={{ fontFamily: MONO }}>{cause.exception}</Box>
          {cause.message ? `: ${cause.message}` : ''}
        </Typography>
      ))}
      {error.stack.length > 0 && (
        <Box sx={{ mt: 1 }}>
          <Button size="small" onClick={() => setStackOpen(!stackOpen)}>
            {stackOpen ? 'Hide' : 'Show'} the stack trace
          </Button>
          <Collapse in={stackOpen}>
            <Box component="pre" sx={{ m: 0, fontFamily: MONO, fontSize: 12, whiteSpace: 'pre-wrap', color: 'text.secondary' }}>
              {error.stack.map((frame) => `at ${frame}`).join('\n')}
            </Box>
          </Collapse>
        </Box>
      )}
    </Alert>
  )
}

/**
 * The lines a problem is about, numbered, with the part it is about marked (or a caret at its column): red for an
 * error, amber for a warning.
 */
export function Excerpt(props: {
  severity: 'error' | 'warning'
  text: string
  line?: number
  column?: number
  endLine?: number
  endColumn?: number
}) {
  const lines = excerpt(props.text, props.line, props.column, props.endLine, props.endColumn)
  const colour = props.severity === 'warning' ? 'warning' : 'error'
  if (!lines.length) return null
  const width = String(lines[lines.length - 1]?.number ?? 1).length
  return (
    <Box
      component="pre"
      data-testid="excerpt"
      sx={{ m: 0, p: 1, fontFamily: MONO, fontSize: 13, bgcolor: 'action.hover', borderRadius: 1, overflowX: 'auto' }}
    >
      {lines.map((l) => {
        const gutter = `${String(l.number).padStart(width)} │ `
        if (!l.mark) {
          return (
            <Box key={l.number} component="div" sx={{ bgcolor: (t) => alpha(t.palette[colour].main, 0.12) }}>
              <Box component="span" sx={{ color: 'text.secondary' }}>{gutter}</Box>
              {l.text || ' '}
            </Box>
          )
        }
        const marked = l.text.substring(l.mark.from, l.mark.to)
        const caretOnly = l.mark.to - l.mark.from <= 1
        return (
          <Box key={l.number} component="div">
            <Box component="span" sx={{ color: 'text.secondary' }}>{gutter}</Box>
            {l.text.substring(0, l.mark.from)}
            <Box
              component="span"
              sx={{
                bgcolor: (t) => alpha(t.palette[colour].main, 0.2),
                textDecoration: 'underline wavy',
                textDecorationColor: (t) => t.palette[colour].main,
                textUnderlineOffset: '3px',
              }}
            >
              {marked || ' '}
            </Box>
            {l.text.substring(l.mark.to)}
            {caretOnly && (
              <Box component="div" sx={{ color: `${colour}.main` }}>
                {' '.repeat(gutter.length + l.mark.from)}^
              </Box>
            )}
          </Box>
        )
      })}
    </Box>
  )
}
