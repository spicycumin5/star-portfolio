import { useEffect, useRef } from 'react'
import SkyAmbience from './SkyAmbience'
import { mirrorStarfield } from '../hooks/useStarfield'
import styles from './SkyWindow.module.css'

/**
 * A backdrop for something pinned across the top of the screen: hides
 * what scrolls beneath it, yet looks like nothing is there, because it
 * shows the same patch of sky it covers. That only lines up while it sits
 * at the very top, so it stays hidden until then. `className` places it.
 */
export default function SkyWindow({ className = '' }) {
  const rootRef = useRef(null)
  const starsRef = useRef(null)

  useEffect(() => {
    const root = rootRef.current
    const stars = starsRef.current
    let stopMirror = null

    const update = () => {
      const { top, height } = root.getBoundingClientRect()
      const pinned = height > 0 && Math.abs(top) < 1
      if (pinned === Boolean(stopMirror)) return
      root.toggleAttribute('data-pinned', pinned)
      if (pinned) {
        stopMirror = mirrorStarfield(stars)
      } else {
        stopMirror()
        stopMirror = null
      }
    }

    const resize = () => {
      // Same density as the starfield's own canvas, so it copies 1:1.
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      stars.width = Math.round(root.clientWidth * dpr)
      stars.height = Math.round(root.clientHeight * dpr)
      // Resizing wiped it: start the copy over.
      stopMirror?.()
      stopMirror = null
      update()
    }

    const observer = new ResizeObserver(resize)
    observer.observe(root)
    window.addEventListener('scroll', update, { passive: true })
    return () => {
      observer.disconnect()
      window.removeEventListener('scroll', update)
      stopMirror?.()
    }
  }, [])

  return (
    <div ref={rootRef} className={`${styles.window} ${className}`} aria-hidden="true">
      <SkyAmbience className={styles.ambience} />
      <canvas ref={starsRef} className={styles.stars} />
    </div>
  )
}
