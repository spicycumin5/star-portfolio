import { useEffect, useLayoutEffect, useRef } from 'react'
import { DESCENT_EVENT, SKY_CAMERA_EVENT } from '../hooks/useStarfield'
import { currentPhase } from '../utils/skyHour'
import styles from './SkyAmbience.module.css'

// The band is painted once at this size and scaled up by CSS: it has no
// fine detail to lose, and nothing is redrawn after that.
const TEX_W = 480
const TEX_H = 300

// How much of the sky camera's movement the haze copies. Less than the
// background stars' BG_FOLLOW (0.12), so it reads as farther away. Capped
// so the layer's oversized edges never come into view.
const FOLLOW = 0.04
const MAX_SHIFT = 60
const DESCENT_ZOOM = 0.05

const CREAM = [237, 229, 208]
const ROSE = [210, 136, 161]
const VIOLET = [177, 151, 216]

function hash(x, y, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 974634777)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function valueNoise(x, y, seed) {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const top = hash(x0, y0, seed) * (1 - sx) + hash(x0 + 1, y0, seed) * sx
  const bottom = hash(x0, y0 + 1, seed) * (1 - sx) + hash(x0 + 1, y0 + 1, seed) * sx
  return top * (1 - sy) + bottom * sy
}

// Layered noise, 0–1 and centered near 0.5.
function fbm(x, y, seed, octaves) {
  let sum = 0
  let amp = 0.5
  let total = 0
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x, y, seed + i) * amp
    total += amp
    amp *= 0.5
    x *= 2.03
    y *= 2.03
  }
  return sum / total
}

const smoothstep = (a, b, v) => {
  const t = Math.min(Math.max((v - a) / (b - a), 0), 1)
  return t * t * (3 - 2 * t)
}

// Slow enough to paint that a second copy reuses the first.
let painted = null

/** The Milky Way: a mottled diagonal band, split by darker dust lanes. */
function paintBand(canvas) {
  if (painted === canvas) return
  canvas.width = TEX_W
  canvas.height = TEX_H
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  if (painted) {
    ctx.drawImage(painted, 0, 0)
    return
  }
  const img = ctx.createImageData(TEX_W, TEX_H)
  const angle = -0.5
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  for (let py = 0; py < TEX_H; py++) {
    for (let px = 0; px < TEX_W; px++) {
      // In units of the texture's height, from its center; `along` runs
      // down the band and `across` measures the distance from its spine.
      const x = (px - TEX_W / 2) / TEX_H
      const y = (py - TEX_H / 2) / TEX_H
      const along = x * cos + y * sin
      const across = -x * sin + y * cos + (fbm(along * 2 + 9, 4, 5, 2) - 0.5) * 0.22

      const cloud = fbm(along * 4 + 20, across * 6 + 20, 17, 5)
      const dust = fbm(along * 5 + 40, across * 11 + 40, 53, 4)
      const body = Math.exp(-((across / 0.2) ** 2))
      const lane = Math.exp(-(((across - 0.015) / 0.07) ** 2)) * smoothstep(0.42, 0.62, dust)
      const density = body * smoothstep(0.22, 0.8, cloud) * (1 - 0.8 * lane)

      const tint = fbm(along * 2.2 + 60, across * 2.2 + 60, 91, 2)
      const rose = smoothstep(0.48, 0.7, tint) * 0.75
      const violet = smoothstep(0.56, 0.32, tint) * 0.85
      // A touch of grain hides 8-bit banding in the smooth parts.
      const grain = (hash(px, py, 7) - 0.5) * 0.03
      const i = (py * TEX_W + px) * 4
      for (let c = 0; c < 3; c++) {
        img.data[i + c] = CREAM[c] + (ROSE[c] - CREAM[c]) * rose + (VIOLET[c] - CREAM[c]) * violet
      }
      img.data[i + 3] = Math.max(0, density + grain * body) * 255
    }
  }
  ctx.putImageData(img, 0, 0)
  painted = canvas
}

// Every copy drifts on the same clock, so they always line up.
const syncDrift = (e) => e.currentTarget.getAnimations?.().forEach((a) => (a.startTime = 0))

/**
 * The deepest layer of the sky, behind the starfield on every page: a
 * faint Milky Way, and a glow on the horizon for the visitor's hour.
 * `className` can place a second copy elsewhere (see SkyWindow).
 */
export default function SkyAmbience({ className = '' }) {
  const rootRef = useRef(null)
  const canvasRef = useRef(null)
  const phase = currentPhase()

  useEffect(() => {
    paintBand(canvasRef.current)
  }, [])

  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    const { style } = rootRef.current
    const shift = (v) => Math.min(Math.max(-v * FOLLOW, -MAX_SHIFT), MAX_SHIFT)
    const onCamera = (e) => {
      style.setProperty('--haze-x', `${shift(e.detail.x).toFixed(2)}px`)
      style.setProperty('--haze-y', `${shift(e.detail.y).toFixed(2)}px`)
    }
    const onDescent = (e) => {
      style.setProperty('--haze-zoom', (1 + e.detail.p * DESCENT_ZOOM).toFixed(4))
      // The horizon drops away as the visitor heads up into the sky.
      style.setProperty('--horizon', (1 - e.detail.p).toFixed(3))
    }
    window.addEventListener(SKY_CAMERA_EVENT, onCamera)
    window.addEventListener(DESCENT_EVENT, onDescent)
    return () => {
      window.removeEventListener(SKY_CAMERA_EVENT, onCamera)
      window.removeEventListener(DESCENT_EVENT, onDescent)
    }
  }, [])

  return (
    <div ref={rootRef} className={`${styles.ambience} ${className}`} data-phase={phase} aria-hidden="true">
      <div className={styles.haze}>
        <canvas ref={canvasRef} className={styles.band} onAnimationStart={syncDrift} />
      </div>
      <div className={styles.horizon} />
    </div>
  )
}
