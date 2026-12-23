import { useEffect, useRef, useState } from 'react'
import { WORLD } from '../data/constellations'
import { coordinates } from '../components/starCatalog'

// Moves like a motorized mount: a fast slew that stops just short of the
// star, then a slow creep to center it.
const SLEW_SHARE = 0.68 // of the time; the creep gets the rest
const SHORT_BY = 0.06 // of the distance
const SHORT_MAX = 2 // sky units
// The slew itself: motors spin up, run at a steady rate, and brake.
const SPIN_UP = 0.3
const BRAKE = 0.45

const easeInOut = (t) => t * t * (3 - 2 * t)

/** Position (0 to 1) at time `t` (0 to 1) of a slew. */
function drive(t) {
  const top = 1 / (1 - (SPIN_UP + BRAKE) / 2)
  if (t >= 1) return 1
  if (t < SPIN_UP) return (top * t * t) / (2 * SPIN_UP)
  if (t > 1 - BRAKE) return 1 - (top * (1 - t) ** 2) / (2 * BRAKE)
  return top * (t - SPIN_UP / 2)
}

// The image is pulled into focus only on reaching a different
// constellation. How soft it arrives (as % of the lens) goes by the length
// of the swing.
const BLUR_MIN = 1.4
const BLUR_MAX = 3.6

/**
 * Swings a telescope (see Scope) from wherever it's pointing to `star`
 * whenever that changes. The sky and the coordinates (see Coordinates)
 * are written directly, so nothing re-renders on the way.
 * `duration(dist)` gives the time in ms for a distance in sky units.
 * `settled` is true once it has arrived; `blur` is then how far out of
 * focus the image should start, or 0 to just show it.
 */
export function useSlew(star, duration, reduceMotion) {
  // The star it has arrived at, so a new target is unsettled from its
  // very first render.
  const [arrived, setArrived] = useState(null)
  const [blur, setBlur] = useState(0)
  const categoryRef = useRef(null)
  const raRef = useRef(null)
  const decRef = useRef(null)
  const skyRef = useRef(null)
  // Where the scope is pointing right now, in sky units. Starts a little
  // off the first target so the first thing it does is find it.
  const camRef = useRef(null)
  if (!camRef.current && star) {
    const { x, y } = star
    camRef.current = reduceMotion ? { x, y } : { x: x - 18, y: y + 12 }
  }

  useEffect(() => {
    if (!star) return undefined
    const point = (x, y) => {
      camRef.current = { x, y }
      skyRef.current?.setAttribute('transform', `translate(${-x} ${-y})`)
      const { ra, dec } = coordinates(x, y, WORLD)
      if (raRef.current) raRef.current.textContent = `${ra.h}h ${ra.m}m`
      if (decRef.current) decRef.current.textContent = `${dec.sign}${dec.d}° ${dec.m}′`
    }
    setArrived(null)
    const from = { ...camRef.current }
    const dist = Math.hypot(star.x - from.x, star.y - from.y)
    if (reduceMotion || dist < 0.01) {
      point(star.x, star.y)
      setArrived(star)
      return undefined
    }
    const ms = duration(dist)
    // Each axis has its own motor. They start together, and the one with
    // less far to go gets there first, so the path bends as on a real mount.
    const dx = star.x - from.x
    const dy = star.y - from.y
    const longest = Math.max(Math.abs(dx), Math.abs(dy))
    const share = (d) => 0.6 + 0.4 * (Math.abs(d) / longest)
    const [shareX, shareY] = [share(dx), share(dy)]
    const short = Math.min(SHORT_BY, SHORT_MAX / dist)
    point(from.x, from.y)
    let start = null
    let raf = requestAnimationFrame(function step(t) {
      if (start === null) start = t
      const k = Math.min((t - start) / ms, 1)
      const slewing = k / SLEW_SHARE
      const creep = short * easeInOut(Math.max((k - SLEW_SHARE) / (1 - SLEW_SHARE), 0))
      point(
        from.x + dx * ((1 - short) * drive(slewing / shareX) + creep),
        from.y + dy * ((1 - short) * drive(slewing / shareY) + creep)
      )
      if (k < 1) raf = requestAnimationFrame(step)
      else {
        const { category } = star.work
        const refocus = category !== categoryRef.current
        categoryRef.current = category
        setBlur(refocus ? Math.min(BLUR_MIN + dist * 0.025, BLUR_MAX) : 0)
        setArrived(star)
      }
    })
    return () => cancelAnimationFrame(raf)
    // Only a new target starts a slew.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [star, reduceMotion])

  return { skyRef, camRef, raRef, decRef, blur, settled: Boolean(star) && arrived === star }
}
