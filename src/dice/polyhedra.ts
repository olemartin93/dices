import type { PolyShape } from './types'
import { cross, dot, lerp, mean, normalize, scale, sub, type Vec3 } from '../lib/vec'

/** A number printed on a face: where it sits and which way is "up" for the text. */
export interface FaceLabel {
  readonly anchor: Vec3
  readonly up: Vec3
  readonly value: number
}

export interface PolyFace {
  /** Vertex indices, ordered around the face. */
  readonly verts: readonly number[]
  readonly normal: Vec3
  readonly center: Vec3
  readonly labels: readonly FaceLabel[]
}

export interface Polyhedron {
  readonly vertices: readonly Vec3[]
  readonly faces: readonly PolyFace[]
  /** Number of distinct values (1..values). */
  readonly values: number
  /** Font size for a one-digit number, in the same units as the vertices (circumradius 1). */
  readonly fontSize: number
  /** Which direction of the die should point up (and which away from the viewer) to show `value`. */
  readonly rest: (value: number) => { readonly top: Vec3; readonly back: Vec3 }
}

const PHI = (1 + Math.sqrt(5)) / 2
const EPS = 1e-6

function vertex(vs: readonly Vec3[], i: number): Vec3 {
  const v = vs[i]
  if (v === undefined) throw new Error(`missing vertex ${i}`)
  return v
}

/** Scale so the farthest vertex is at distance 1. */
function unitize(vs: readonly Vec3[]): Vec3[] {
  const r = Math.max(...vs.map((v) => Math.hypot(...v)))
  return vs.map((v) => scale(v, 1 / r))
}

/** Sort a face's vertices around its centre and work out the outward normal. */
function makeFace(vs: readonly Vec3[], indices: readonly number[]): { verts: number[]; normal: Vec3; center: Vec3 } {
  const pts = indices.map((i) => vertex(vs, i))
  const center = mean(pts)
  const [a, b, c] = [vertex(pts, 0), vertex(pts, 1), vertex(pts, 2)]
  let normal = normalize(cross(sub(b, a), sub(c, a)))
  if (dot(normal, center) < 0) normal = scale(normal, -1)
  const e1 = normalize(sub(a, center))
  const e2 = cross(normal, e1)
  const angle = (p: Vec3): number => Math.atan2(dot(sub(p, center), e2), dot(sub(p, center), e1))
  const verts = [...indices].sort((i, j) => angle(vertex(vs, i)) - angle(vertex(vs, j)))
  return { verts, normal, center }
}

/** Keep a direction inside the face's plane. */
const inPlane = (v: Vec3, normal: Vec3): Vec3 => normalize(sub(v, scale(normal, dot(v, normal))))

/** Give each face a value so that opposite faces add up to `values + 1`, like real dice. */
function numberFaces(normals: readonly Vec3[], values: number): number[] {
  const result = normals.map(() => 0)
  let next = 1
  normals.forEach((n, i) => {
    if (result[i] !== 0) return
    const opposite = normals.findIndex((m, j) => j !== i && dot(n, m) < -1 + EPS)
    result[i] = next
    if (opposite >= 0) result[opposite] = values + 1 - next
    next++
  })
  return result
}

/** Polyhedron with one number in the middle of each face. */
function faceNumbered(
  vs: readonly Vec3[],
  faceIndices: readonly (readonly number[])[],
  fontSize: number,
  labelFor: (face: { verts: number[]; normal: Vec3; center: Vec3 }) => { anchor: Vec3; up: Vec3 },
): Polyhedron {
  const raw = faceIndices.map((idx) => makeFace(vs, idx))
  const values = numberFaces(
    raw.map((f) => f.normal),
    raw.length,
  )
  const faces: PolyFace[] = raw.map((f, i) => {
    const { anchor, up } = labelFor(f)
    return { ...f, labels: [{ anchor, up: inPlane(up, f.normal), value: values[i] ?? 0 }] }
  })
  return {
    vertices: vs,
    faces,
    values: faces.length,
    fontSize,
    rest: (value) => {
      const face = faces.find((f) => f.labels[0]?.value === value) ?? faces[0]
      if (!face) throw new Error('empty polyhedron')
      return { top: face.normal, back: face.labels[0]?.up ?? [0, 0, -1] }
    },
  }
}

/** All index triples/tuples whose vertices are pairwise `edge` apart. */
function trianglesWithEdge(vs: readonly Vec3[], edge: number): number[][] {
  const near = (i: number, j: number): boolean => Math.abs(Math.hypot(...sub(vertex(vs, i), vertex(vs, j))) - edge) < 1e-3
  const out: number[][] = []
  for (let i = 0; i < vs.length; i++)
    for (let j = i + 1; j < vs.length; j++)
      for (let k = j + 1; k < vs.length; k++) if (near(i, j) && near(j, k) && near(i, k)) out.push([i, j, k])
  return out
}

/** Numbers point toward the face's first vertex, so they end up at different angles like on a real die. */
const towardFirstVertex =
  (vs: readonly Vec3[]) =>
  (f: { verts: number[]; center: Vec3 }): { anchor: Vec3; up: Vec3 } => ({
    anchor: f.center,
    up: sub(vertex(vs, f.verts[0] ?? 0), f.center),
  })

function d4(): Polyhedron {
  const vs = unitize([
    [1, 1, 1],
    [1, -1, -1],
    [-1, 1, -1],
    [-1, -1, 1],
  ])
  // Each face shows the numbers of its three corners; the number at the top corner is the result.
  const faces: PolyFace[] = [0, 1, 2, 3].map((skip) => {
    const f = makeFace(
      vs,
      [0, 1, 2, 3].filter((i) => i !== skip),
    )
    const labels = f.verts.map(
      (i): FaceLabel => ({ anchor: lerp(f.center, vertex(vs, i), 0.5), up: sub(vertex(vs, i), f.center), value: i + 1 }),
    )
    return { ...f, labels }
  })
  return {
    vertices: vs,
    faces,
    values: 4,
    fontSize: 0.36,
    rest: (value) => {
      const top = vertex(vs, (value - 1 + 4) % 4)
      const back = vertex(vs, value % 4)
      return { top, back }
    },
  }
}

function d8(): Polyhedron {
  const vs = unitize([
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ])
  const faces: number[][] = []
  for (const x of [0, 1]) for (const y of [2, 3]) for (const z of [4, 5]) faces.push([x, y, z])
  return faceNumbered(vs, faces, 0.52, towardFirstVertex(vs))
}

function d10(): Polyhedron {
  // Pentagonal trapezohedron: two poles and two zig-zag rings of five.
  const h = 0.12
  const c36 = Math.cos(Math.PI / 5)
  const pole = (h * (1 + c36)) / (1 - c36)
  const ring = (k: number, offsetDeg: number, z: number): Vec3 => {
    const a = ((k * 72 + offsetDeg) * Math.PI) / 180
    return [Math.cos(a), Math.sin(a), z]
  }
  const raw: Vec3[] = [[0, 0, pole], [0, 0, -pole]]
  for (let k = 0; k < 5; k++) raw.push(ring(k, 0, h))
  for (let k = 0; k < 5; k++) raw.push(ring(k, 36, -h))
  const vs = unitize(raw)
  const T = 0
  const B = 1
  const up = (k: number): number => 2 + (k % 5)
  const low = (k: number): number => 7 + (k % 5)
  const faces: number[][] = []
  for (let k = 0; k < 5; k++) {
    faces.push([T, up(k), low(k), up(k + 1)])
    faces.push([B, low(k), up(k + 1), low(k + 1)])
  }
  return faceNumbered(vs, faces, 0.43, (f) => {
    // The pole is the vertex farthest from the equator; the number sits in the wide part of the kite.
    const poleIndex = f.verts.find((i) => i === T || i === B) ?? T
    const p = vertex(vs, poleIndex)
    const others = f.verts.filter((i) => i !== poleIndex)
    // The two side corners are the ones nearest the pole's height.
    const sides = [...others].sort((i, j) => Math.abs(vertex(vs, i)[2] - p[2]) - Math.abs(vertex(vs, j)[2] - p[2])).slice(0, 2)
    const wide = mean(sides.map((i) => vertex(vs, i)))
    return { anchor: lerp(wide, p, 0.24), up: sub(p, wide) }
  })
}

function d12(): Polyhedron {
  const a = 1 / PHI
  const raw: Vec3[] = []
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) raw.push([x, y, z])
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      raw.push([0, s * a, t * PHI])
      raw.push([s * a, t * PHI, 0])
      raw.push([s * PHI, 0, t * a])
    }
  const vs = unitize(raw)
  // Face normals of a dodecahedron point at the vertices of an icosahedron.
  const dirs: Vec3[] = []
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      dirs.push(normalize([s, 0, t * PHI]))
      dirs.push(normalize([t * PHI, s, 0]))
      dirs.push(normalize([0, t * PHI, s]))
    }
  const faces = dirs.map((d) => {
    const best = Math.max(...vs.map((v) => dot(v, d)))
    return vs.flatMap((v, i) => (dot(v, d) > best - 1e-4 ? [i] : []))
  })
  return faceNumbered(vs, faces, 0.52, towardFirstVertex(vs))
}

function d20(): Polyhedron {
  const raw: Vec3[] = []
  for (const s of [-1, 1])
    for (const t of [-1, 1]) {
      raw.push([0, s, t * PHI])
      raw.push([s, t * PHI, 0])
      raw.push([t * PHI, 0, s])
    }
  const faces = trianglesWithEdge(raw, 2)
  const vs = unitize(raw)
  return faceNumbered(vs, faces, 0.38, towardFirstVertex(vs))
}

export const POLYHEDRA: Readonly<Record<PolyShape, Polyhedron>> = {
  d4: d4(),
  d8: d8(),
  d10: d10(),
  d12: d12(),
  d20: d20(),
}
