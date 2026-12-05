import type { DieTheme } from './types'
import type { Polyhedron } from './polyhedra'
import { add, apply, cross, dot, normalize, scale, sub, type Mat3, type Vec3 } from '../lib/vec'

export interface DrawPolyOptions {
  readonly poly: Polyhedron
  /** Rotation from the die's own coordinates to the screen (x right, y down, z toward the viewer). */
  readonly matrix: Mat3
  readonly theme: DieTheme
  /** Size of the die's box in CSS pixels. */
  readonly size: number
  /** Extra room around the box on the canvas, in CSS pixels. */
  readonly pad: number
  readonly dpr: number
  /** Text for each value, or null to draw no numbers. */
  readonly text: ((value: number) => string) | null
  /** Value to make stand out (the rolled result). */
  readonly highlight: number | null
  /** 0..1, how strongly the highlighted value stands out. */
  readonly emphasis: number
}

/** Camera distance in die radii. Smaller means stronger perspective. */
const CAMERA = 5
const EYE: Vec3 = [0, 0, CAMERA]
const LIGHT = normalize([-0.45, -1, 0.7])
const HALF = normalize(add(LIGHT, [0, 0, 1]))
const FONT = "ui-rounded, 'SF Pro Rounded', 'Nunito', system-ui, sans-serif"

type Rgb = readonly [number, number, number]

const rgbCache = new Map<string, Rgb>()
function parseHex(hex: string): Rgb {
  const cached = rgbCache.get(hex)
  if (cached) return cached
  const h = hex.replace('#', '')
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h
  const n = Number.parseInt(full.slice(0, 6), 16)
  const rgb: Rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  rgbCache.set(hex, rgb)
  return rgb
}

const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]
const css = (c: Rgb, alpha = 1): string =>
  `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${alpha.toFixed(3)})`

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x))
const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}

/** Colour of a face lit at `t` (0 = in shadow, 1 = facing the light). */
function shade(theme: DieTheme, t: number): Rgb {
  const dark = parseHex(theme.dark)
  const mid = parseHex(theme.mid)
  const light = parseHex(theme.light)
  return t < 0.55 ? mixRgb(dark, mid, t / 0.55) : mixRgb(mid, light, ((t - 0.55) / 0.45) * 0.75)
}

/** Draw a polyhedral die with flat-shaded faces and numbers printed on them. */
export function drawPoly(ctx: CanvasRenderingContext2D, o: DrawPolyOptions): void {
  const { poly, matrix, theme, size, pad, dpr } = o
  const full = size + pad * 2
  const cx = full / 2
  const cy = full / 2
  const radius = size * 0.54

  const project = (v: Vec3): readonly [number, number] => {
    const s = CAMERA / (CAMERA - v[2])
    return [cx + v[0] * radius * s, cy + v[1] * radius * s]
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  const world = poly.vertices.map((v) => apply(matrix, v))
  const screen = world.map(project)

  const visible = poly.faces.flatMap((face) => {
    const normal = apply(matrix, face.normal)
    const center = apply(matrix, face.center)
    const toEye = normalize(sub(EYE, center))
    const facing = dot(normal, toEye)
    return facing > 1e-3 ? [{ face, normal, facing }] : []
  })

  const tracePath = (verts: readonly number[]): void => {
    ctx.beginPath()
    verts.forEach((i, k) => {
      const p = screen[i]
      if (!p) return
      if (k === 0) ctx.moveTo(p[0], p[1])
      else ctx.lineTo(p[0], p[1])
    })
    ctx.closePath()
  }

  // Rounded silhouette: a thick round-jointed stroke behind the faces softens the corners like a real die.
  const edgeColor = shade(theme, 0.25)
  ctx.strokeStyle = css(edgeColor)
  ctx.fillStyle = css(edgeColor)
  ctx.lineWidth = size * 0.045
  for (const { face } of visible) {
    tracePath(face.verts)
    ctx.fill()
    ctx.stroke()
  }

  for (const { face, normal } of visible) {
    const diffuse = Math.max(0, dot(normal, LIGHT))
    const spec = Math.pow(Math.max(0, dot(normal, HALF)), 40)
    const base = shade(theme, 0.12 + diffuse * 0.88)

    // Each face gets a slight vertical gradient so it reads as a polished, slightly curved surface.
    const ys = face.verts.map((i) => screen[i]?.[1] ?? cy)
    const top = Math.min(...ys)
    const bottom = Math.max(...ys)
    const grad = ctx.createLinearGradient(0, top, 0, bottom + 0.01)
    grad.addColorStop(0, css(mixRgb(base, [255, 255, 255], 0.1)))
    grad.addColorStop(1, css(mixRgb(base, [0, 0, 0], 0.12)))
    tracePath(face.verts)
    ctx.fillStyle = grad
    ctx.fill()

    if (spec > 0.01) {
      ctx.fillStyle = `rgba(255,255,255,${(spec * 0.5).toFixed(3)})`
      ctx.fill()
    }

    // Bevel highlight along the edges.
    ctx.strokeStyle = `rgba(255,255,255,${(0.12 + diffuse * 0.22).toFixed(3)})`
    ctx.lineWidth = Math.max(0.75, size * 0.008)
    ctx.stroke()
  }

  if (o.text) drawLabels(ctx, o, visible, project)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
}

function drawLabels(
  ctx: CanvasRenderingContext2D,
  o: DrawPolyOptions,
  visible: readonly { readonly face: Polyhedron['faces'][number]; readonly normal: Vec3; readonly facing: number }[],
  project: (v: Vec3) => readonly [number, number],
): void {
  const { poly, matrix, theme, dpr, highlight, emphasis } = o
  const text = o.text
  if (!text) return
  const eps = 0.01
  ctx.font = `900 100px ${FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'
  ctx.lineJoin = 'round'
  const ink = theme.ink
  const outline = css(parseHex(theme.dark), 0.9)

  for (const { face, normal, facing } of visible) {
    const visibility = smoothstep(0.08, 0.45, facing)
    if (visibility <= 0) continue
    for (const label of face.labels) {
      const str = text(label.value)
      if (str.trim() === '') continue
      const isResult = highlight !== null && label.value === highlight
      const alpha = visibility * (isResult ? 1 : 1 - 0.35 * emphasis)
      const lenScale = str.length >= 3 ? 0.62 : str.length === 2 ? 0.8 : 1
      const k = (poly.fontSize * lenScale) / 100

      const anchor = apply(matrix, label.anchor)
      const up = normalize(apply(matrix, label.up))
      const right = cross(normal, up)
      const p = project(anchor)
      const pr = project(add(anchor, scale(right, eps)))
      const pu = project(add(anchor, scale(up, eps)))
      const rx = (pr[0] - p[0]) / eps
      const ry = (pr[1] - p[1]) / eps
      const ux = (pu[0] - p[0]) / eps
      const uy = (pu[1] - p[1]) / eps
      ctx.setTransform(dpr * rx * k, dpr * ry * k, -dpr * ux * k, -dpr * uy * k, dpr * p[0], dpr * p[1])

      ctx.globalAlpha = alpha
      ctx.shadowColor = isResult && emphasis > 0 ? theme.glow : 'transparent'
      ctx.shadowBlur = isResult ? 14 * dpr * emphasis : 0
      ctx.strokeStyle = outline
      ctx.lineWidth = 12
      ctx.strokeText(str, 0, 36)
      ctx.shadowBlur = 0
      ctx.fillStyle = ink
      ctx.fillText(str, 0, 36)
      // 6 and 9 are underlined so they can't be confused.
      if (str === '6' || str === '9') {
        ctx.strokeRect(-20, 50, 40, 6)
        ctx.fillRect(-20, 50, 40, 6)
      }
    }
  }
  ctx.globalAlpha = 1
  ctx.shadowBlur = 0
  ctx.shadowColor = 'transparent'
}

