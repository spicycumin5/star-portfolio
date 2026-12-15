import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { TILT_EVENT } from '../hooks/useStarfield'
import styles from './GrassOpening.module.css'

const SEEN_KEY = 'openingSeen'

// The sequence, in ms: the field fades up, the visitor leans back, their
// head settles into the grass, and the hero arrives as it does.
const FADE_END = 600
const LEAN_START = 650
const LEAN_END = 2600
const SETTLE_END = 3300
const GRASS_START = 1850
const HERO_START = 2450
// Any input hurries whatever is left into this long.
const SKIP_MS = 350
const SKIP_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart']
// A slow first frame shouldn't swallow part of the movement.
const MAX_STEP = 100

const progress = (t, from, to) => Math.min(Math.max((t - from) / (to - from), 0), 1)
const easeInOut = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2)
const easeOut = (k) => 1 - (1 - k) ** 3

/** Where the visitor's head is at `t`: tilt 1 looks across the field, 0 straight up. */
function pose(t) {
  const lean = easeInOut(progress(t, LEAN_START, LEAN_END))
  const rest = progress(t, LEAN_END - 150, SETTLE_END)
  // Touching down: a small nod past the resting point and back.
  const nod = Math.sin(rest * Math.PI * 2) * (1 - rest) * 0.012
  return {
    tilt: 1 - lean - nod,
    settle: easeOut(progress(t, GRASS_START, SETTLE_END)),
    roll: Math.sin(lean * Math.PI) * -1.6 + nod * 30,
  }
}

const tell = (detail) => window.dispatchEvent(new CustomEvent(TILT_EVENT, { detail }))

/**
 * Only a tab's first look at the bare home page. Links into a filtered
 * view or a particular work, returns, and reloads go straight in.
 */
function shouldPlay() {
  const { pathname, search } = window.location
  if (pathname !== '/' || new URLSearchParams(search).has('filter')) return false
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  try {
    return !sessionStorage.getItem(SEEN_KEY)
  } catch {
    return false
  }
}

/**
 * The welcome: you're looking across a field at night, then you lie back
 * in the grass and the sky fills your view. This only keeps time; the
 * stars, haze and grass each follow TILT_EVENT. Until the hero's cue,
 * <html data-opening="closed"> holds its entrance (see Home.module.css).
 */
export default function GrassOpening() {
  const [playing, setPlaying] = useState(shouldPlay)
  const veilRef = useRef(null)

  useEffect(() => {
    if (!playing) return
    try {
      sessionStorage.setItem(SEEN_KEY, '1')
    } catch {
      // Without storage shouldPlay() already said no.
    }
  }, [playing])

  useLayoutEffect(() => {
    if (!playing) return undefined
    const root = document.documentElement
    root.dataset.opening = 'closed'
    tell(pose(0))

    let t = 0
    let rate = 1
    let last = null
    let raf = requestAnimationFrame(function step(now) {
      t += Math.min(last === null ? 0 : now - last, MAX_STEP) * rate
      last = now
      veilRef.current.style.opacity = 1 - easeOut(progress(t, 0, FADE_END))
      if (t >= HERO_START) root.dataset.opening = 'opening'
      if (t >= SETTLE_END) {
        setPlaying(false) // The cleanup below puts everything at rest.
        return
      }
      tell(pose(t))
      raf = requestAnimationFrame(step)
    })

    const stopListening = () =>
      SKIP_EVENTS.forEach((type) => window.removeEventListener(type, skip))
    function skip() {
      stopListening()
      rate = Math.max((SETTLE_END - t) / SKIP_MS, 1)
    }
    SKIP_EVENTS.forEach((type) => window.addEventListener(type, skip, { passive: true }))

    return () => {
      cancelAnimationFrame(raf)
      stopListening()
      delete root.dataset.opening
      tell({ tilt: 0, settle: 1, roll: 0 })
    }
  }, [playing])

  // Stays over the page until the end, so a click to skip can't land on
  // something the visitor couldn't see yet.
  return playing ? <div ref={veilRef} className={styles.veil} aria-hidden="true" /> : null
}
