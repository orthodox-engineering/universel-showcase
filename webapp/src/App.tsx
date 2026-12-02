import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  AppBar,
  Box,
  Breadcrumbs,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Drawer,
  Link,
  Paper,
  Stack,
  Toolbar,
  Tooltip,
  Typography,
  IconButton,
  useColorScheme,
} from '@mui/material'
import PlayArrowIcon from '@mui/icons-material/PlayArrow'
import RestartAltIcon from '@mui/icons-material/RestartAlt'
import EditNoteIcon from '@mui/icons-material/EditNote'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined'
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined'
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined'
import Markdown from 'react-markdown'
import { evaluate, fetchCatalogue, type Catalogue, type Evaluation, type Example, type Source } from './api'
import { index } from './catalogue'
import { CodeEditor, type CodeEditorHandle, type Mark } from './editor/CodeEditor'
import { offsets } from './errors/excerpt'
import type { Place } from './errors/Problems'
import { Navigation, SCRATCH } from './navigation/Navigation'
import { ResultPanel } from './result/ResultPanel'
import { Lockup } from './brand/Lockup'
import { ContourBackdrop, RunningNodes } from './brand/Imagery'
import { outcomeOf, type ExampleOutcome } from './result/match'

const DRAWER_WIDTH = 340
const SCRATCH_KEY = 'universel-showcase.scratch'
const MONO = '"JetBrains Mono", "Fira Code", Menlo, Consolas, monospace'

const FIRST_SCRATCH = {
  script: `// Your own Universel: type a script and press Ctrl+Enter.
var staff = [{'name': 'Cy', 'age': 40}, {'name': 'Ann', 'age': 31}, {'name': 'Bob', 'age': 25}]
select name, age from staff where age > 30 order by name`,
  binding: '',
}

interface Draft {
  script: string
  binding: string
}

function loadScratch(): Draft {
  try {
    const saved = JSON.parse(localStorage.getItem(SCRATCH_KEY) ?? 'null') as Draft | null
    if (saved && typeof saved.script === 'string') return { script: saved.script, binding: saved.binding ?? '' }
  } catch {
    // nothing saved, or something unreadable: start again
  }
  return FIRST_SCRATCH
}

function saveScratch(draft: Draft) {
  try {
    localStorage.setItem(SCRATCH_KEY, JSON.stringify(draft))
  } catch {
    // storage full or disabled: the scratch pad is not kept
  }
}

/** The selection in the URL's fragment: #/scratch or #/guide/05-collections/12. */
function selectionFromHash(): string {
  const id = decodeURIComponent(window.location.hash.replace(/^#\/?/, ''))
  return id || SCRATCH
}

export function App() {
  const { mode, systemMode } = useColorScheme()
  const dark = (mode === 'system' ? systemMode : mode) !== 'light'
  const [catalogue, setCatalogue] = useState<Catalogue | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selected, setSelected] = useState(selectionFromHash)
  const [draft, setDraft] = useState<Draft>(() => (selectionFromHash() === SCRATCH ? loadScratch() : { script: '', binding: '' }))
  const [bindingOpen, setBindingOpen] = useState(false)
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null)
  const [ran, setRan] = useState<Draft | null>(null)
  const [running, setRunning] = useState(false)
  const [runError, setRunError] = useState<string | null>(null)
  const runNumber = useRef(0)
  const scriptEditor = useRef<CodeEditorHandle>(null)
  const bindingEditor = useRef<CodeEditorHandle>(null)

  useEffect(() => {
    fetchCatalogue().then(setCatalogue, (e: Error) => setLoadError(`The examples could not be loaded: ${e.message}`))
  }, [])

  const examples = useMemo(() => (catalogue ? index(catalogue) : new Map()), [catalogue])
  const located = selected === SCRATCH ? undefined : examples.get(selected)
  const example = located?.example

  // How each example run in this visit came out, for the ✓ / ⚠ / ✗ beside it in the navigation.
  const [outcomes, setOutcomes] = useState<Map<string, ExampleOutcome>>(() => new Map())

  const run = useCallback(async (toRun: Draft, timeoutMs?: number | null, asDocumented?: Example) => {
    const number = ++runNumber.current
    setRunning(true)
    setRunError(null)
    try {
      const result = await evaluate(toRun.script, toRun.binding, timeoutMs ?? undefined)
      if (number !== runNumber.current) return                    // a later run has started
      setEvaluation(result)
      setRan(toRun)
      if (asDocumented) {
        const outcome = outcomeOf(asDocumented, result)
        setOutcomes((previous) => new Map(previous).set(asDocumented.id, outcome))
      }
      if (result.status === 'binding-error') setBindingOpen(true)
    } catch (e) {
      if (number === runNumber.current) setRunError(`The service could not be reached: ${(e as Error).message}`)
    } finally {
      if (number === runNumber.current) setRunning(false)
    }
  }, [])

  // Following the URL: the scratch pad, or an example (loaded and run).
  useEffect(() => {
    const onHash = () => setSelected(selectionFromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  useEffect(() => {
    if (selected === SCRATCH) {
      const scratch = loadScratch()
      setDraft(scratch)
      setBindingOpen(scratch.binding.trim().length > 0)
      setEvaluation(null)
      setRan(null)
      return
    }
    if (!example) return                                           // the catalogue is still loading
    const next = { script: example.script, binding: example.binding ?? '' }
    setDraft(next)
    setBindingOpen(next.binding.length > 0)
    setEvaluation(null)
    void run(next, example.timeoutMs, example)
  }, [selected, example, run])

  const select = useCallback((id: string) => {
    window.location.hash = `/${id}`
  }, [])

  const update = (change: Partial<Draft>) => {
    setDraft((current) => {
      const next = { ...current, ...change }
      if (selected === SCRATCH) saveScratch(next)
      return next
    })
  }

  const runDraft = () =>
    void run(draft, example?.timeoutMs, example && draft.script === example.script && draft.binding === (example.binding ?? '') ? example : undefined)

  const toScratch = () => {
    saveScratch(draft)
    select(SCRATCH)
  }

  // What is wrong, underlined in the editors, while the text is what was run.
  const marksFor = (source: Source, text: string, ranText: string | undefined): Mark[] => {
    if (!evaluation || ranText !== text) return []
    const marks: Mark[] = []
    for (const m of evaluation.messages ?? []) {
      if (m.source !== source) continue
      const at = offsets(text, m.line, m.column, m.endLine, m.endColumn)
      if (at) marks.push({ ...at, severity: m.severity, message: m.message })
    }
    const error = evaluation.error
    if (error && error.source === source) {
      const at = offsets(text, error.line)
      if (at) marks.push({ ...at, severity: 'error', message: `${error.exception}${error.message ? `: ${error.message}` : ''}` })
    }
    return marks
  }
  const scriptMarks = useMemo(() => marksFor('script', draft.script, ran?.script), [evaluation, draft.script, ran]) // eslint-disable-line react-hooks/exhaustive-deps
  const bindingMarks = useMemo(() => marksFor('binding', draft.binding, ran?.binding), [evaluation, draft.binding, ran]) // eslint-disable-line react-hooks/exhaustive-deps

  const goTo = (place: Place) => {
    const editor = place.source === 'binding' ? bindingEditor : scriptEditor
    const text = place.source === 'binding' ? draft.binding : draft.script
    if (place.source === 'binding') setBindingOpen(true)
    const at = offsets(text, place.line, place.column, place.endLine, place.endColumn)
    if (at) setTimeout(() => editor.current?.focusAt(at.from, at.to), 0)
  }

  const isDocumentsOwn = example !== undefined && draft.script === example.script && draft.binding === (example.binding ?? '')

  return (
    <Box sx={{ display: 'flex', height: '100vh' }}>
      <AppBar position="fixed" elevation={0} sx={{ zIndex: (t) => t.zIndex.drawer + 1 }}>
        <Toolbar variant="dense" sx={{ gap: 2 }}>
          <Lockup on={dark ? 'dark' : 'light'} product="showcase" />
          <Box sx={{ flexGrow: 1 }} />
          <Tooltip title="Scripts run with no restrictions: they can run programs, use files and reach the network. Run the showcase on your own machine only.">
            <Chip icon={<ShieldOutlinedIcon />} label="Local only" size="small" color="primary" variant="outlined" />
          </Tooltip>
          <ModeToggle />
        </Toolbar>
      </AppBar>

      <Drawer
        variant="permanent"
        sx={{ width: DRAWER_WIDTH, flexShrink: 0, '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' } }}
      >
        <Toolbar variant="dense" />
        {catalogue ? (
          <Navigation catalogue={catalogue} selected={selected} onSelect={select} outcomes={outcomes} />
        ) : (
          <Box sx={{ p: 2 }}>{loadError ? <Alert severity="error">{loadError}</Alert> : <CircularProgress size={24} />}</Box>
        )}
      </Drawer>

      <Box component="main" sx={{ flexGrow: 1, overflowY: 'auto', minWidth: 0 }}>
        <Toolbar variant="dense" />
        <Box sx={{ p: 3, maxWidth: 1200 }}>
          {located ? (
            <Box sx={{ mb: 2 }}>
              <Breadcrumbs sx={{ fontSize: 14 }}>
                <span>{located.group.title}</span>
                {located.group.documents.length > 1 && <span>{located.document.title}</span>}
                <span>{located.section.title}</span>
              </Breadcrumbs>
              {located.example.title && (
                <Typography variant="h5" component="h1" sx={{ mt: 0.5 }}>
                  {located.example.title}
                </Typography>
              )}
              {located.example.intro && (
                <Box sx={{ color: 'text.secondary', '& p': { my: 0.5 }, '& code': { fontFamily: MONO, fontSize: '0.9em' } }}>
                  <Markdown>{located.example.intro}</Markdown>
                </Box>
              )}
              <Typography variant="caption" color="text.secondary">
                docs/{located.document.path}, line {located.example.line}
              </Typography>
            </Box>
          ) : selected === SCRATCH ? (
            <Box sx={{ mb: 2 }}>
              <Typography variant="h6">Scratch pad</Typography>
              <Typography variant="body2" color="text.secondary">
                Type any Universel script. It is kept in this browser. The examples on the left are there to start from.
              </Typography>
            </Box>
          ) : catalogue ? (
            <Alert severity="warning" sx={{ mb: 2 }}>
              There is no example {selected}. <Link href="#/scratch">Go to the scratch pad</Link>.
            </Alert>
          ) : null}

          <Typography variant="overline" color="text.secondary">
            Script
          </Typography>
          <CodeEditor
            ref={scriptEditor}
            value={draft.script}
            onChange={(script) => update({ script })}
            onRun={runDraft}
            marks={scriptMarks}
            ariaLabel="Script"
            placeholder="Type a Universel script, then Ctrl+Enter"
          />

          <Box sx={{ mt: 1 }}>
            <Button
              size="small"
              color="inherit"
              onClick={() => setBindingOpen(!bindingOpen)}
              startIcon={bindingOpen ? <ExpandMoreIcon /> : <ChevronRightIcon />}
              sx={{ textTransform: 'none' }}
            >
              Binding
              {!bindingOpen && draft.binding.trim() && (
                <Box component="span" sx={{ ml: 1, fontFamily: MONO, color: 'text.secondary', maxWidth: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {draft.binding.trim()}
                </Box>
              )}
            </Button>
            <Collapse in={bindingOpen}>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                Any Universel expression; its value is bound to the script, and at the top level{' '}
                <Box component="code" sx={{ fontFamily: MONO }}>.</Box> is that value. A map's keys become the script's names, such
                as <Box component="code" sx={{ fontFamily: MONO }}>{"{'v': 5, 'names': ['Ann', 'Cy']}"}</Box>; for any other value (a
                list, a set, a string, a number, an object) its properties and methods do. With{' '}
                <Box component="code" sx={{ fontFamily: MONO }}>[10, 20, 30]</Box> the script can say{' '}
                <Box component="code" sx={{ fontFamily: MONO }}>size()</Box> or{' '}
                <Box component="code" sx={{ fontFamily: MONO }}>{'.[. > 15]\\#[]'}</Box>.
              </Typography>
              <CodeEditor
                ref={bindingEditor}
                value={draft.binding}
                onChange={(binding) => update({ binding })}
                onRun={runDraft}
                marks={bindingMarks}
                ariaLabel="Binding"
                placeholder="{'v': 5}   or [10, 20, 30], 'text', 42, ..."
                minHeight={40}
                maxHeight="25vh"
              />
            </Collapse>
          </Box>

          <Stack direction="row" spacing={1} sx={{ my: 2, alignItems: 'center' }}>
            <Button variant="contained" color="secondary" startIcon={<PlayArrowIcon />} onClick={runDraft}>
              Run
            </Button>
            {running ? (
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', color: 'primary.main' }}>
                <RunningNodes />
                <Typography variant="caption" color="text.secondary">
                  Running
                </Typography>
              </Stack>
            ) : (
              <Typography variant="caption" color="text.secondary">
                Ctrl+Enter
              </Typography>
            )}
            {example && (
              <Button
                startIcon={<RestartAltIcon />}
                disabled={isDocumentsOwn}
                onClick={() => {
                  const original = { script: example.script, binding: example.binding ?? '' }
                  setDraft(original)
                  void run(original, example.timeoutMs, example)
                }}
              >
                Reset to example
              </Button>
            )}
            {example && (
              <Button startIcon={<EditNoteIcon />} onClick={toScratch}>
                Open in scratch pad
              </Button>
            )}
          </Stack>

          {runError && <Alert severity="error" sx={{ mb: 2 }}>{runError}</Alert>}

          {!evaluation && !running && !runError && (
            <Paper variant="outlined" sx={{ position: 'relative', overflow: 'hidden', minHeight: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', bgcolor: 'background.default' }}>
              <ContourBackdrop />
              <Box sx={{ position: 'relative', textAlign: 'center', px: 3 }}>
                <Typography variant="h6">Pick an example, or write a script</Typography>
                <Typography variant="body2" color="text.secondary">
                  The examples on the left come from Universel's documents. Press Run, or Ctrl+Enter, to see what a script gives.
                </Typography>
              </Box>
            </Paper>
          )}

          {evaluation && ran && (
            <Paper variant="outlined" sx={{ p: 2, opacity: running ? 0.6 : 1 }}>
              <ResultPanel
                evaluation={evaluation}
                script={ran.script}
                binding={ran.binding}
                expected={isDocumentsOwn && ran.script === example?.script ? example.expected : null}
                onGoTo={goTo}
              />
            </Paper>
          )}

          <SmallPrint />
        </Box>
      </Box>
    </Box>
  )
}

const ISSUES = 'https://github.com/orthodox-engineering/universel-showcase/issues'

/** Feedback, and the copyright, at the foot of the page. */
function SmallPrint() {
  return (
    <Box component="footer" sx={{ mt: 6, pt: 2, borderTop: 1, borderColor: 'divider' }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        <Box component="strong" sx={{ color: 'text.primary' }}>
          Universel is in its feedback stage.
        </Box>{' '}
        All feedback is welcome: <Link href={ISSUES} target="_blank" rel="noopener">tell us what you think</Link>. It will
        shortly be available for use in your own applications.
      </Typography>
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary', lineHeight: 1.6, display: 'block' }}>
        © 2026 Orthodox Group Limited. All rights reserved. No part of the Universel Showcase, or the Universel name and
        brand, may be copied or reproduced without the express written consent of Orthodox Group Limited.
      </Typography>
    </Box>
  )
}

/** Dark (the default) or light. */
function ModeToggle() {
  const { mode, systemMode, setMode } = useColorScheme()
  const current = mode === 'system' ? systemMode : mode
  const dark = current !== 'light'
  return (
    <Tooltip title={dark ? 'Light mode' : 'Dark mode'}>
      <IconButton size="small" color="inherit" onClick={() => setMode(dark ? 'light' : 'dark')} aria-label={dark ? 'Light mode' : 'Dark mode'}>
        {dark ? <LightModeOutlinedIcon fontSize="small" /> : <DarkModeOutlinedIcon fontSize="small" />}
      </IconButton>
    </Tooltip>
  )
}
