import { useEffect, useRef, useState } from 'react'

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

/**
 * Swings a telescope (see Scope) from wherever it's pointing to `star`
 * whenever that changes, writing the sky's transform directly so nothing
 * re-renders on the way. `duration(dist)` gives the time in ms for a
 * distance in sky units. `settled` is true once it has arrived.
 */
export function useSlew(star, duration, reduceMotion) {
  const [settled, setSettled] = useState(false)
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
    }
    setSettled(false)
    const from = { ...camRef.current }
    const dist = Math.hypot(star.x - from.x, star.y - from.y)
    if (reduceMotion || dist < 0.01) {
      point(star.x, star.y)
      setSettled(true)
      return undefined
    }
    const ms = duration(dist)
    let start = null
    let raf = requestAnimationFrame(function step(t) {
      if (start === null) start = t
      const k = easeInOutCubic(Math.min((t - start) / ms, 1))
      point(from.x + (star.x - from.x) * k, from.y + (star.y - from.y) * k)
      if (k < 1) raf = requestAnimationFrame(step)
      else setSettled(true)
    })
    return () => cancelAnimationFrame(raf)
    // Only a new target starts a slew.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [star, reduceMotion])

  return { skyRef, camRef, settled }
}
