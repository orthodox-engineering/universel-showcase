import { Box, keyframes } from '@mui/material'
import { brandColours as c } from './theme'

const pulse = keyframes`
  0%, 100% { opacity: 0.25; transform: scale(0.8); }
  40% { opacity: 1; transform: scale(1); }
`

/**
 * The mark's three nodes (the amber start, the ring, the ringed end), lit in turn: shown while a worker runs a script.
 */
export function RunningNodes({ size = 16, label = 'Running' }: { size?: number; label?: string }) {
  const node = (delay: number) => ({ animation: `${pulse} 1.2s ease-in-out ${delay}s infinite`, transformOrigin: 'center', transformBox: 'fill-box' as const })
  return (
    <Box component="svg" role="progressbar" aria-label={label} width={size * 2.4} height={size} viewBox="0 0 48 20" sx={{ display: 'block' }}>
      <Box component="circle" cx="8" cy="10" r="6" fill={c.amber} sx={node(0)} />
      <Box component="circle" cx="24" cy="10" r="5" fill="none" stroke="currentColor" strokeWidth="3" sx={node(0.2)} />
      <Box component="g" sx={node(0.4)}>
        <circle cx="40" cy="10" r="6" fill="currentColor" />
        <circle cx="40" cy="10" r="2.4" fill="var(--mui-palette-background-default)" />
      </Box>
    </Box>
  )
}

/** A closed, wavering ring around a centre: one contour line. */
function contour(cx: number, cy: number, r: number, wobble: number, phase: number): string {
  const points = 48
  let d = ''
  for (let i = 0; i <= points; i++) {
    const a = (i / points) * Math.PI * 2
    const rr = r * (1 + wobble * Math.sin(3 * a + phase) + wobble * 0.6 * Math.cos(5 * a - phase * 1.7))
    const x = cx + rr * Math.cos(a) * 1.25
    const y = cy + rr * Math.sin(a)
    d += `${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)} `
  }
  return d + 'Z'
}

const HILLS = [
  { cx: 150, cy: 70, rings: 6, phase: 0.4 },
  { cx: 670, cy: 170, rings: 6, phase: 2.1 },
]

/**
 * The brand's imagery: map contours and a dotted route joining nodes, in two colours, low contrast. For empty states
 * only, never behind the working panes.
 */
export function ContourBackdrop() {
  return (
    <Box
      component="svg"
      aria-hidden
      viewBox="0 0 800 220"
      preserveAspectRatio="xMidYMid slice"
      sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', color: 'primary.main', pointerEvents: 'none' }}
    >
      <g fill="none" stroke="currentColor" strokeWidth="1.2" opacity="0.13">
        {HILLS.flatMap((h) =>
          Array.from({ length: h.rings }, (_, i) => <path key={`${h.cx}-${i}`} d={contour(h.cx, h.cy, 18 + i * 19, 0.07 + i * 0.008, h.phase + i * 0.35)} />),
        )}
      </g>
      <g opacity="0.5">
        <path d="M60 168 C 200 150, 300 178, 420 160 S 650 150, 748 48" fill="none" stroke={c.muted} strokeWidth="2" strokeDasharray="2 9" strokeLinecap="round" />
        <circle cx="60" cy="168" r="7" fill={c.amber} />
        <circle cx="420" cy="160" r="6" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="748" cy="48" r="7" fill="currentColor" />
      </g>
    </Box>
  )
}
