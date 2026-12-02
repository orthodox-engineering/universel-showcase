import { alpha, createTheme } from '@mui/material/styles'
import brand from './brand.json'

/**
 * The showcase's theme, from Universel's brand (brand.json, "Pathfinder", 2 Dec 2026): dark by default, with a light
 * mode. Only the brand's colours are used; where a state colour is too light to read as text on a light background,
 * the light mode uses it for icons, borders and tints, with Midnight text.
 */
const c = {
  midnight: brand.palette.midnight.hex,
  panel: brand.palette.panel.hex,
  teal: brand.palette.teal.hex,
  tealDeep: brand.palette['teal-deep'].hex,
  amber: brand.palette.amber.hex,
  mist: brand.palette.mist.hex,
  slate: brand.palette.slate.hex,
  muted: brand.palette.muted.hex,
  white: '#FFFFFF', // the light mark's own background (mark-on-light.svg)
  ...brand.semantic,
}

export const brandColours = c
export const syntaxColours = brand.syntax

export const FONT_DISPLAY = `"${brand.type.display}", "Inter", system-ui, sans-serif`
export const FONT_BODY = `"${brand.type.body}", system-ui, sans-serif`
export const FONT_CODE = `"${brand.type.code}", Menlo, Consolas, monospace`

/** A state colour: the main colour is the brand's; text on it is Midnight. */
const state = (main: string) => ({ main, contrastText: c.midnight })

export const theme = createTheme({
  cssVariables: { colorSchemeSelector: 'class' },
  defaultColorScheme: 'dark',
  colorSchemes: {
    dark: {
      palette: {
        // Signal Teal: links, focus, selection, the active example. Beacon Amber: the primary action (Run).
        primary: { main: c.teal, contrastText: c.midnight },
        secondary: { main: c.amber, contrastText: c.midnight },
        success: state(c.success),
        warning: state(c.warning),
        error: state(c.error),
        info: state(c.info),
        background: { default: c.midnight, paper: c.panel },
        text: { primary: c.mist, secondary: c.muted, disabled: c.slate },
        divider: alpha(c.mist, 0.1),
        action: { hover: alpha(c.mist, 0.06), selected: alpha(c.teal, 0.14) },
      },
    },
    light: {
      palette: {
        primary: { main: c.tealDeep, contrastText: c.white },
        secondary: { main: c.amber, contrastText: c.midnight },
        success: state(c.success),
        warning: state(c.warning),
        error: state(c.error),
        info: state(c.info),
        background: { default: c.mist, paper: c.white },
        text: { primary: c.midnight, secondary: c.slate },
        divider: alpha(c.midnight, 0.1),
        action: { hover: alpha(c.midnight, 0.05), selected: alpha(c.tealDeep, 0.12) },
      },
    },
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: FONT_BODY,
    h1: { fontFamily: FONT_DISPLAY, fontWeight: 600 },
    h2: { fontFamily: FONT_DISPLAY, fontWeight: 600 },
    h3: { fontFamily: FONT_DISPLAY, fontWeight: 600 },
    h4: { fontFamily: FONT_DISPLAY, fontWeight: 600 },
    h5: { fontFamily: FONT_DISPLAY, fontWeight: 600 },
    h6: { fontFamily: FONT_DISPLAY, fontWeight: 600 },
    overline: { fontFamily: FONT_DISPLAY, fontWeight: 600, letterSpacing: '0.12em' },
    button: { fontWeight: 600, textTransform: 'none' },
  },
  components: {
    MuiAppBar: { styleOverrides: { root: ({ theme }) => ({ backgroundColor: theme.vars.palette.background.default, backgroundImage: 'none', color: theme.vars.palette.text.primary, borderBottom: `1px solid ${theme.vars.palette.divider}` }) } },
    MuiDrawer: { styleOverrides: { paper: ({ theme }) => ({ backgroundColor: theme.vars.palette.background.default, borderRight: `1px solid ${theme.vars.palette.divider}` }) } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiChip: {
      styleOverrides: {
        root: ({ theme }) => ({
          fontWeight: 500,
          // Light mode: the state colours are too light for text, so outlined state chips keep Midnight text and show
          // their state in the border and icon.
          ...theme.applyStyles('light', {
            '&.MuiChip-colorSuccess.MuiChip-outlined, &.MuiChip-colorWarning.MuiChip-outlined, &.MuiChip-colorError.MuiChip-outlined, &.MuiChip-colorInfo.MuiChip-outlined': {
              color: theme.vars.palette.text.primary,
            },
          }),
        }),
      },
    },
    MuiTooltip: { styleOverrides: { tooltip: { backgroundColor: c.panel, color: c.mist, border: `1px solid ${alpha(c.mist, 0.12)}`, fontSize: 12.5 } } },
  },
})
