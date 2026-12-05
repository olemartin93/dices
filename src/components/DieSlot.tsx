import { useLayoutEffect, useRef, type ReactNode } from 'react'
import type { DieDef } from '../dice/types'
import { DieBody } from './dice/DieBody'

export interface Point {
  readonly x: number
  readonly y: number
}

interface DieSlotProps {
  readonly def: DieDef
  readonly face: number
  readonly index: number
  readonly rollId: number
  readonly rolling: boolean
  readonly landed: boolean
  readonly origin: Point | null
  readonly size: number
  readonly delayMs: number
  readonly slotRef: (index: number, el: HTMLDivElement | null) => void
}

/** Positions one die and throws it from the tap point to its resting place. */
export function DieSlot({ def, face, index, rollId, rolling, landed, origin, size, delayMs, slotRef }: DieSlotProps): ReactNode {
  const slot = useRef<HTMLDivElement | null>(null)
  const tosser = useRef<HTMLDivElement | null>(null)

  useLayoutEffect(() => {
    slotRef(index, slot.current)
    return () => slotRef(index, null)
  }, [index, slotRef])

  // Measure the (untransformed) slot so the die flies in from where the finger touched.
  useLayoutEffect(() => {
    const s = slot.current
    const t = tosser.current
    if (!rolling || !s || !t) return
    const rect = s.getBoundingClientRect()
    const from = origin ?? { x: rect.left + rect.width / 2, y: window.innerHeight }
    t.style.setProperty('--from-x', `${from.x - (rect.left + rect.width / 2)}px`)
    t.style.setProperty('--from-y', `${from.y - (rect.top + rect.height / 2)}px`)
  }, [rolling, rollId, origin])

  const sparkle = landed && def.isMaxFace(face)
  const glow = def.theme.glow

  // No CSS `filter` here: on iOS Safari a filter on top of 3D-transformed content draws a dark rectangle
  // behind the die while it moves. Shadows and glows are plain gradients instead.
  return (
    <div ref={slot} className="relative" style={{ width: size, height: size }}>
      <div
        className={`absolute -bottom-[16%] left-[6%] h-[24%] w-[88%] rounded-[50%] ${rolling ? 'animate-shadow' : 'opacity-60'}`}
        style={{
          animationDelay: `${delayMs}ms`,
          background: 'radial-gradient(closest-side, rgba(0,0,0,0.95), rgba(0,0,0,0.5) 55%, transparent)',
        }}
      />
      <div
        ref={tosser}
        className={`relative size-full ${rolling ? 'animate-toss' : ''}`}
        style={{ animationDelay: `${delayMs}ms` }}
      >
        {sparkle && (
          <div
            key={`halo-${rollId}`}
            className="pointer-events-none absolute -inset-[30%] animate-halo rounded-full"
            style={{ background: `radial-gradient(closest-side, ${glow}aa, ${glow}33 55%, transparent)` }}
          />
        )}
        <DieBody def={def} face={face} index={index} rollId={rollId} rolling={rolling} size={size} delayMs={delayMs} />
      </div>
    </div>
  )
}
