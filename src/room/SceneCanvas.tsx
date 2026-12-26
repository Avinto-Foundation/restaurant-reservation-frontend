import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { Scene } from './builder'
import { createProjector, type Camera, type Vec3 } from './camera'
import { drawScene } from './draw'
import './room.css'

export interface Marker {
  id: string
  /** Where the label floats in the room, in metres. */
  at: Vec3
  content: ReactNode
}

interface Props {
  scene: Scene
  camera: Camera
  /** Describes the picture for screen readers. Leave out if decorative. */
  label?: string
  markers?: Marker[]
}

/** Draws a scene so that it always fills its parent box. */
export function SceneCanvas({ scene, camera, label, markers = [] }: Props) {
  const boxRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0, density: 1 })

  // Measure the box now and whenever it changes. Browser zoom changes the
  // pixel density without changing the box, so we listen for resize too.
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const measure = () => {
      const next = {
        width: box.clientWidth,
        height: box.clientHeight,
        density: window.devicePixelRatio,
      }
      setSize((old) =>
        old.width === next.width &&
        old.height === next.height &&
        old.density === next.density
          ? old
          : next,
      )
    }
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [])

  useEffect(() => {
    if (canvasRef.current) {
      drawScene(canvasRef.current, scene, camera, size.width, size.height)
    }
  }, [scene, camera, size])

  const { toView, toScreen } = createProjector(camera, size.width, size.height)

  return (
    <div className="scene" ref={boxRef}>
      <canvas
        ref={canvasRef}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
      />
      {size.width > 0 &&
        markers.map((marker) => {
          const [left, top] = toScreen(toView(marker.at))
          return (
            <div key={marker.id} className="scene-marker" style={{ left, top }}>
              {marker.content}
            </div>
          )
        })}
    </div>
  )
}
