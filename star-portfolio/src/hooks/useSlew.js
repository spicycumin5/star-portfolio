import { useEffect, useRef, useState } from 'react'
import { WORLD } from '../data/constellations'
import { coordinates } from '../components/starCatalog'

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

// How far the scale turns per sky unit of travel.
const RING_TURN = 2.2 // degrees
// Pulling the image into focus is a treat, not a toll: only on reaching a
// different constellation, and not again for a while. How soft it arrives
// (as % of the lens) goes by the length of the swing.
const REFOCUS_EVERY = 20000 // ms
const BLUR_MIN = 1.4
const BLUR_MAX = 3.6

/**
 * Swings a telescope (see Scope) from wherever it's pointing to `star`
 * whenever that changes. The sky, the scale and the coordinates (see
 * Coordinates) are written directly, so nothing re-renders on the way.
 * `duration(dist)` gives the time in ms for a distance in sky units.
 * `settled` is true once it has arrived; `blur` is then how far out of
 * focus the image should start, or 0 to just show it.
 */
export function useSlew(star, duration, reduceMotion) {
  // The star it has arrived at, so a new target is unsettled from its
  // very first render.
  const [arrived, setArrived] = useState(null)
  const [blur, setBlur] = useState(0)
  const focusRef = useRef({ category: null, at: -Infinity })
  const ringRef = useRef(null)
  const ringAngle = useRef(0)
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
      ringRef.current?.setAttribute('transform', `rotate(${ringAngle.current})`)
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
    // Turns the way the scope is heading.
    const fromAngle = ringAngle.current
    const turn = dist * RING_TURN * (star.x < from.x ? -1 : 1)
    point(from.x, from.y)
    let start = null
    let raf = requestAnimationFrame(function step(t) {
      if (start === null) start = t
      const k = easeInOutCubic(Math.min((t - start) / ms, 1))
      ringAngle.current = (fromAngle + turn * k) % 360
      point(from.x + (star.x - from.x) * k, from.y + (star.y - from.y) * k)
      if (k < 1) raf = requestAnimationFrame(step)
      else {
        const last = focusRef.current
        const { category } = star.work
        const refocus = category !== last.category && t - last.at > REFOCUS_EVERY
        focusRef.current = { category, at: refocus ? t : last.at }
        setBlur(refocus ? Math.min(BLUR_MIN + dist * 0.025, BLUR_MAX) : 0)
        setArrived(star)
      }
    })
    return () => cancelAnimationFrame(raf)
    // Only a new target starts a slew.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [star, reduceMotion])

  return { skyRef, camRef, ringRef, raRef, decRef, blur, settled: Boolean(star) && arrived === star }
}
