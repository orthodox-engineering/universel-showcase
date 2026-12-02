import { Box, Typography } from '@mui/material'
import { brandColours as c, FONT_DISPLAY } from './theme'

/**
 * Universel's mark: the U drawn as a path down through a tree's nodes and back up (mark-on-dark.svg and
 * mark-on-light.svg, unchanged). Never recoloured, stretched or given effects.
 */
export function Mark({ size = 28, on = 'dark' }: { size?: number; on?: 'dark' | 'light' }) {
  const stroke = on === 'dark' ? c.teal : c.tealDeep
  const hole = on === 'dark' ? c.midnight : c.white
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Universel">
      <path d="M30 30 V66 a30 30 0 0 0 60 0 V30" fill="none" stroke={stroke} strokeWidth="11" strokeLinecap="round" />
      <circle cx="30" cy="30" r="10" fill={c.amber} />
      <circle cx="60" cy="96" r="8" fill={hole} stroke={stroke} strokeWidth="5" />
      <circle cx="90" cy="30" r="10" fill={stroke} />
      <circle cx="90" cy="30" r="4" fill={hole} />
    </svg>
  )
}

/**
 * The lock-up: the mark and the plain wordmark, "universel" in Space Grotesk 600, Mist on dark or Midnight on light;
 * then the product's name, apart from the wordmark so the wordmark stays plain.
 */
export function Lockup({ on, product }: { on: 'dark' | 'light'; product?: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
      <Mark size={30} on={on} />
      <Typography
        component="span"
        sx={{ fontFamily: FONT_DISPLAY, fontWeight: 600, fontSize: 24, lineHeight: 1, letterSpacing: '-0.01em', color: on === 'dark' ? c.mist : c.midnight }}
      >
        universel
      </Typography>
      {product && (
        <Typography
          component="span"
          sx={{ fontFamily: FONT_DISPLAY, fontWeight: 500, fontSize: 15, ml: 1.75, pl: 1.75, color: 'text.secondary', borderLeft: 1, borderColor: 'divider', lineHeight: 1.6 }}
        >
          {product}
        </Typography>
      )}
    </Box>
  )
}
