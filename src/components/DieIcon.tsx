import type { ReactNode } from 'react'
import type { DieDef, DieTheme, PolyShape } from '../dice/types'
import { POLYHEDRA } from '../dice/polyhedra'
import { drawPoly } from '../dice/renderPoly'
import { chain, deg, restRotation, rotX, rotY } from '../lib/vec'

const iconCache = new Map<string, string>()

/** Render a small shaded 3D picture of a polyhedral die once and reuse it as an image. */
function polyIconUrl(shape: PolyShape, theme: DieTheme, size: number): string {
  const key = `${shape}|${theme.mid}|${size}`
  const cached = iconCache.get(key)
  if (cached !== undefined) return cached
  const canvas = document.createElement('canvas')
  const dpr = Math.min(window.devicePixelRatio || 1, 3)
  canvas.width = Math.round(size * dpr)
  canvas.height = Math.round(size * dpr)
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const poly = POLYHEDRA[shape]
  const { top, back } = poly.rest(poly.values)
  drawPoly(ctx, {
    poly,
    matrix: chain(rotX(deg(-38)), rotY(deg(18)), restRotation(top, back)),
    theme,
    size: size * 0.84,
    pad: size * 0.08,
    dpr,
    text: null,
    highlight: null,
    emphasis: 0,
  })
  const url = canvas.toDataURL('image/png')
  iconCache.set(key, url)
  return url
}

/** Small picture of a die for the picker and history. */
export function DieIcon({ def, size }: { def: DieDef; size: number }): ReactNode {
  const { theme } = def
  switch (def.shape) {
    case 'pips':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <rect x="4" y="4" width="32" height="32" rx="8" fill={theme.light} stroke={theme.dark} strokeWidth="1.5" />
          {[
            [12, 12],
            [28, 12],
            [20, 20],
            [12, 28],
            [28, 28],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="3.2" fill={theme.ink} />
          ))}
        </svg>
      )
    case 'fate':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <rect x="4" y="4" width="32" height="32" rx="8" fill={theme.mid} stroke={theme.dark} strokeWidth="1.5" />
          <path d="M20 12v16M12 20h16" stroke={theme.ink} strokeWidth="4.5" strokeLinecap="round" />
        </svg>
      )
    case 'coin':
      return (
        <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
          <circle cx="20" cy="20" r="16" fill={theme.mid} stroke={theme.dark} strokeWidth="1.5" />
          <circle cx="20" cy="20" r="12" fill="none" stroke={theme.light} strokeWidth="1.5" />
          <text x="20" y="21" textAnchor="middle" dominantBaseline="central" fontSize="14" fontWeight="900" fill={theme.dark}>
            H
          </text>
        </svg>
      )
    default:
      return (
        <img src={polyIconUrl(def.shape, theme, size)} width={size} height={size} alt="" draggable={false} />
      )
  }
}
