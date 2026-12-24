import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { Box } from '@mui/material'
import { EditorState } from '@codemirror/state'
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder as placeholderText,
} from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { lintGutter, setDiagnostics, type Diagnostic } from '@codemirror/lint'
import { universel } from './universel'

/** A part of the text to underline, with what is wrong there. */
export interface Mark {
  from: number
  to: number
  severity: 'error' | 'warning'
  message: string
}

export interface CodeEditorHandle {
  /** Puts the cursor at the offset, selecting up to `to` if given, and focuses the editor. */
  focusAt(from: number, to?: number): void
  focus(): void
}

interface Props {
  value: string
  onChange(value: string): void
  /** Ctrl+Enter (Cmd+Enter on a Mac). */
  onRun(): void
  marks: Mark[]
  ariaLabel: string
  placeholder?: string
  minHeight?: number
  maxHeight?: string
}

/**
 * An editor with line numbers for Universel scripts and bindings, coloured as Universel (its grammar's token classes,
 * in the brand's code colours); what is wrong is underlined, with the message on hovering.
 */
export const CodeEditor = forwardRef<CodeEditorHandle, Props>(function CodeEditor(
  { value, onChange, onRun, marks, ariaLabel, placeholder, minHeight = 120, maxHeight = '50vh' },
  ref,
) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const callbacks = useRef({ onChange, onRun })
  callbacks.current = { onChange, onRun }

  useEffect(() => {
    if (!host.current) return
    const editor = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: value,
        extensions: [
          lineNumbers(),
          highlightActiveLineGutter(),
          highlightActiveLine(),
          drawSelection(),
          history(),
          lintGutter(),
          universel(),
          EditorView.lineWrapping,
          placeholder ? placeholderText(placeholder) : [],
          keymap.of([
            { key: 'Mod-Enter', preventDefault: true, run: () => (callbacks.current.onRun(), true) },
            indentWithTab,
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) callbacks.current.onChange(update.state.doc.toString())
          }),
          EditorView.contentAttributes.of({ 'aria-label': ariaLabel }),
          EditorView.theme({
            '&': {
              fontSize: '14px',
              backgroundColor: 'var(--mui-palette-background-paper)',
              color: 'var(--mui-palette-text-primary)',
            },
            '.cm-scroller': {
              fontFamily: '"JetBrains Mono", "Fira Code", Menlo, Consolas, monospace',
              minHeight: `${minHeight}px`,
              maxHeight,
            },
            '.cm-content': { caretColor: 'var(--mui-palette-text-primary)' },
            '.cm-gutters': {
              backgroundColor: 'var(--mui-palette-action-hover)',
              color: 'var(--mui-palette-text-secondary)',
              border: 'none',
            },
            '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--mui-palette-action-hover)' },
            '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection': {
              backgroundColor: 'var(--mui-palette-action-selected) !important',
            },
            '&.cm-focused': { outline: 'none' },
            // What is wrong, in the brand's state colours: errors red, warnings amber, underlined and marked in the gutter.
            '.cm-lintRange-error, .cm-lintRange-warning': {
              backgroundImage: 'none',
              textDecorationLine: 'underline',
              textDecorationStyle: 'wavy',
              textUnderlineOffset: '3px',
              textDecorationSkipInk: 'none',
            },
            '.cm-lintRange-error': {
              textDecorationColor: 'var(--mui-palette-error-main)',
              backgroundColor: 'color-mix(in srgb, var(--mui-palette-error-main) 14%, transparent)',
            },
            '.cm-lintRange-warning': {
              textDecorationColor: 'var(--mui-palette-warning-main)',
              backgroundColor: 'color-mix(in srgb, var(--mui-palette-warning-main) 14%, transparent)',
            },
            '.cm-lint-marker': { content: 'none', width: '0.6em', height: '0.6em', verticalAlign: 'middle', display: 'inline-block' },
            '.cm-lint-marker-error': { content: 'none', borderRadius: '50%', backgroundColor: 'var(--mui-palette-error-main)' },
            '.cm-lint-marker-warning': {
              content: 'none',
              backgroundColor: 'var(--mui-palette-warning-main)',
              clipPath: 'polygon(50% 0, 100% 100%, 0 100%)',
              width: '0.7em',
            },
            '.cm-tooltip.cm-tooltip-lint, .cm-tooltip': {
              backgroundColor: 'var(--mui-palette-background-paper)',
              color: 'var(--mui-palette-text-primary)',
              border: '1px solid var(--mui-palette-divider)',
              borderRadius: '8px',
            },
            '.cm-diagnostic-error': { borderLeftColor: 'var(--mui-palette-error-main)' },
            '.cm-diagnostic-warning': { borderLeftColor: 'var(--mui-palette-warning-main)' },
          }),
        ],
      }),
    })
    view.current = editor
    return () => {
      editor.destroy()
      view.current = null
    }
    // The editor is made once; value, marks and callbacks are passed to it below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The text given from outside (an example chosen, reset): replace the editor's when it differs.
  useEffect(() => {
    const editor = view.current
    if (editor && editor.state.doc.toString() !== value) {
      editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: value } })
    }
  }, [value])

  useEffect(() => {
    const editor = view.current
    if (!editor) return
    const length = editor.state.doc.length
    const diagnostics: Diagnostic[] = marks
      .filter((m) => m.from <= length)
      .map((m) => ({ from: m.from, to: Math.min(Math.max(m.to, m.from), length), severity: m.severity, message: m.message }))
    editor.dispatch(setDiagnostics(editor.state, diagnostics))
  }, [marks, value])

  useImperativeHandle(ref, () => ({
    focusAt(from: number, to?: number) {
      const editor = view.current
      if (!editor) return
      const length = editor.state.doc.length
      editor.dispatch({
        selection: { anchor: Math.min(from, length), head: Math.min(to ?? from, length) },
        scrollIntoView: true,
      })
      editor.focus()
    },
    focus() {
      view.current?.focus()
    },
  }))

  return (
    <Box
      ref={host}
      sx={{
        border: 1,
        borderColor: 'divider',
        borderRadius: 1,
        overflow: 'hidden',
        '&:focus-within': { borderColor: 'primary.main' },
      }}
    />
  )
})
