import { useLayoutEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { DESCENT_EVENT, TILT_EVENT, TILT_TRAVEL } from '../hooks/useStarfield'
import { currentPhase } from '../utils/skyHour'
import { drawFrame, drawMeadow } from '../utils/drawGrass'
import styles from './GrassField.module.css'

// Where the horizon sits at eye level, as a share of the screen height,
// and where the meadow canvas starts and how tall it is.
const HORIZON = 0.64
const MEADOW_TOP = 0.42
const MEADOW_HEIGHT = 0.64
// The lying-down blades are drawn on canvases covering this much of the
// screen, from the bottom.
const FRAME_HEIGHT = 0.6
// Room on each side, so a tilt of the head never shows an edge.
const BLEED = 0.06

// Far to near. `rise` is how far below its place a layer starts as the
// head touches down, and `drop` how far it falls as the visitor scrolls
// up into the sky, both in screen heights: nearer grass moves more.
const LAYERS = [
  { depth: 0, rise: 0.42, drop: 0.35 },
  { depth: 0.45, rise: 0.5, drop: 0.55 },
  { depth: 1, rise: 0.6, drop: 0.85 },
]

// Silhouette colors for the hour. `far` grass has more sky in it, `near`
// is almost black, and `rim` is the light the tips catch.
const COLORS = {
  night: { sky: [22, 20, 36], far: [30, 36, 46], near: [6, 7, 11], rim: [96, 106, 128] },
  dusk: { sky: [58, 38, 46], far: [42, 34, 38], near: [9, 7, 10], rim: [176, 122, 96] },
  predawn: { sky: [32, 38, 58], far: [30, 40, 54], near: [6, 8, 13], rim: [104, 132, 162] },
  day: { sky: [30, 26, 46], far: [34, 35, 50], near: [7, 7, 12], rim: [120, 110, 146] },
}

/**
 * The ground under the sky: at rest, the grass around the visitor's head
 * as they lie looking up; during the opening (see GrassOpening), the
 * meadow they were looking across a moment before. Scrolling leaves it
 * behind. Home page only.
 */
export default function GrassField() {
  return useLocation().pathname === '/' ? <Field /> : null
}

function Field() {
  const rootRef = useRef(null)
  const sceneRef = useRef(null)
  const meadowRef = useRef(null)
  const layerRefs = useRef([])
  const phase = currentPhase()

  useLayoutEffect(() => {
    const root = rootRef.current
    const scene = sceneRef.current
    const colors = COLORS[phase]
    let drawnW = 0
    let drawnH = 0
    let meadowStale = true
    let tilt = 0
    let settle = 1
    let roll = 0
    let descent = 0

    const prepare = (canvas, w, h) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      const ctx = canvas.getContext('2d')
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
      return ctx
    }

    const draw = () => {
      const w = root.clientWidth
      const h = root.clientHeight
      // A phone's URL bar sliding away changes the height a little on
      // every scroll; the CSS size absorbs that without a redraw.
      if (w === drawnW && Math.abs(h - drawnH) < 160) return
      drawnW = w
      drawnH = h
      meadowStale = true
      const fullW = w * (1 + BLEED * 2)
      LAYERS.forEach(({ depth }, i) => {
        const ctx = prepare(layerRefs.current[i].firstChild, fullW, h * FRAME_HEIGHT)
        if (ctx) drawFrame(ctx, fullW, h * FRAME_HEIGHT, h, depth, colors)
      })
    }

    // Only ever seen during the opening, so it isn't drawn otherwise.
    const drawScene = () => {
      meadowStale = false
      const w = drawnW * (1 + BLEED * 2)
      const h = drawnH * MEADOW_HEIGHT
      const ctx = prepare(meadowRef.current, w, h)
      if (ctx) drawMeadow(ctx, w, h, drawnH * (HORIZON - MEADOW_TOP), colors)
    }

    const place = () => {
      const h = root.clientHeight
      const up = tilt > 0.001
      if (up && meadowStale) drawScene()
      scene.style.visibility = up ? 'visible' : 'hidden'
      if (up) {
        // Sinks exactly as fast as the stars: it's the head that turns.
        scene.style.transform = `translateY(${((1 - tilt) * TILT_TRAVEL * h).toFixed(1)}px) rotate(${roll.toFixed(3)}deg)`
      }
      root.style.visibility = descent > 0.995 ? 'hidden' : 'visible'
      LAYERS.forEach(({ rise, drop }, i) => {
        const y = ((1 - settle) * rise + descent * drop) * h
        layerRefs.current[i].style.transform = `translateY(${y.toFixed(1)}px) rotate(${roll.toFixed(3)}deg)`
      })
    }

    const onTilt = (e) => {
      ;({ tilt, settle, roll } = e.detail)
      place()
    }
    const onDescent = (e) => {
      descent = e.detail.p
      place()
    }
    const onResize = () => {
      draw()
      place()
    }

    draw()
    place()
    window.addEventListener(TILT_EVENT, onTilt)
    window.addEventListener(DESCENT_EVENT, onDescent)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener(TILT_EVENT, onTilt)
      window.removeEventListener(DESCENT_EVENT, onDescent)
      window.removeEventListener('resize', onResize)
    }
  }, [phase])

  const bleed = { left: `${-BLEED * 100}%`, width: `${100 + BLEED * 200}%` }

  return (
    <div ref={rootRef} className={styles.field} data-phase={phase} aria-hidden="true">
      <div ref={sceneRef} className={styles.scene}>
        <div className={styles.skyline} style={{ bottom: `${(1 - HORIZON) * 100 - 4}%` }} />
        <canvas
          ref={meadowRef}
          className={styles.meadow}
          style={{ ...bleed, top: `${MEADOW_TOP * 100}%`, height: `${MEADOW_HEIGHT * 100}%` }}
        />
      </div>
      <div className={styles.lift} />
      {LAYERS.map(({ depth }, i) => (
        <div
          key={depth}
          ref={(el) => (layerRefs.current[i] = el)}
          className={styles.layer}
          style={{ ...bleed, height: `${FRAME_HEIGHT * 100}%` }}
        >
          <canvas className={`${styles.blades} ${styles[`sway${i}`]}`} />
        </div>
      ))}
    </div>
  )
}
