import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { CssBaseline, GlobalStyles, ThemeProvider } from '@mui/material'
import './brand/fonts.css'
import { theme } from './brand/theme'
import { App } from './App'

const root = document.getElementById('root')
if (!root) throw new Error('no #root element')

createRoot(root).render(
  <StrictMode>
    <ThemeProvider theme={theme} defaultMode="dark" modeStorageKey="universel-showcase.mode">
      <CssBaseline enableColorScheme />
      {/* Code is shown exactly as written: no ligatures (JetBrains Mono would draw -> as an arrow). */}
      <GlobalStyles styles={{ body: { fontVariantLigatures: 'none', fontFeatureSettings: '"liga" 0, "calt" 0' } }} />
      <App />
    </ThemeProvider>
  </StrictMode>,
)
