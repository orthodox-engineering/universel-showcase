import { memo, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  Box,
  Collapse,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material'
import EditNoteIcon from '@mui/icons-material/EditNote'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import SearchIcon from '@mui/icons-material/Search'
import CheckCircleIcon from '@mui/icons-material/CheckCircle'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import CancelIcon from '@mui/icons-material/Cancel'
import type { ExampleOutcome } from '../result/match'
import type { Catalogue, CatalogueDocument, Section } from '../api'
import { count, filter, label } from '../catalogue'

export const SCRATCH = 'scratch'

const MONO = '"JetBrains Mono", "Fira Code", Menlo, Consolas, monospace'

interface Props {
  catalogue: Catalogue
  selected: string
  onSelect(id: string): void
  /** How the examples run in this visit came out. */
  outcomes: Map<string, ExampleOutcome>
}

const OUTCOME_ICONS: Record<ExampleOutcome, { icon: typeof CheckCircleIcon; colour: 'success' | 'warning' | 'error'; title: string }> = {
  ok: { icon: CheckCircleIcon, colour: 'success', title: 'As the document says' },
  warnings: { icon: WarningAmberIcon, colour: 'warning', title: 'As the document says, with warnings' },
  mismatch: { icon: CancelIcon, colour: 'error', title: 'Not what the document says' },
}

/**
 * The left-hand navigation (docs/design.md, The screen): the scratch pad, then each group of documents (the cheat
 * sheet, the user guide, ...), their sections and their examples. A search filters the examples.
 */
export const Navigation = memo(function Navigation({ catalogue, selected, onSelect, outcomes }: Props) {
  const [search, setSearch] = useState('')
  const shown = useMemo(() => filter(catalogue, search), [catalogue, search])
  const searching = search.trim().length > 0
  const total = useMemo(() => count(catalogue), [catalogue])

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ p: 1.5, pb: 1 }}>
        <TextField
          size="small"
          fullWidth
          placeholder={`Search ${total} examples`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>
      <Box sx={{ overflowY: 'auto', flexGrow: 1 }}>
        <List dense disablePadding>
          <ListItemButton selected={selected === SCRATCH} onClick={() => onSelect(SCRATCH)}>
            <ListItemIcon sx={{ minWidth: 34 }}>
              <EditNoteIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText primary="Scratch pad" secondary="Your own scripts" />
          </ListItemButton>
          {shown.groups.map((group) => (
            <Folder
              key={group.id}
              title={group.title}
              level={0}
              forceOpen={searching}
              initiallyOpen={selected.startsWith(`${group.id}/`) || selected === group.id}
            >
              {group.documents.length === 1 && group.documents[0]
                ? sections(group.documents[0], 1, searching, selected, onSelect, outcomes)
                : group.documents.map((document) => (
                    <Folder
                      key={document.id}
                      title={document.title}
                      level={1}
                      forceOpen={searching}
                      initiallyOpen={selected.startsWith(`${document.id}/`)}
                    >
                      {sections(document, 2, searching, selected, onSelect, outcomes)}
                    </Folder>
                  ))}
            </Folder>
          ))}
          {searching && !shown.groups.length && (
            <Typography variant="body2" color="text.secondary" sx={{ p: 2 }}>
              No examples match.
            </Typography>
          )}
        </List>
      </Box>
    </Box>
  )
})

function sections(
  document: CatalogueDocument,
  level: number,
  searching: boolean,
  selected: string,
  onSelect: (id: string) => void,
  outcomes: Map<string, ExampleOutcome>,
) {
  return document.sections.map((section, i) => (
    <Folder
      key={i}
      title={section.title}
      level={level}
      forceOpen={searching}
      initiallyOpen={section.examples.some((e) => e.id === selected)}
    >
      <Examples section={section} level={level + 1} selected={selected} onSelect={onSelect} outcomes={outcomes} />
    </Folder>
  ))
}

function Examples({
  section,
  level,
  selected,
  onSelect,
  outcomes,
}: {
  section: Section
  level: number
  selected: string
  onSelect(id: string): void
  outcomes: Map<string, ExampleOutcome>
}) {
  return (
    <>
      {section.examples.map((example) => (
        <ListItemButton
          key={example.id}
          selected={example.id === selected}
          onClick={() => onSelect(example.id)}
          sx={{ pl: 2 + level * 1.5, py: 0.25 }}
          ref={(el) => {
            if (el && example.id === selected) el.scrollIntoView({ block: 'nearest' })
          }}
        >
          <ListItemText
            primary={label(example)}
            slotProps={{ primary: { noWrap: true, sx: example.title ? { fontSize: 13.5 } : { fontFamily: MONO, fontSize: 12.5 } } }}
            title={example.script}
          />
          <OutcomeIcon outcome={outcomes.get(example.id)} />
        </ListItemButton>
      ))}
    </>
  )
}

function Folder({
  title,
  level,
  forceOpen,
  initiallyOpen,
  children,
}: {
  title: string
  level: number
  forceOpen: boolean
  initiallyOpen: boolean
  children: ReactNode
}) {
  const [open, setOpen] = useState(initiallyOpen)
  // Opened when the selection moves inside it (a link, the address bar).
  useEffect(() => {
    if (initiallyOpen) setOpen(true)
  }, [initiallyOpen])
  const isOpen = forceOpen || open
  return (
    <>
      <ListItemButton onClick={() => setOpen(!isOpen)} sx={{ pl: 2 + level * 1.5 }}>
        <ListItemText
          primary={title}
          slotProps={{ primary: { noWrap: true, sx: { fontWeight: level === 0 ? 700 : level === 1 ? 600 : 500, fontSize: level === 0 ? 14.5 : 13.5 } } }}
        />
        {isOpen ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
      </ListItemButton>
      <Collapse in={isOpen} unmountOnExit>
        <List dense disablePadding>
          {children}
        </List>
      </Collapse>
    </>
  )
}

function OutcomeIcon({ outcome }: { outcome: ExampleOutcome | undefined }) {
  if (!outcome) return null
  const { icon: Icon, colour, title } = OUTCOME_ICONS[outcome]
  return (
    <Tooltip title={title}>
      <Icon sx={{ fontSize: 15, ml: 1, color: `${colour}.main`, flexShrink: 0 }} />
    </Tooltip>
  )
}
