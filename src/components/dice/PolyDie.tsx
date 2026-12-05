import { useEffect, useRef, type ReactNode } from 'react'
import { hash } from '../../lib/random'
import { chain, deg, normalize, restRotation, rotAxis, rotX, rotY, type Mat3, type Vec3 } from '../../lib/vec'
import { POLYHEDRA } from '../../dice/polyhedra'
import { drawPoly } from '../../dice/renderPoly'
import { IMPACT_MS, ROLL_MS } from '../../dice/timing'
import type { PolyShape } from '../../dice/types'
import type { DieBodyProps } from './types'

/** How far we look down onto the table. The rolled number is on the face (or corner) pointing up. */
const VIEW = rotX(deg(-50))

/** Random unit vector, derived from a hash so it is stable during render. */
function axisFrom(h: number): Vec3 {
  const a = ((h & 0xffff) / 0xffff) * Math.PI * 2
  const z = (((h >>> 16) & 0xffff) / 0xffff) * 2 - 1
  const r = Math.sqrt(1 - z * z)
  return [r * Math.cos(a), r * Math.sin(a), z]
}

export function PolyDie(props: DieBodyProps & { readonly shape: PolyShape }): ReactNode {
  const { def, face, index, rollId, rolling, size, delayMs, shape } = props
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const poly = POLYHEDRA[shape]
  const pad = Math.round(size * 0.2)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return

    const dpr = Math.min(window.devicePixelRatio || 1, 3)
    const full = size + pad * 2
    const px = Math.round(full * dpr)
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px
      canvas.height = px
    }

    // A d100 is drawn as a d10: the face that ends up on top shows the full result.
    const percentile = def.faces > poly.values
    const value = percentile ? ((face - 1) % poly.values) + 1 : face
    const text = percentile
      ? (v: number): string => (v === value ? String(face) : `${v % 10}0`)
      : (v: number): string => def.display(v)

    const h = hash(rollId, index, def.faces, 31)
    const { top, back } = poly.rest(value)
    const yaw = rotY(deg((h % 41) - 20))
    const final = chain(yaw, restRotation(top, back))

    // Tumble: two spins around random axes that slow down until the die hits the table.
    const axisA = axisFrom(hash(h, 1))
    const axisB = axisFrom(hash(h, 2))
    const turnsA = Math.PI * 2 * (1.6 + ((h >>> 5) % 100) / 100)
    const turnsB = Math.PI * 2 * (0.5 + ((h >>> 12) % 100) / 200)
    const wobbleAxis = normalize([((h >>> 3) % 7) - 3, 0, 3])

    const pose = (t: number): Mat3 => {
      const p = Math.min(1, Math.max(0, t / IMPACT_MS))
      const left = Math.pow(1 - p, 3)
      // A little rock back and forth after landing.
      const q = Math.min(1, Math.max(0, (t - IMPACT_MS) / (ROLL_MS - IMPACT_MS)))
      const wobble = 0.22 * Math.sin(q * Math.PI * 2.2) * (1 - q) * (1 - q)
      return chain(VIEW, rotAxis(wobbleAxis, wobble), final, rotAxis(axisA, turnsA * left), rotAxis(axisB, turnsB * left))
    }

    const draw = (t: number): void => {
      const emphasis = rollId === 0 ? 0 : Math.min(1, Math.max(0, (t - IMPACT_MS) / 300))
      drawPoly(ctx, {
        poly,
        matrix: pose(t),
        theme: def.theme,
        size,
        pad,
        dpr,
        text,
        highlight: value,
        emphasis,
      })
    }

    if (!rolling) {
      draw(Number.POSITIVE_INFINITY)
      return
    }

    const start = performance.now()
    let frame = 0
    const tick = (now: number): void => {
      const t = now - start - delayMs
      draw(t)
      if (t < ROLL_MS) frame = requestAnimationFrame(tick)
    }
    tick(start)
    return () => cancelAnimationFrame(frame)
  }, [def, face, index, rollId, rolling, size, delayMs, poly, pad])

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none absolute"
      style={{ left: -pad, top: -pad, width: size + pad * 2, height: size + pad * 2 }}
    />
  )
}
