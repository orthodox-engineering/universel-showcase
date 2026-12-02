import { useEffect, useState } from 'react'
import { Alert, Box, Chip, Stack, Tab, Tabs, Tooltip, Typography } from '@mui/material'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import CancelIcon from '@mui/icons-material/Cancel'
import type { Evaluation, Expected } from '../api'
import { Problems, type Place } from '../errors/Problems'
import { TextBlock, ValueView } from './ValueViews'
import { compare, expectedText } from './match'
import { sizeText, viewsFor, VIEW_LABELS, type View } from './views'

const MONO = '"JetBrains Mono", "Fira Code", Menlo, Consolas, monospace'

/** Types are quiet: Slate-ish secondary text, the value itself in the reading colour. */
const TYPE_CHIP = { fontFamily: MONO, color: 'text.secondary', borderColor: 'divider' }

const STATUS: Record<Evaluation['status'], { label: string; color: 'success' | 'error' | 'warning' | 'default' }> = {
  ok: { label: 'Result', color: 'success' },
  'compile-error': { label: 'Did not compile', color: 'error' },
  'runtime-error': { label: 'Failed while running', color: 'error' },
  'binding-error': { label: 'The binding is wrong', color: 'error' },
  timeout: { label: 'Stopped: too long', color: 'warning' },
  'internal-error': { label: 'Could not run', color: 'error' },
  rejected: { label: 'Not run', color: 'warning' },
}

interface Props {
  evaluation: Evaluation
  script: string
  binding: string
  /** What the document says, while the script is still the document's. */
  expected: Expected[] | null
  onGoTo(place: Place): void
}

/** The result of a run (docs/design.md, Results): its types, the value in the view that suits it, and its problems. */
export function ResultPanel({ evaluation, script, binding, expected, onGoTo }: Props) {
  const value = evaluation.value
  const views = value ? viewsFor(value) : []
  const [view, setView] = useState<View | null>(null)
  // A new result starts in its best view.
  useEffect(() => setView(null), [evaluation])
  const shown: View | undefined = view && views.includes(view) ? view : views[0]
  const warnings = (evaluation.messages ?? []).filter((m) => m.severity === 'warning').length
  // Traffic lights: green, a result; amber, a result with warnings (or stopped); red, an error.
  const status =
    evaluation.status === 'ok' && warnings
      ? { label: `Result, with ${warnings} warning${warnings === 1 ? '' : 's'}`, color: 'warning' as const }
      : (STATUS[evaluation.status] ?? { label: evaluation.status, color: 'default' as const })
  const size = value ? sizeText(value) : null
  const timing =
    evaluation.compileMs !== undefined
      ? `compiled in ${evaluation.compileMs} ms${evaluation.runMs !== undefined ? `, ran in ${evaluation.runMs} ms` : ''}`
      : null

  return (
    <Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1, mb: 1.5 }}>
        <Chip label={status.label} color={status.color} size="small" />
        {evaluation.staticType && (
          <Tooltip title="The type the compiler gives the result">
            <Chip label={evaluation.staticType} size="small" variant="outlined" sx={TYPE_CHIP} />
          </Tooltip>
        )}
        {evaluation.bindingType && (
          <Tooltip title="The class of the binding's value: the script's names are its keys (a map) or its properties and methods">
            <Chip label={`binding: ${evaluation.bindingType}`} size="small" variant="outlined" color="primary" sx={{ fontFamily: MONO }} />
          </Tooltip>
        )}
        {value?.type && value.type !== evaluation.staticType && (
          <Tooltip title="The class of the value itself">
            <Chip label={value.type} size="small" variant="outlined" sx={TYPE_CHIP} />
          </Tooltip>
        )}
        {size && <Typography variant="body2" color="text.secondary">{size}</Typography>}
        <Box sx={{ flexGrow: 1 }} />
        {expected && <MatchBadge expected={expected} evaluation={evaluation} />}
        {timing && <Typography variant="caption" color="text.secondary">{timing}</Typography>}
      </Stack>

      {evaluation.message && (
        <Alert severity={evaluation.status === 'timeout' || evaluation.status === 'rejected' ? 'warning' : 'error'} sx={{ mb: 1.5 }}>
          {evaluation.message}
        </Alert>
      )}

      {value && shown && (
        <Box sx={{ mb: 1.5 }}>
          {views.length > 1 && (
            <Tabs value={shown} onChange={(_, v: View) => setView(v)} sx={{ minHeight: 36, mb: 1 }}>
              {views.map((v) => (
                <Tab key={v} value={v} label={VIEW_LABELS[v]} sx={{ minHeight: 36, py: 0 }} />
              ))}
            </Tabs>
          )}
          <ValueView node={value} view={shown} />
        </Box>
      )}

      {(evaluation.messages?.length || evaluation.error) && (
        <Box sx={{ mb: 1.5 }}>
          <Problems messages={evaluation.messages ?? []} error={evaluation.error} script={script} binding={binding} onGoTo={onGoTo} />
        </Box>
      )}

      {evaluation.printed ? (
        <Box>
          <Typography variant="overline" color="text.secondary">
            Printed
          </Typography>
          <TextBlock text={evaluation.printed} />
        </Box>
      ) : null}
    </Box>
  )
}

function MatchBadge({ expected, evaluation }: { expected: Expected[]; evaluation: Evaluation }) {
  const comparison = compare(expected, evaluation)
  const ok = comparison.ok
  return (
    <Tooltip
      title={
        <Box sx={{ fontFamily: MONO, fontSize: 12 }}>
          <Box sx={{ mb: 0.5 }}>The document says:</Box>
          {comparison.checks.map((c, i) => (
            <Box key={i}>
              {c.ok ? '✓' : '✗'} {expectedText(c.expected)}
              {c.why ? ` (${c.why})` : ''}
            </Box>
          ))}
          {comparison.problems.map((p, i) => (
            <Box key={`p${i}`}>✗ {p}</Box>
          ))}
        </Box>
      }
    >
      <Chip
        size="small"
        icon={ok ? <CheckCircleIcon /> : <CancelIcon />}
        color={ok ? 'success' : 'warning'}
        variant="outlined"
        label={ok ? 'As the document says' : 'Not what the document says'}
      />
    </Tooltip>
  )
}
